// Asks a real spoken question: a synthetic voice goes in through the microphone, the speech model runs, and the reply is recorded from the speakers.
// Run: xvfb-run -s "-screen 0 1600x900x24" node test/voice.js   Needs espeak-ng, speech-dispatcher, pulseaudio, ffmpeg and huggingface.co.
const { _electron } = require('playwright'), { execFileSync, spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert/strict');
const root = path.join(__dirname, '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'por-')), ask = path.join(tmp, 'ask.wav'), heardBack = path.join(tmp, 'reply.wav');
  execFileSync('espeak-ng', ['-v', 'en-us', '-s', '140', '-w', path.join(tmp, 'raw.wav'), 'Which bow is better for lightning arrow?']);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-i', path.join(tmp, 'raw.wav'), '-af', 'adelay=600,apad=pad_dur=20', '-ar', '48000', ask]);
  try { execFileSync('pulseaudio', ['--start', '--exit-idle-time=-1'], { stdio: 'ignore' }); } catch { /* already running */ }
  execFileSync('pactl', ['load-module', 'module-null-sink', 'sink_name=por']); execFileSync('pactl', ['set-default-sink', 'por']);
  const K = (label, code) => ({ type: 'key', code, label });
  fs.writeFileSync(path.join(tmp, 'settings.json'), JSON.stringify({ setupDone: true, keys: { overlay: K('F5', 63), talk: K('F6', 64), compare: K('F8', 66) }, alerts: { scan: false } }));
  const app = await _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: ['--no-sandbox', '--enable-speech-dispatcher', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${ask}`, root], env: { ...process.env, POR_USER_DATA: tmp, POR_FAKE_GAME: '1', POR_TEST: '1' } });
  let hud; while (!(hud = app.windows().find((p) => p.url().includes('hud.html')))) await sleep(100);
  hud.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 200))); await sleep(1500);
  console.log('voices:', await hud.evaluate(async () => { for (let i = 0; i < 30 && !speechSynthesis.getVoices().length; i++) await new Promise((r) => setTimeout(r, 100)); return speechSynthesis.getVoices().length; }));
  const rec = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'pulse', '-i', 'por.monitor', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB', '-ar', '16000', '-ac', '1', heardBack]);
  const talk = (on) => app.evaluate((_e, v) => global.__por.send(global.__por.hud, 'talk', v), on), t0 = Date.now();
  await talk(true); await sleep(4200); await talk(false);
  let q = '', last = ''; while (Date.now() - t0 < 60000 && !(q = await hud.evaluate(() => document.querySelector('#card .q')?.textContent || ''))) { const now = await hud.evaluate(() => document.querySelector('#heard').textContent); if (now !== last) console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s  ${last = now}`); await sleep(150); }
  console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s  question: ${q}`); console.log('answer:', await hud.evaluate(() => document.querySelector('#card .a')?.textContent));
  await sleep(9000); rec.stdin.write('q'); await new Promise((r) => rec.on('exit', r));
  const said = await hud.evaluate(async (b) => { const pcm = (await new OfflineAudioContext(1, 1, 16000).decodeAudioData(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer)).getChannelData(0).slice(); const loud = Math.max(...Array.from({ length: Math.floor(pcm.length / 1600) }, (_, i) => Math.sqrt(pcm.subarray(i * 1600, i * 1600 + 1600).reduce((s, v) => s + v * v, 0) / 1600))); const t = performance.now(); return { loud, text: await transcribe(pcm), ms: Math.round(performance.now() - t) }; }, fs.readFileSync(heardBack).toString('base64'));
  console.log('what the speakers played, transcribed:', said);
  assert.match(q, /better/i); assert.match(q, /light\w*ing arrow/i); assert.ok(said.loud > 0.01, 'the reply was silent'); assert.match(said.text, /key/i); console.log('ALL PASSED');
  await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {}); process.exit();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
