'use strict';
// Which window is in front? Hotkeys and simulated Ctrl+C must never fire in someone's editor or terminal.
const TITLE = 'Path of Exile 2';
let u32 = null;
if (process.platform === 'win32') {
  const lib = require('koffi').load('user32.dll');
  u32 = {
    fg: lib.func('intptr_t __stdcall GetForegroundWindow()'),
    text: lib.func('int __stdcall GetWindowTextW(intptr_t hWnd, _Out_ uint8_t *buf, int max)'),
    setFg: lib.func('bool __stdcall SetForegroundWindow(intptr_t hWnd)'),
  };
}
let gameHwnd = 0;
function gameFocused() {
  if (!u32) return !!process.env.POR_FAKE_GAME; // the game only runs on Windows; this is for tests
  const h = u32.fg(), buf = Buffer.alloc(512);
  const n = u32.text(h, buf, 256);
  const yes = buf.toString('utf16le', 0, n * 2) === TITLE;
  if (yes) gameHwnd = h;
  return yes;
}
const focusGame = () => { if (u32 && gameHwnd) u32.setFg(gameHwnd); };
module.exports = { gameFocused, focusGame };
