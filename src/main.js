'use strict';
// `--check=result.json`: downloads the model, asks one question and writes down what happened. The release build runs this on Windows.
const CHECK = process.argv.find((a) => a.startsWith('--check='))?.split('=')[1];
if (CHECK) { const w = (step, e) => require('fs').writeFileSync(CHECK, JSON.stringify({ ok: false, step, error: e?.stack })); w('start'); for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { w('start', e); process.exit(1); }); }
const { app, BrowserWindow, ipcMain, screen, clipboard, protocol, net, session, desktopCapturer, Tray, Menu, nativeImage, utilityProcess, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { parseItem } = require('./lib/item');
const { compareItems, sellCheck, DEFAULT_PROFILE } = require('./lib/score');
const { watchLog, findLog } = require('./lib/gamelog');
const { buildBlock, mergeFilter, TIERS } = require('./lib/loot');
const { gameFocused, focusGame } = require('./lib/gamewindow');
const advisor = require('./lib/advisor');
const { makeModel, MODELS } = require('./lib/model');
const { parseBuild, resistsOf, defenceOf } = require('./lib/build');
const worth = require('./lib/worth');
const { makeArt, artName, hasArt } = require('./lib/art');
const pkg = require('../package.json');

const ROOT = path.join(__dirname, '..');
const NAME = 'Path of Retards';
app.setName(NAME);
if (process.env.POR_USER_DATA) app.setPath('userData', process.env.POR_USER_DATA);
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

// ---------- saved settings ----------
const DEFAULTS = {
  setupDone: false,
  keys: { overlay: null, talk: null, compare: null },
  profile: structuredClone(DEFAULT_PROFILE),
  gear: {},
  build: null,
  alerts: { jackpot: true, unique: true, currency: true, level: true, custom: true, scan: true, sound: true },
  customBases: [],
  muted: [], // suggestions the player turned off
  filterSaved: false,
  filterSource: '',
  sellGuard: true,
  logPath: '',
  ai: 'auto', // which local model: auto, fast or smart
  voiceLang: 'english', speak: true, voice: '',
};
const FILE = () => path.join(app.getPath('userData'), 'settings.json');
let S;
function load() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { /* first run */ }
  S = { ...DEFAULTS, ...saved };
  delete S.apiKey; delete S.model; // 0.1 kept a key for an online AI
  for (const k of ['keys', 'profile', 'alerts']) S[k] = { ...DEFAULTS[k], ...saved[k] };
}
function save() {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(FILE() + '.tmp', JSON.stringify(S, null, 2));
  fs.renameSync(FILE() + '.tmp', FILE());
  queueFilter();
}

// ---------- windows ----------
let panel, hud, tray;
const live = { zone: null, compare: null, mode: null, first: null, captureKey: null, history: [], busy: false, hookError: '', update: { status: 'idle' } };
const send = (win, ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
const pictured = (item) => item && { ...item, art: artName(item) };
function worthNow() {
  const n = worth.now({ profile: S.profile, gear: S.gear, zone: live.zone }), pic = (name) => ({ name, art: hasArt(name) ? name : null });
  return { ...n, picks: n.picks.map((p) => ({ ...p, art: hasArt(p.art || p.name) ? p.art || p.name : null, off: S.muted.includes(p.name) })), bosses: n.bosses.map((b) => ({ ...b, uniques: b.uniques.map(pic) })),
    endgame: n.act === 0 ? worth.endgameBosses().map((b) => ({ ...b, uniques: b.uniques.map(pic) })) : [] };
}
const publicState = () => ({
  ...S, gear: Object.fromEntries(Object.entries(S.gear).map(([k, i]) => [k, pictured(i)])), worth: worthNow(), advisor: { ...ai?.state(aiPick()), pick: aiPick(), engine: live.engine, models: Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, { label: m.label, gb: +(m.size / 1e9).toFixed(1) }])) }, update: live.update, zone: live.zone, compare: live.compare && { ...live.compare, a: pictured(live.compare.a), b: pictured(live.compare.b) }, mode: live.mode,
  hookError: live.hookError, tiers: Object.fromEntries(Object.entries(TIERS).map(([k, t]) => [k, { label: t.label, rgb: t.rgb, bases: t.bases || [] }])),
  version: app.getVersion(), logFound: !!S.logPath && fs.existsSync(S.logPath),
});
// ---------- the local AI ----------
let ai, vram = 0;
// Linux only, for the tests: Electron's allocator there aborts on model-sized blocks, so plain Node runs the model instead.
const nodeBrain = () => { const c = require('child_process').fork(path.join(__dirname, 'lib/brain.mjs'), [], { execPath: process.env.POR_NODE, stdio: 'ignore' }); return { send: (m) => c.send(m), onMessage: (f) => c.on('message', f), onExit: (f) => c.on('exit', f), kill: () => c.kill() }; };
const spawnBrain = () => { if (process.env.POR_NODE) return nodeBrain(); const c = utilityProcess.fork(path.join(__dirname, 'lib/brain.mjs'), [], { serviceName: 'Advisor', stdio: 'ignore' }); return { send: (m) => c.postMessage(m), onMessage: (f) => c.on('message', f), onExit: (f) => c.on('exit', f), kill: () => c.kill() }; };
const aiPick = () => (MODELS[S.ai] ? S.ai : vram >= 11.5 * 1024 ** 3 ? 'smart' : 'fast'); // the game needs most of a smaller card for itself
function startAi() {
  ai = makeModel({ dir: path.join(app.getPath('userData'), 'model'), fetch: (u, o) => net.fetch(u, o), spawn: spawnBrain, onChange: () => pushState() });
  const c = spawnBrain(), end = setTimeout(() => c.kill(), 30_000); c.onExit(() => clearTimeout(end));
  c.onMessage((m) => { if (m.probe) { vram = m.vram; live.engine = m; pushState(); } if (m.error) live.engine = m; c.kill(); }); c.send({ do: 'probe' });
}

const pushState = () => { const s = publicState(); send(panel, 'state', s); send(hud, 'state', s); };

function makeWindows() {
  const web = { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' };
  const { workArea, bounds } = screen.getPrimaryDisplay();
  const w = Math.min(1400, workArea.width - 40), h = Math.min(880, workArea.height - 40);
  panel = new BrowserWindow({ width: w, height: h, x: workArea.x + ((workArea.width - w) >> 1), y: workArea.y + ((workArea.height - h) >> 1),
    frame: false, transparent: true, resizable: false, show: false, skipTaskbar: false, title: NAME, icon: path.join(ROOT, 'build/icon.png'), webPreferences: web });
  panel.setAlwaysOnTop(true, 'screen-saver');
  panel.loadURL('app://por/src/ui/panel.html');
  panel.on('close', (e) => { if (!app.isQuitting) { e.preventDefault(); hidePanel(); } });

  hud = new BrowserWindow({ ...bounds, frame: false, transparent: true, resizable: false, focusable: false, show: false, skipTaskbar: true, hasShadow: false, title: `${NAME} HUD`, webPreferences: web });
  hud.setAlwaysOnTop(true, 'screen-saver');
  hud.setIgnoreMouseEvents(true);
  hud.loadURL('app://por/src/ui/hud.html');
  hud.once('ready-to-show', () => hud.showInactive());
  for (const win of [panel, hud]) {
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', (e) => e.preventDefault());
  }
}
const showPanel = (tab) => { if (tab) send(panel, 'tab', tab); panel.show(); panel.focus(); };
const hidePanel = () => { panel.hide(); live.captureKey = null; focusGame(); };

function makeTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(ROOT, 'build/icon.png')).resize({ width: 32 }));
  tray.setToolTip(NAME);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open overlay', click: () => showPanel() },
    { label: 'Settings', click: () => showPanel('settings') },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]));
  tray.on('click', () => showPanel());
}

// ---------- reading the hovered item ----------
let hook, KEY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let copying = false;
async function copyHovered(ctrlAlreadyHeld = false) {
  if (copying || !gameFocused()) return null;
  copying = true;
  const before = await clipboard.readText();
  try {
    await clipboard.clear();
    // On Windows a simulated C combines with the Ctrl being held. X11, used only for testing, ignores held keys.
    hook.keyTap(KEY.C, ctrlAlreadyHeld && process.platform === 'win32' ? [] : [KEY.Ctrl]);
    for (let i = 0; i < 16; i++) {
      await sleep(25);
      const t = await clipboard.readText();
      if (t?.startsWith('Item Class:')) return parseItem(t);
    }
    return null;
  } finally {
    if (before) await clipboard.writeText(before); else await clipboard.clear();
    copying = false;
  }
}

const toast = (t) => send(hud, 'toast', { sound: S.alerts.sound, ...t });

// ---------- compare cursor ----------
let reticle;
function setMode(mode) {
  live.mode = mode;
  clearInterval(reticle);
  if (mode) reticle = setInterval(() => {
    const p = screen.getCursorScreenPoint(), b = hud.getBounds();
    send(hud, 'cursor', { x: p.x - b.x, y: p.y - b.y });
  }, 16);
  else live.first = null;
  send(hud, 'mode', { mode, first: live.first, key: S.keys.compare?.label });
  pushState();
}
const wornSlot = (item) => item.slot === 'ring' ? 'ring1' : item.slot;
function runCompare(a, b) {
  const result = compareItems(a, b, S.profile, S.gear[wornSlot(a)] || null);
  live.compare = { a, b, result };
  pushState();
  return live.compare;
}
async function onCompareKey() {
  const item = await copyHovered();
  if (live.mode === 'gear') return item ? saveWorn(item) : send(hud, 'miss');
  if (!item) { if (live.mode) send(hud, 'miss'); else setMode('compare'); return; }
  if (!item.slot) return toast({ kind: 'info', title: "That isn't gear", detail: `${item.name} can't be compared.` });
  if (!live.first) { live.first = item; return setMode('compare'); }
  if (live.first.text === item.text) return send(hud, 'miss');
  const a = live.first;
  setMode(null);
  runCompare(a, item);
  send(hud, 'verdict', publicState().compare);
}
function saveWorn(item) {
  if (!item.slot) return toast({ kind: 'info', title: "That isn't gear", detail: item.name });
  let slot = item.slot;
  if (slot === 'ring') {
    if ([S.gear.ring1?.text, S.gear.ring2?.text].includes(item.text)) return;
    slot = !live.lastRing || live.lastRing === 'ring2' ? 'ring1' : 'ring2';
    live.lastRing = slot;
  }
  S.gear[slot] = item; save(); pushState();
  toast({ kind: 'saved', title: 'Saved as worn', detail: item.name, rarity: item.rarity, art: artName(item) });
}

// ---------- sell guard ----------
// In town, holding Ctrl is how you sell. While it is held we read what is under the cursor before the click lands.
let guard, lastScan = null, lastWarned = '';
function ctrlDown() {
  if (guard || !S.sellGuard || !live.zone?.safe || !gameFocused()) return;
  lastScan = null;
  let prev = null;
  const tick = async () => {
    const p = screen.getCursorScreenPoint();
    const still = prev && Math.hypot(p.x - prev.x, p.y - prev.y) < 3;
    const fresh = !lastScan || Math.hypot(p.x - lastScan.x, p.y - lastScan.y) > 12;
    prev = p;
    if (!still || !fresh || copying) return;
    lastScan = p;
    const item = await copyHovered(true);
    if (!item) return;
    const warn = sellCheck(item, S.gear, S.profile);
    if (warn && lastWarned !== item.text) toast({ kind: 'sell', title: warn.title, detail: warn.detail, level: warn.level, rarity: item.rarity, art: artName(item) });
    lastWarned = warn ? item.text : '';
  };
  guard = setInterval(tick, 45);
}
const ctrlUp = () => { clearInterval(guard); guard = null; lastWarned = ''; };

// ---------- hotkeys ----------
const matches = (bind, e, type) => bind && bind.type === type && bind.code === (type === 'key' ? e.keycode : e.button)
  && (!bind.ctrl || e.ctrlKey) && (!bind.alt || e.altKey) && (!bind.shift || e.shiftKey);
const MODS = () => new Set([KEY.Ctrl, KEY.CtrlRight, KEY.Alt, KEY.AltRight, KEY.Shift, KEY.ShiftRight, KEY.Meta, KEY.MetaRight]);

function startHook() {
  const u = require('uiohook-napi');
  hook = u.uIOhook; KEY = u.UiohookKey;
  const names = Object.fromEntries(Object.entries(KEY).map(([k, v]) => [v, k.replace(/^Arrow/, '').replace(/^Numpad/, 'Num ')]));
  const mods = MODS(), down = new Set();
  let talking = null;

  const press = (e, type) => {
    const code = type === 'key' ? e.keycode : e.button;
    if (live.captureKey) {
      if (type === 'key' && mods.has(code)) return;
      if (type === 'mouse' && code < 3) return; // left and right click stay with the game
      const slot = live.captureKey; live.captureKey = null;
      if (type === 'key' && code === KEY.Escape) return send(panel, 'bound', { slot, cancelled: true });
      const b = { type, code, ctrl: type === 'key' && e.ctrlKey, alt: type === 'key' && e.altKey, shift: type === 'key' && e.shiftKey };
      b.label = [b.ctrl && 'Ctrl', b.alt && 'Alt', b.shift && 'Shift', type === 'key' ? names[code] || `Key ${code}` : `Mouse ${code}`].filter(Boolean).join(' + ');
      const clash = Object.keys(S.keys).find((k) => k !== slot && S.keys[k]?.label === b.label);
      if (clash) return send(panel, 'bound', { slot, clash, label: b.label });
      S.keys[slot] = b; save(); pushState();
      return send(panel, 'bound', { slot, label: b.label });
    }
    if (type === 'key' && code === KEY.Escape && live.mode) return setMode(null);
    const ours = panel.isFocused();
    if (!ours && !gameFocused()) return;
    if (matches(S.keys.overlay, e, type)) return panel.isVisible() ? hidePanel() : showPanel();
    if (matches(S.keys.talk, e, type)) { talking = code; ai.warm(aiPick()).catch(() => {}); return send(hud, 'talk', true); }
    if (!ours && matches(S.keys.compare, e, type)) return onCompareKey();
  };
  const release = (code) => { if (talking === code) { talking = null; send(hud, 'talk', false); } };

  hook.on('keydown', (e) => {
    if (down.has(e.keycode)) return; // auto-repeat
    down.add(e.keycode);
    if (e.keycode === KEY.Ctrl && !copying) ctrlDown();
    press(e, 'key');
  });
  hook.on('keyup', (e) => {
    down.delete(e.keycode);
    if (e.keycode === KEY.Ctrl && !copying) ctrlUp();
    release(e.keycode);
  });
  hook.on('mousedown', (e) => press(e, 'mouse'));
  hook.on('mouseup', (e) => release(e.button));
  hook.start();
}

// ---------- game log ----------
let stopLog = () => {};
function startLog() {
  stopLog();
  if (!S.logPath) { S.logPath = findLog(); if (S.logPath) save(); }
  if (!S.logPath) return;
  stopLog = watchLog(S.logPath, (e) => {
    if (e.type === 'area') { live.zone = { id: e.id, level: e.level, safe: e.safe }; announceBoss(); }
    // Party members' level-ups are logged too, so only accept a plausible next step.
    if (e.type === 'level' && (S.profile.level <= 1 || e.level === S.profile.level + 1)) { S.profile.level = e.level; save(); }
    pushState();
  });
}

// One heads-up per zone when its boss drops something permanent.
const announced = new Set();
function announceBoss() {
  const boss = worth.now({ profile: S.profile, gear: S.gear, zone: live.zone }).bosses.find((b) => b.reward);
  if (!boss || announced.has(live.zone.id) || !S.setupDone) return;
  announced.add(live.zone.id);
  toast({ kind: 'boss', title: `${boss.name} is here`, detail: `Drops ${boss.reward}. Skip this if you've already had it.`, sound: false });
}

// ---------- loot filter ----------
const filterDir = () => process.env.POR_FILTER_DIR || path.join(app.getPath('documents'), 'My Games', 'Path of Exile 2');
const OUR_FILTER = 'PathOfRetards.filter';
function listFilters() {
  try { return fs.readdirSync(filterDir()).filter((f) => /\.filter$/i.test(f) && f !== OUR_FILTER); } catch { return []; }
}
function writeFilter() {
  const dir = filterDir();
  fs.mkdirSync(dir, { recursive: true });
  let base = '';
  if (S.filterSource && listFilters().includes(S.filterSource)) base = fs.readFileSync(path.join(dir, S.filterSource), 'utf8').replace(/^\uFEFF/, '');
  const file = path.join(dir, OUR_FILTER), text = mergeFilter(base, buildBlock(S.alerts, S.customBases, worth.stages({ profile: S.profile, gear: S.gear }, S.muted)));
  let old = ''; try { old = fs.readFileSync(file, 'utf8'); } catch { /* first time */ }
  if (old !== text) fs.writeFileSync(file, text);
  return { name: OUR_FILTER.replace('.filter', ''), dir };
}

// Once the player has saved the filter, keep it in step with their gear, level and choices.
let filterTimer;
function queueFilter() {
  if (!S.filterSaved) return;
  clearTimeout(filterTimer); filterTimer = setTimeout(() => { try { writeFilter(); } catch { /* the Save button reports problems */ } }, 1500);
}

// ---------- questions ----------
// Helps with short questions that could be one of several languages.
const playerLanguage = () => { const l = S.voiceLang !== 'english' ? S.voiceLang : new Intl.DisplayNames(['en'], { type: 'language' }).of(app.getLocale().split('-')[0] || 'en'); return /^english$/i.test(l) ? '' : l; };
async function askAdvisor(question, spoken = false) {
  question = String(question || '').trim();
  if (!question) return { error: 'Type or say a question first.' };
  if (live.busy) return { error: 'Still answering the last question.' };
  const out = (d) => { send(panel, 'answer', d); if (spoken || !panel.isVisible()) send(hud, 'answer', d); };
  live.busy = true;
  out({ question, text: '', done: false });
  try {
    const text = await advisor.ask({ brain: ai.brain(aiPick()), question, history: live.history,
      state: { language: playerLanguage(), profile: S.profile, zone: live.zone, gear: S.gear, lastCompare: live.compare, build: S.build, worth: worthNow() }, spoken, onText: (t) => out({ question, text: t, done: false, speak: S.speak && spoken }) });
    live.history.push({ role: 'user', content: question }, { role: 'assistant', content: text });
    const d = { question, text, done: true, speak: S.speak && spoken };
    out(d); return d;
  } catch (e) {
    const d = { question, error: e.message, done: true, speak: S.speak && spoken };
    out(d); return d;
  } finally { live.busy = false; }
}

// ---------- updates ----------
let updater;
function startUpdater() {
  const testFeed = !app.isPackaged && process.env.POR_UPDATE_URL;
  if (!app.isPackaged && !testFeed) { live.update = { status: 'off' }; return; }
  updater = require('electron-updater').autoUpdater;
  updater.logger = null; updater.autoDownload = false; updater.autoInstallOnAppQuit = true;
  updater.allowPrerelease = true; // every version below 1.0 is early access
  if (testFeed) { updater.forceDevUpdateConfig = true; updater.setFeedURL({ provider: 'generic', url: testFeed }); }
  const to = (u) => { live.update = u; pushState(); };
  updater.on('checking-for-update', () => to({ status: 'checking' }));
  updater.on('update-not-available', () => to({ status: 'latest' }));
  updater.on('update-available', (i) => to({ status: 'available', version: i.version }));
  updater.on('download-progress', (p) => to({ status: 'downloading', version: live.update.version, percent: Math.round(p.percent) }));
  updater.on('update-downloaded', (i) => to({ status: 'ready', version: i.version }));
  updater.on('error', () => to({ status: 'error', version: live.update.version }));
  const check = () => { if (!['available', 'downloading', 'ready'].includes(live.update.status)) updater.checkForUpdates().catch(() => {}); };
  check(); setInterval(check, 4 * 3600 * 1000);
}

// ---------- requests from the windows ----------
const EDITABLE = new Set(['setupDone', 'profile', 'alerts', 'customBases', 'muted', 'filterSource', 'sellGuard', 'ai', 'voiceLang', 'speak', 'voice']);
const handlers = {
  state: () => publicState(),
  set: (patch) => {
    for (const [k, v] of Object.entries(patch)) if (EDITABLE.has(k)) S[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...S[k], ...v } : v;
    save(); pushState();
  },
  aiDownload: () => { ai.download(aiPick()); },
  aiCancel: () => ai.cancel(),
  aiRemove: (id) => { if (MODELS[id]) ai.remove(id); },
  aiStop: () => ai.stop(),
  bind: (slot) => { if (slot === null || slot in S.keys) live.captureKey = slot; },
  gearScan: () => { live.lastRing = null; hidePanel(); setMode('gear'); },
  gearClear: (slot) => { delete S.gear[slot]; save(); pushState(); },
  paste: async (which) => { // compare without the game, from two copied item texts
    const item = parseItem(await clipboard.readText());
    if (!item) return { error: 'No item on the clipboard. Hover one in game, press Ctrl+C, then try again.' };
    const cur = live.compare || {};
    const a = which === 'a' ? item : cur.a, b = which === 'b' ? item : cur.b;
    if (a && b) runCompare(a, b); else { live.compare = { a, b, result: null }; pushState(); }
    return { item };
  },
  ask: (q) => askAdvisor(q),
  spoken: (q) => askAdvisor(q, true),
  forget: () => { live.history = []; },
  hide: () => hidePanel(),
  quit: () => { app.isQuitting = true; app.quit(); },
  filters: () => ({ list: listFilters(), dir: filterDir() }),
  writeFilter: () => { try { const r = writeFilter(); S.filterSaved = true; save(); return r; } catch (e) { return { error: `Couldn't write the filter: ${e.message}` }; } },
  importBuild: (code) => {
    try {
      const { gear, ...build } = parseBuild(code);
      // A weapon scanned in game has real damage figures, so keep it over the imported one.
      for (const k of ['weapon', 'offhand']) if (S.gear[k] && !S.gear[k].partial && gear[k]?.name === S.gear[k].name) gear[k] = S.gear[k];
      S.build = build; S.gear = gear;
      S.profile = { ...S.profile, level: build.level, resists: resistsOf(build.stats), defence: defenceOf(build.stats) };
      save(); pushState(); return { ok: true };
    } catch (e) { return { error: e.message }; }
  },
  clearBuild: () => { S.build = null; save(); pushState(); },
  update: async () => {
    const st = live.update.status;
    if (!updater || st === 'checking' || st === 'downloading') return;
    if (st === 'ready') { app.isQuitting = true; return updater.quitAndInstall(false, true); }
    if (st === 'available') { live.update = { ...live.update, status: 'downloading', percent: 0 }; pushState(); return void updater.downloadUpdate().catch(() => {}); }
    await updater.checkForUpdates().catch(() => {});
  },
  names: () => worth.DATA.names.map((n) => [n, hasArt(n)]),
  testAlert: () => toast({ kind: 'loot', tier: 'jackpot', title: TIERS.jackpot.label, detail: 'This is a test alert.' }),
  pickLog: async () => {
    const r = await dialog.showOpenDialog(panel, { title: 'Find Client.txt in the Path of Exile 2 logs folder', filters: [{ name: 'Game log', extensions: ['txt'] }], properties: ['openFile'] });
    if (!r.canceled) { S.logPath = r.filePaths[0]; save(); startLog(); pushState(); }
  },
  gameFocused: () => gameFocused(),
};
ipcMain.handle('call', (e, name, arg) => {
  if (!e.senderFrame?.url.startsWith('app://por/') || !Object.hasOwn(handlers, name)) throw new Error('Unknown request');
  return handlers[name](arg);
});

async function checkApp() {
  const r = { ok: false }, t = Date.now(), note = (k, v) => { r[k] = v; r.seconds = Math.round((Date.now() - t) / 1000); fs.writeFileSync(CHECK, JSON.stringify(r, null, 1)); };
  const end = (ok) => { note('ok', ok); ai?.unload(); app.exit(ok ? 0 : 1); }; setTimeout(() => { note('error', 'Took too long'); end(false); }, 9 * 60_000);
  try {
    note('step', 'windows'); await new Promise((ok) => setTimeout(ok, 8000)); note('game window check', gameFocused()); note('buttons', live.hookError || 'on'); note('tray', !!tray);
    for (const [k, w] of [['panel', panel], ['hud', hud]]) note(k, await w.webContents.executeJavaScript('document.body.innerText.slice(0, 90)'));
    if (!panel.isVisible() || !/Set up/.test(r.panel) || live.hookError) throw new Error('The app opened, but not properly');
    note('step', 'download'); const tick = setInterval(() => note('percent', ai.state('fast').percent), 5000); await ai.download('fast'); clearInterval(tick);
    const st = ai.state('fast'); if (st.status !== 'ready') throw new Error(st.error || st.status);
    note('downloaded', r.seconds); note('step', 'load'); note('engine', await ai.warm('fast')); note('loaded', r.seconds); note('step', 'ask');
    note('answer', await advisor.ask({ brain: ai.brain('fast'), question: 'How does deflect work?', state: { profile: DEFAULT_PROFILE, gear: {}, worth: worthNow() }, onText: (x) => note('partial', x) })); note('answered', r.seconds);
    end(/40\s?%/.test(r.answer));
  } catch (e) { note('error', e.stack); end(false); }
}

app.whenReady().then(() => {
  load();
  const picture = makeArt(path.join(app.getPath('userData'), 'art'), (u, o) => net.fetch(u, o));
  protocol.handle('app', (req) => {
    const rel = path.normalize(decodeURIComponent(new URL(req.url).pathname));
    if (/^[\\/]art[\\/]/.test(rel)) return picture(rel.slice(5)).then((b) => (b ? new Response(b, { headers: { 'content-type': b[0] === 0x89 ? 'image/png' : 'image/webp', 'cache-control': 'max-age=604800' } }) : new Response('', { status: 404 })), () => new Response('', { status: 502 }));
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep) || !/^[\\/](src|vendor|build)[\\/]/.test(rel)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'display-capture'].includes(perm)));
  ses.setDisplayMediaRequestHandler(async (_req, cb) => {
    const id = String(screen.getPrimaryDisplay().id);
    const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
    const video = src.find((s) => s.display_id === id) || src[0];
    if (video) cb({ video }); else cb({});
  });
  makeWindows();
  makeTray();
  try { startHook(); } catch (e) { live.hookError = `Hotkeys are off: ${e.message}`; }
  startLog();
  startAi();
  startUpdater();
  // First run opens the setup; later runs wait quietly in the tray.
  panel.webContents.once('did-finish-load', () => { if (!S.setupDone || process.env.POR_SHOW) showPanel(); });
  if (CHECK) checkApp();
});
app.on('second-instance', () => showPanel());
app.on('window-all-closed', () => {});
app.on('before-quit', () => { app.isQuitting = true; ai?.unload(); try { hook?.stop(); } catch { /* already stopped */ } });
if (process.env.POR_TEST) global.__por = { live, get ai() { return ai; }, handlers, onCompareKey, runCompare, toast, setMode, get S() { return S; }, get panel() { return panel; }, get hud() { return hud; }, pushState, send, parseItem };
