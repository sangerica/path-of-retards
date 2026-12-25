const $ = (s) => document.querySelector(s);
let S;

// ---------- sounds, made on the spot so there are no audio files to ship ----------
const ac = new AudioContext();
function chime(notes, len = 0.5) {
  notes.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.13;
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); });
}
const SOUND = { loot: [523, 784, 1047], sell: [311, 233], saved: [523] };

// ---------- toasts ----------
function toast(t) {
  // Deliberately not the exact filter colours, or the screen watcher would spot its own alert.
  const c = t.kind === 'loot' ? { jackpot: '#ff8fce', unique: '#e08a48', currency: '#b79cf0', custom: '#e8d56a', level: '#b5dd6a' }[t.tier] : t.kind === 'sell' ? '#f08a5c' : t.kind === 'boss' ? '#e2c873' : '#9fb4c4';
  const el = h('div', { class: `toast ${t.kind} ${t.level || ''}`, style: `--c:${c}` }, t.art ? h('div', { class: 'dot pic' }, art(t.art)) : h('div', { class: 'dot' }, icon({ loot: 'gem', sell: 'triangle-alert', saved: 'check', boss: 'swords' }[t.kind] || 'bell')), h('div', {}, h('h3', {}, t.title), t.detail && h('p', {}, t.detail)));
  $('#toasts').prepend(el);
  while ($('#toasts').children.length > 4) $('#toasts').lastChild.remove();
  setTimeout(() => el.remove(), t.kind === 'saved' ? 2500 : t.level === 'upgrade' ? 9000 : 6000);
  if (t.sound && SOUND[t.kind]) chime(SOUND[t.kind]);
}

// ---------- verdicts and spoken answers ----------
let cardTimer;
function card(ms, ...kids) { clearTimeout(cardTimer); $('#card').replaceChildren(h('div', { class: 'pop' }, kids)); $('#toasts').style.display = 'none'; if (ms) cardTimer = setTimeout(clearCard, ms); }
function clearCard() { $('#card').replaceChildren(); $('#toasts').style.display = ''; }
function verdict({ a, b, result: r }) {
  if (!r.ok) return toast({ kind: 'info', title: "Can't compare those", detail: r.error });
  card(14000, h('h2', {}, r.winner ? `${{ a, b }[r.winner].name} is better` : 'Too close to call'), h('p', { class: 'by' }, r.winner ? `Ahead by ${r.margin}% for your build` : 'Within 5% for your build'),
    h('div', { class: 'vs' }, h('div', { class: `n r-${a.rarity}` }, a.art && art(a.art), a.name), h('div'), h('div', { class: `n r-${b.rarity}` }, b.art && art(b.art), b.name),
      r.rows.filter((x) => x.matters && x.diff).slice(0, 7).flatMap((x) => [h('div', { class: x.diff < 0 ? 'up' : 'no' }, x.aText), h('div', { class: 'm' }, x.label), h('div', { class: x.diff > 0 ? 'up' : 'no' }, x.bText)])));
}
function answer(d) {
  $('#voice').hidden = true;
  card(d.done ? Math.min(40000, 8000 + (d.text || d.error || '').length * 55) : 0, h('div', { class: 'q' }, d.question), h('div', { class: 'a' + (d.error ? ' err' : '') }, d.error || d.text || 'Looking into it'));
  if (d.speak) talkBack(d);
}
// Talks back a sentence at a time, so it starts before the whole answer has arrived.
const LANG = { english: 'en', romanian: 'ro', german: 'de', french: 'fr', spanish: 'es', portuguese: 'pt', italian: 'it', polish: 'pl', russian: 'ru', turkish: 'tr', korean: 'ko', japanese: 'ja', chinese: 'zh' };
let spokenTo = { q: null, n: 0 };
function talkBack(d) {
  if (spokenTo.q !== d.question || spokenTo.done) { spokenTo = { q: d.question, n: 0, done: false }; speechSynthesis.cancel(); }
  const all = (d.error || d.text || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_#`]/g, ''), rest = all.slice(spokenTo.n);
  const end = d.done ? rest.length : Math.max(...[...rest.matchAll(/[.!?。！？](?=\s)/g)].map((m) => m.index + 1), 0);
  const voices = speechSynthesis.getVoices(), v = voices.find((x) => x.name === S.voice) || voices.find((x) => x.lang.toLowerCase().startsWith(LANG[S.voiceLang])) || null;
  for (const part of rest.slice(0, end).split(/(?<=[.!?])\s+|(?<=[。！？])/)) if (part.trim()) { const u = new SpeechSynthesisUtterance(part.trim()); if (v) { u.voice = v; u.lang = v.lang; } speechSynthesis.speak(u); }
  spokenTo.n += end; spokenTo.done = d.done;
}

// ---------- compare cursor ----------
por.on('mode', ({ mode, first, key }) => {
  $('#reticle').hidden = !mode;
  $('#reticle span').textContent = mode === 'gear' ? `Hover each piece you wear, press ${key}. Esc to finish` : first ? `Now the second item, then ${key}` : `Hover an item, press ${key}`;
  if (mode) clearCard();
});
por.on('cursor', ({ x, y }) => { $('#reticle').style.transform = `translate(${x}px,${y}px)`; });
por.on('miss', () => { const r = $('#reticle'); r.classList.remove('miss'); void r.offsetWidth; r.classList.add('miss'); });

// ---------- talk ----------
const bars = [0.45, 0.75, 1, 0.8, 0.5].map((k) => { const b = h('i'); $('#wave').append(b); return [b, k]; });
const level = (v) => bars.forEach(([b, k]) => b.style.setProperty('--v', Math.min(1, v * k * (0.8 + Math.random() * 0.4))));
const say = (t) => { $('#voice').hidden = false; $('#heard').textContent = t; };
let rec, worker, meter;
function transcribe(audio) {
  return new Promise((ok, no) => {
    worker ||= new Worker('whisper.js', { type: 'module' });
    worker.onmessage = ({ data }) => { if (data.progress) say(`Setting up speech, ${data.progress}%`); else if (data.error) { worker.terminate(); worker = null; no(new Error(data.error)); } else ok(data.text); };
    worker.onerror = (e) => { worker = null; no(new Error(e.message)); };
    worker.postMessage({ audio, language: S.voiceLang }, [audio.buffer]);
  });
}
async function startTalk() {
  if (rec) return;
  const r = rec = { chunks: [], ended: false };
  clearCard(); speechSynthesis.cancel(); say('Listening'); level(0);
  try { r.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } }); }
  catch { rec = null; return fail("Can't hear you. Allow microphone access for desktop apps in Windows settings."); }
  const an = ac.createAnalyser(), buf = new Float32Array(1024); ac.createMediaStreamSource(r.stream).connect(an);
  meter = setInterval(() => { an.getFloatTimeDomainData(buf); level(Math.sqrt(buf.reduce((t, v) => t + v * v, 0) / buf.length) * 6); }, 60);
  r.mr = new MediaRecorder(r.stream); r.t0 = Date.now();
  r.mr.ondataavailable = (e) => r.chunks.push(e.data);
  r.mr.onstop = () => finish(r);
  r.mr.start();
  if (r.ended) r.mr.stop();
}
function stopTalk() { if (!rec) return; rec.ended = true; if (rec.mr?.state === 'recording') rec.mr.stop(); }
async function finish(r) {
  rec = null; clearInterval(meter); r.stream.getTracks().forEach((t) => t.stop());
  if (Date.now() - r.t0 < 400) return fail('Hold the key while you talk.');
  say('Working out what you said'); level(0.15);
  try {
    const pcm = (await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await new Blob(r.chunks).arrayBuffer())).getChannelData(0).slice();
    // Given silence, the speech model makes words up.
    let loud = 0; for (let i = 0; i + 1600 <= pcm.length; i += 1600) loud = Math.max(loud, Math.sqrt(pcm.subarray(i, i + 1600).reduce((t, v) => t + v * v, 0) / 1600));
    if (loud < 0.004) return fail("Didn't hear anything. Check which microphone Windows is using.");
    const text = (await transcribe(pcm)).replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim();
    if (!text) return fail("Didn't catch that. Try again a little closer to the mic.");
    say(text);
    const res = await por.call('spoken', text);
    if (res.error && !res.done) fail(res.error);
  } catch (e) { fail(/fetch|network|\(\d{3}\)/i.test(e.message) ? 'Speech needs a one-time download. Check your connection and try again.' : `Speech didn't work: ${e.message}`); }
}
function fail(t) { say(t); setTimeout(() => { if (!rec && $('#heard').textContent === t) $('#voice').hidden = true; }, 4500); }

// ---------- loot watch ----------
let watch, watchFailed = false;
async function startWatch() {
  if (watch) return;
  const w = watch = {};
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 3 }, audio: false });
    if (watch !== w) return stream.getTracks().forEach((t) => t.stop());
    const v = h('video', { muted: true, srcObject: stream }); await v.play();
    const cv = new OffscreenCanvas(1, 1), cx = cv.getContext('2d', { willReadFrequently: true }), fresh = Loot.makeAlerter();
    w.stream = stream; stream.getVideoTracks()[0].onended = () => { stopWatch(); };
    w.timer = setInterval(async () => {
      if (!await por.call('gameFocused')) return;
      const k = Math.min(1, 1920 / v.videoWidth), W = Math.round(v.videoWidth * k), H = Math.round(v.videoHeight * k);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      cx.imageSmoothingEnabled = false; cx.drawImage(v, 0, 0, W, H);
      const found = Loot.detectTiers(cx.getImageData(0, 0, W, H).data, W, H);
      for (const id of fresh(found, Date.now())) if (S.alerts[id]) toast({ kind: 'loot', tier: id, title: Loot.TIERS[id].label, detail: id === 'level' ? `On your screen now. Worth picking up here: ${S.worth.picks.filter((p) => !p.off).slice(0, 3).map((p) => p.name).join(', ')}.` : 'On your screen now. Look for the bright label.', sound: S.alerts.sound });
    }, 500);
  } catch (e) {
    watch = null; console.error('Screen watch failed:', e.message);
    if (!watchFailed) toast({ kind: 'info', title: "Can't watch your screen", detail: 'Loot alerts are off. The filter colours and sounds in game still work.' });
    watchFailed = true;
  }
}
function stopWatch() { clearInterval(watch?.timer); watch?.stream?.getTracks().forEach((t) => t.stop()); watch = null; }

por.on('toast', toast); por.on('verdict', verdict); por.on('answer', answer);
por.on('talk', (on) => (on ? startTalk() : stopTalk()));
const onState = (s) => { S = s; const on = s.setupDone && s.alerts.scan && Object.keys(s.tiers).some((t) => s.alerts[t]); if (on) startWatch(); else if (watch) stopWatch(); };
por.on('state', onState); por.call('state').then(onState);
