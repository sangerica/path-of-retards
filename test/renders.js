// Draws the pictures in docs/renders from the real app with made-up items.
// Run: xvfb-run -s "-screen 0 3200x1800x24" node test/renders.js
const { _electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'docs/renders'), S = require('./samples'), D = require('./demo');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'por-')), K = (label) => ({ type: 'key', code: 1, label });
  const { parseItem } = require('../src/lib/item');
  const { gear, ...build } = require('../src/lib/build').parseBuild(require('./pobcode')(D.build)); gear.weapon = parseItem(D.duel[0]);
  fs.writeFileSync(path.join(tmp, 'settings.json'), JSON.stringify({ setupDone: true, logPath: path.join(tmp, 'Client.txt'), gear, keys: { overlay: K('F5'), talk: K('Mouse 4'), compare: K('F8') },
    profile: { damage: 'attackEle', defence: 'evasion', level: 67, build: 'Lightning Arrow Deadeye, saving for a new bow', resists: { fire: 61, cold: 75, lightning: 68, chaos: 12 } }, alerts: { scan: false, sound: false }, build }));
  fs.writeFileSync(path.join(tmp, 'Client.txt'), '');
  const app = await _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: ['--no-sandbox', '--force-device-scale-factor=2', root], env: { ...process.env, POR_USER_DATA: tmp, POR_FAKE_GAME: '1', POR_TEST: '1', POR_SHOW: '1' } });
  const page = async (n) => { for (;;) { const w = app.windows().find((p) => p.url().includes(n)); if (w) return w; await sleep(100); } };
  const panel = await page('panel.html'), hud = await page('hud.html');
  const main = (f, a) => app.evaluate((_e, [src, arg]) => new Function('por', 'arg', `return (${src})(por,arg)`)(global.__por, arg), [f.toString(), a]);
  const shot = async (p, n) => { await sleep(450); await p.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 20000 }); await p.screenshot({ path: path.join(out, n + '.jpg'), type: 'jpeg', quality: 88, scale: 'device' }); console.log(n); };
  for (const p of [panel, hud]) p.on('pageerror', (e) => { console.log('ERROR', e.stack); process.exitCode = 1; });
  await panel.locator('#side .nav').first().waitFor(); await sleep(600);
  await panel.evaluate(() => { document.documentElement.style.background = '#050607'; });
  await main((por, [a, b]) => { por.runCompare(por.parseItem(a), por.parseItem(b)); }, D.duel);
  for (const [q, text] of D.chat) await main((por, d) => por.send(por.panel, 'answer', d), { question: q, text, done: true });
  await main((por) => { por.live.update = { status: 'available', version: '0.2.1' }; por.pushState(); });
  await main((por) => { const real = por.ai.state; por.ai.state = (id) => ({ ...real(id), status: 'ready', have: [id] }); por.pushState(); });
  for (const t of ['home', 'gear', 'compare', 'ask', 'alerts', 'import', 'settings']) { await panel.evaluate((x) => go(x), t); await shot(panel, t); }
  await main((por) => { por.live.zone = { id: 'G3_7', level: 40, safe: false }; por.S.profile.level = 39; por.handlers.set({ customBases: ['Orb of Annulment'] }); }); await panel.evaluate(() => go('alerts')); await shot(panel, 'alerts-act3');
  await main((por) => { por.live.zone = null; por.S.profile.level = 67; por.handlers.set({ setupDone: false, customBases: [] }); }); await shot(panel, 'setup');
  await main((por) => { por.ai.state = () => ({ status: 'downloading', percent: 42, error: '', have: [] }); por.pushState(); }); for (let i = 0; i < 3; i++) await panel.locator('#setup').getByRole('button', { name: 'Next' }).click(); await shot(panel, 'setup-advisor');
  await main((por) => { por.handlers.set({ setupDone: true }); });

  await hud.evaluate((bg) => { document.documentElement.style.background = bg; const n = document.createElement('div'); n.id = 'scene'; document.body.prepend(n); }, D.scene);
  const items = (list) => hud.evaluate((l) => { document.querySelector('#scene').replaceChildren(...l.map(([x, y, t, s]) => { const e = document.createElement('div'); e.textContent = t; e.style.cssText = `position:fixed;left:${x}px;top:${y}px;font:600 17px Inter;padding:5px 15px;border:2px solid #000;${s}`; return e; })); }, list);
  const send = (ch, d) => main((por, [c, x]) => por.send(por.hud, c, x), [ch, d]);
  const clear = () => hud.evaluate(() => { document.querySelector('#toasts').replaceChildren(); document.querySelector('#card').replaceChildren(); document.querySelector('#toasts').style.display = ''; });
  await items([[610, 420, 'Divine Orb', 'background:rgb(255,0,168);color:#000'], [700, 470, 'Iron Greaves', 'background:#000b;color:#ccc;border-color:#444'], [520, 372, 'Scroll of Wisdom', 'background:#000b;color:#c9b28a;border-color:#444']]);
  await send('toast', { kind: 'loot', tier: 'jackpot', title: 'Jackpot drop', detail: 'On your screen now. Look for the bright label.' }); await shot(hud, 'hud-loot');
  await clear(); await items([]);
  const w = require('../src/lib/score').sellCheck(parseItem(D.duel[1]), gear, { damage: 'attackEle', defence: 'evasion', level: 67, resists: {} });
  await send('toast', { kind: 'sell', title: w.title, detail: w.detail, level: w.level, art: 'Gemini Bow' }); await shot(hud, 'hud-sell');
  await clear(); await send('toast', { kind: 'boss', title: 'Ignagduk, the Bog Witch is here', detail: "Drops +30 spirit, for good. Skip this if you've already had it." }); await shot(hud, 'hud-boss');
  await clear(); await main((por) => por.send(por.hud, 'verdict', por.handlers.state().compare)); await shot(hud, 'hud-verdict');
  await clear(); await send('mode', { mode: 'compare', first: true, key: 'F8' }); await send('cursor', { x: 700, y: 430 }); await shot(hud, 'hud-cursor'); await send('mode', { mode: null });
  await hud.evaluate(() => { say('Is this bow better for lightning arrow?'); level(0.8); }); await shot(hud, 'hud-voice');
  await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {}); process.exit();
})();
