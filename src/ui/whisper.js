// Speech to text on the player's own PC. The model is downloaded once and cached.
import { pipeline, env } from '../../vendor/transformers.min.js';
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('../../vendor/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;
let model;
const files = {};
let shown = 1;
const once = () => pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: 'q8', device: 'wasm',
  progress_callback: (p) => { if (p.status !== 'progress' || !p.total) return; files[p.file] = [p.loaded, p.total];
    const [a, b] = Object.values(files).reduce((s, x) => [s[0] + x[0], s[1] + x[1]], [0, 0]); if (b < 5e6) return; // the big files haven't started, so a percentage would jump about
    shown = Math.max(shown, Math.min(99, Math.round((a / b) * 100))); self.postMessage({ progress: shown }); } });
// The download server turns people away now and then. Finished files are cached, so trying again picks up where it stopped.
const load = async () => {
  for (let wait = 2000; ; wait *= 2) {
    try { return await once(); } catch (e) { if (wait > 16000 || !/\(4(?:08|29)\)|\(5\d\d\)|fetch|network/i.test(e.message)) throw e; await new Promise((r) => setTimeout(r, wait)); }
  }
};
self.onmessage = async ({ data }) => {
  try {
    model ||= load();
    const out = await (await model)(data.audio, { language: data.language, task: 'transcribe', chunk_length_s: 30 });
    self.postMessage({ text: out.text });
  } catch (e) { model = null; self.postMessage({ error: e.message }); }
};
