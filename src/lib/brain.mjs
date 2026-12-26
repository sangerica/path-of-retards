// The AI itself, in a process of its own: if it runs out of memory or crashes, the overlay stays up.
// Messages in: {do:'load', file}, {do:'ask', id, system, history, prompt, maxTokens}, {do:'stop'}. Out: {ready}, {id, text}, {id, done}, {error}.
import os from 'os';
import { getLlama, LlamaChatSession, resolveChatWrapper } from 'node-llama-cpp';
const port = process.parentPort, say = (m) => (port ? port.postMessage(m) : process.send(m));
let llama, model, context, session, stop, loading;
const GB = 1024 ** 3;
// The game comes first: two cores stay free, and Windows serves the game before this. Sharing every core made both crawl.
try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed here */ }
if (!port) process.on('disconnect', () => process.exit());

async function load(file) {
  // Leave the game its share: the model may only use graphics memory that is free right now, minus a gap.
  llama ||= await getLlama({ gpu: 'auto', build: 'never', logLevel: 'error', vramPadding: (total) => Math.min(1.5 * GB, total * 0.15) });
  model = await llama.loadModel({ modelPath: file, useMmap: true });
  context = await model.createContext({ contextSize: { min: 4096, max: 8192 }, threads: +process.env.POR_THREADS || Math.max(2, llama.cpuMathCores - 2) });
  // Answers are wanted mid-fight, so the model answers straight away instead of thinking out loud first.
  const chatWrapper = resolveChatWrapper(model, { customWrapperSettings: { qwen: { thoughts: 'discourage' } } });
  session = new LlamaChatSession({ contextSequence: context.getSequence(), chatWrapper });
  say({ ready: true, gpu: llama.gpu || 'cpu', layers: model.gpuLayers, wrapper: chatWrapper.wrapperName });
}

async function ask({ id, system, history, prompt, maxTokens }) {
  await loading;
  stop = new AbortController(); const t0 = Date.now(); let text = '', first = 0;
  session.setChatHistory([{ type: 'system', text: system }, ...history.map((m) => (m.role === 'user' ? { type: 'user', text: m.content } : { type: 'model', response: [m.content] }))]);
  await session.prompt(prompt, { maxTokens, temperature: 0.3, topP: 0.9, topK: 40, repeatPenalty: { penalty: 1.05, lastTokens: 128 }, signal: stop.signal, stopOnAbortSignal: true,
    onTextChunk: (c) => { first ||= Date.now() - t0; text += c; say({ id, text }); } });
  say({ id, done: true, text: text.trim(), first, ms: Date.now() - t0 });
}

async function on(m) {
  if (m.do === 'stop') return stop?.abort();
  try { if (m.do === 'probe') { llama ||= await getLlama({ gpu: 'auto', build: 'never', logLevel: 'error' }); say({ probe: true, gpu: llama.gpu || 'cpu', vram: llama.gpu ? (await llama.getVramState()).total : 0 }); } else if (m.do === 'load') await (loading = load(m.file)); else if (m.do === 'ask') await ask(m); }
  catch (e) { say({ id: m.id, error: String(e?.message || e) }); }
}
if (port) port.on('message', (e) => on(e.data)); else process.on('message', on);
