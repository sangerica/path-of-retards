// Speech to text on the player's own PC. The model is downloaded once and cached.
import { pipeline, env } from '../../vendor/transformers.min.js';
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('../../vendor/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;
let model;
const files = {};
const load = () => pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: 'q8', device: 'wasm',
  progress_callback: (p) => { if (p.status !== 'progress' || !p.total) return; files[p.file] = [p.loaded, p.total];
    const [a, b] = Object.values(files).reduce((s, x) => [s[0] + x[0], s[1] + x[1]], [0, 0]); self.postMessage({ progress: Math.min(99, Math.round((a / b) * 100)) || 1 }); } });
self.onmessage = async ({ data }) => {
  try {
    model ||= load();
    const out = await (await model)(data.audio, { language: data.language, task: 'transcribe', chunk_length_s: 30 });
    self.postMessage({ text: out.text });
  } catch (e) { model = null; self.postMessage({ error: e.message }); }
};
