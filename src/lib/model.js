'use strict';
// Looks after the local AI: fetches the model once, starts it when it's needed, and gives the memory back when it isn't.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const GB = 1e9, HF = 'https://huggingface.co/unsloth';
const MODELS = { // pinned to one exact file each, checked after the download
  fast: { label: 'Fast', file: 'Qwen3.5-4B-Q4_K_M.gguf', url: `${HF}/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-Q4_K_M.gguf`, size: 2740937888, sha256: '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4' },
  smart: { label: 'Smart', file: 'Qwen3.5-9B-Q4_K_M.gguf', url: `${HF}/Qwen3.5-9B-GGUF/resolve/3885219b6810b007914f3a7950a8d1b469d598a5/Qwen3.5-9B-Q4_K_M.gguf`, size: 5680522464, sha256: '03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8' },
};
const IDLE = 10 * 60_000;

// spawn() starts brain.mjs and returns { send, onMessage, onExit, kill }, so tests can run it without Electron.
function makeModel({ dir, fetch, spawn, onChange = () => {}, models = MODELS, idle = IDLE }) {
  const at = (id) => path.join(dir, models[id].file), has = (id) => { try { return fs.statSync(at(id)).size === models[id].size; } catch { return false; } };
  let st = { status: 'none', percent: 0, error: '' }, child = null, abort = null, idleTimer, jobs = new Map(), n = 0, ready = null, running = null;
  const set = (p) => { st = { ...st, ...p }; onChange(); };
  const state = (id) => ({ ...st, status: ['downloading', 'checking'].includes(st.status) ? st.status : has(id) ? 'ready' : st.error ? 'error' : 'none', have: Object.keys(models).filter(has) });

  async function download(id) {
    if (abort || has(id)) return; const m = models[id], part = at(id) + '.part'; abort = new AbortController(); set({ status: 'downloading', percent: 0, error: '' });
    try {
      fs.mkdirSync(dir, { recursive: true });
      let have = fs.existsSync(part) ? fs.statSync(part).size : 0; if (have > m.size) { fs.rmSync(part); have = 0; }
      const free = fs.statfsSync(dir), room = free.bavail * free.bsize; if (room < m.size - have + GB / 2) throw new Error(`Not enough disk space. The advisor needs ${((m.size - have) / GB).toFixed(1)} GB free.`);
      for (let tries = 0; have < m.size; ) {
        try {
          const r = await fetch(m.url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal: abort.signal });
          if (!r.ok) throw new Error(`The download server answered ${r.status}. Try again in a minute.`);
          if (have && r.status !== 206) have = 0; // it sent the whole file again
          const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
          try { for await (const chunk of r.body) { if (!out.write(chunk)) await new Promise((ok) => out.once('drain', ok)); have += chunk.length; tries = 0; const p = Math.floor((have / m.size) * 100); if (p !== st.percent) set({ percent: p }); } }
          finally { await new Promise((ok) => out.end(ok)); }
          if (have < m.size) throw new Error('The connection dropped. Try again to carry on where it stopped.');
        } catch (e) { if (abort.signal.aborted || ++tries > 4) throw e; await new Promise((ok) => setTimeout(ok, 1500 * tries)); have = fs.existsSync(part) ? fs.statSync(part).size : 0; }
      }
      set({ status: 'checking' });
      const h = crypto.createHash('sha256'); for await (const c of fs.createReadStream(part)) h.update(c);
      if (h.digest('hex') !== m.sha256) { fs.rmSync(part); throw new Error('The download was damaged, so it was thrown away. Try again.'); }
      fs.renameSync(part, at(id)); set({ status: 'ready', percent: 100 });
    } catch (e) { set({ status: 'none', error: abort.signal.aborted ? '' : /fetch|network|ENOTFOUND|ERR_/i.test(e.message) ? "Can't reach the download server. Check your internet connection." : e.message }); }
    finally { abort = null; onChange(); }
  }
  const cancel = () => abort?.abort();
  function unload() { clearTimeout(idleTimer); const c = child; child = null; ready = null; running = null; c?.kill(); }
  function remove(id) { if (running === id) unload(); fs.rmSync(at(id), { force: true }); fs.rmSync(at(id) + '.part', { force: true }); onChange(); }

  // Starting takes a few seconds, so the app calls this as soon as the talk button goes down.
  function warm(id) {
    clearTimeout(idleTimer); idleTimer = setTimeout(unload, idle); idleTimer.unref?.();
    if (ready && running === id) return ready;
    if (!has(id)) return Promise.reject(new Error('Download the advisor first. It takes one click in Settings.'));
    unload(); running = id; const c = (child = spawn());
    return (ready = new Promise((ok, no) => {
      const fail = (msg) => { for (const j of jobs.values()) j.no(new Error(msg)); jobs.clear(); no(new Error(msg)); if (child === c) { child = null; ready = null; running = null; } };
      c.onMessage((m) => {
        if (m.ready) return ok(m); const j = jobs.get(m.id);
        if (m.error && !j) { fail(/memory|alloc|context size|vram/i.test(m.error) ? 'Not enough free memory for the advisor. Close something, or pick the Fast model in Settings.' : `The advisor couldn't start: ${m.error}`); return c.kill(); }
        if (!j) return; if (m.error) { jobs.delete(m.id); j.no(new Error(`The advisor stopped: ${m.error}`)); } else if (m.done) { jobs.delete(m.id); j.ok(m.text); } else j.onText(m.text);
      });
      c.onExit(() => fail('The advisor stopped unexpectedly, probably short of memory. Ask again, or pick the Fast model in Settings.'));
      c.send({ do: 'load', file: at(id) });
    }));
  }
  const brain = (id) => ({ ask: async (q, onText = () => {}) => { await warm(id); clearTimeout(idleTimer); try { return await new Promise((ok, no) => { const k = ++n; jobs.set(k, { ok, no, onText }); child.send({ do: 'ask', id: k, ...q }); }); } finally { clearTimeout(idleTimer); idleTimer = setTimeout(unload, idle); idleTimer.unref?.(); } } });
  return { state, download, cancel, remove, warm, unload, brain, has, stop: () => child?.send({ do: 'stop' }) };
}
module.exports = { makeModel, MODELS };
