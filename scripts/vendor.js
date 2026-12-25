// Copies browser files the app serves to itself, so nothing is loaded from a CDN.
const fs = require('fs'), path = require('path');
const nm = (p) => path.join(__dirname, '../node_modules', p), out = path.join(__dirname, '../vendor');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
const files = ['@huggingface/transformers/dist/transformers.min.js',
  'onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs', 'onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm',
  ...['latin', 'latin-ext'].map((s) => `@fontsource-variable/inter/files/inter-${s}-wght-normal.woff2`)];
for (const f of files) fs.copyFileSync(nm(f), path.join(out, path.basename(f)));
const ICONS = ['house', 'shirt', 'scale', 'sparkles', 'bell', 'settings', 'download', 'refresh-cw', 'circle-user', 'log-out', 'x', 'chevron-right', 'file-input', 'mic', 'check', 'triangle-alert', 'gem', 'swords', 'send', 'plus', 'trash-2'];
const sym = ICONS.map((n) => fs.readFileSync(nm(`lucide-static/icons/${n}.svg`), 'utf8').replace(/<!--[\s\S]*?-->/, '').replace(/<svg[\s\S]*?>/, `<symbol id="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">`).replace('</svg>', '</symbol>')).join('');
fs.writeFileSync(path.join(out, 'icons.svg'), `<svg xmlns="http://www.w3.org/2000/svg">${sym}</svg>`);
console.log(`vendor: ${files.length + 1} files`);
