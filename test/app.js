// End-to-end check on Linux: real app, real key presses (xdotool), and a stand-in game window.
// Run: xvfb-run -s "-screen 0 1600x900x24" node test/app.js [folder for screenshots]
const { _electron, chromium } = require('playwright');
const { execFileSync, spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert/strict');
const S = require('./samples'), root = path.join(__dirname, '..'), shots = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const x = (...a) => execFileSync('xdotool', a.map(String)).toString().trim();
const until = async (what, f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await f()) return console.log('ok  ', what); throw new Error('Timed out: ' + what); };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'por-')), log = path.join(tmp, 'Client.txt'), filters = path.join(tmp, 'filters');
  fs.mkdirSync(filters); fs.writeFileSync(path.join(filters, 'mine.filter'), 'Show\n\tClass "Rings"\n');
  fs.writeFileSync(log, 'Generating level 65 area "MapDunes" with seed 1\n');
  fs.writeFileSync(path.join(tmp, 'settings.json'), JSON.stringify({ logPath: log }));
  const wm = [spawn('openbox'), spawn('picom', ['--config', '/dev/null', '--backend', 'xrender'])]; await sleep(800);
  const browser = await chromium.launchPersistentContext(path.join(tmp, 'chrome'), { headless: false, viewport: null, args: ['--kiosk', '--window-size=1600,900', '--window-position=0,0', `--app=file://${path.join(__dirname, 'game.html')}`] });
  const game = browser.pages()[0]; await game.waitForFunction(() => window.items);
  // stand-in for the update feed
  const feed = require('http').createServer((q, r) => { r.end(q.url.includes('latest-linux.yml') ? 'version: 9.9.9\nfiles:\n  - url: a.AppImage\n    sha512: AAAA\n    size: 1\npath: a.AppImage\nsha512: AAAA\nreleaseDate: 2026-12-25T00:00:00.000Z\n' : ''); }).listen(18799);
  const env = { ...process.env, POR_UPDATE_URL: 'http://127.0.0.1:18799', NO_PROXY: '127.0.0.1,localhost', POR_USER_DATA: tmp, POR_FAKE_GAME: '1', POR_FILTER_DIR: filters, POR_TEST: '1' };
  const app = await _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: ['--no-sandbox', '--enable-transparent-visuals', root], env });
  app.process().stderr.on('data', (d) => /Error|error:/.test(d) && !/dbus|gpu|vaapi|gles|viz|ozone/i.test(d) && console.log('app:', String(d).trim()));
  const page = async (n) => { for (;;) { const w = app.windows().find((p) => p.url().includes(n)); if (w) return w; await sleep(100); } };
  const panel = await page('panel.html'), hud = await page('hud.html');
  for (const [n, p] of Object.entries({ panel, hud })) { p.on('console', (m) => m.type() === 'error' && console.log(n, 'console:', m.text())); p.on('pageerror', (e) => { console.log(n, 'ERROR', e.stack); process.exitCode = 1; }); }
  const main = (f, a) => app.evaluate((_e, [src, arg]) => new Function('por', 'arg', `return (${src})(por,arg)`)(global.__por, arg), [f.toString(), a]);
  const shot = async (p, name) => { if (shots) { await sleep(350); await p.screenshot({ path: path.join(shots, name + '.png'), omitBackground: true }); } };
  const screenShot = async (name) => { if (shots) { await sleep(350); execFileSync('import', ['-window', 'root', path.join(shots, name + '.png')]); } };
  const focusGame = async () => { const id = x('search', '--name', 'Path of Exile 2').split('\n').pop(); x('windowfocus', '--sync', id); await sleep(150); };
  const over = async (id) => { await game.evaluate((i) => Object.assign(items, i), { a: S.bodyBad, b: S.bodyGood }); const b = await game.evaluate((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.x + 42 + screenX, r.y + 42 + (screenY + outerHeight - innerHeight)]; }, id); x('mousemove', ...b.map(Math.round)); await sleep(180); };
  try {
    // first run
    await until('setup opens on first run', () => panel.locator('#setup.on').isVisible());
    assert.ok(await panel.getByRole('button', { name: 'Next' }).isDisabled());
    for (const [i, k] of ['F5', 'F6', 'F8'].entries()) { await panel.locator('#setup .key').nth(i).click(); if (i === 0) await shot(panel, 'setup-keys'); x('key', k); await until(`${k} is bound`, async () => (await panel.locator('#setup .key').nth(i).textContent()) === k); }
    await panel.locator('#setup .key').nth(2).click(); x('key', 'F5'); await until('a duplicate key is refused', async () => /already used/.test(await panel.locator('#setup .note').first().textContent()));
    await panel.getByRole('button', { name: 'Next' }).click();
    await panel.locator('#setup textarea').fill('nonsense'); await panel.locator('#setup').getByRole('button', { name: 'Import build' }).click(); await until('a bad build code is explained', async () => /isn't a Path of Building code/.test(await panel.locator('#setup').textContent()));
    await panel.locator('#setup textarea').fill(require('./pobcode')(require('./demo').build)); await panel.locator('#setup').getByRole('button', { name: 'Import build' }).click(); await until('a build code is imported', () => main((p) => p.S.build?.stats.Life === 1964 && p.S.profile.level === 67)); await shot(panel, 'setup-build');
    await panel.getByRole('button', { name: 'Next' }).click();
    await panel.locator('#setup select').selectOption('mine.filter'); await panel.locator('#setup').getByRole('button', { name: 'Save loot filter' }).click();
    await until('loot filter is written on top of the old one', () => { try { const f = fs.readFileSync(path.join(filters, 'PathOfRetards.filter'), 'utf8'); return f.includes('Divine Orb') && f.includes('Class "Rings"'); } catch { return false; } });
    await shot(panel, 'setup-alerts');
    await panel.getByRole('button', { name: 'Next' }).click(); await shot(panel, 'setup-advisor');
    await panel.getByRole('button', { name: 'Finish setup' }).click();
    await until('setup finishes', async () => !(await panel.locator('#setup.on').count()));

    // overlay key
    await focusGame(); x('key', 'F5'); await until('overlay key hides the overlay', () => app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Path of Retards').isVisible()));

    // compare cursor
    await focusGame(); await over('a'); x('key', 'F8');
    await until('first item is picked up', async () => /second item/.test(await hud.locator('#reticle span').textContent())); await over('b'); await screenShot('live-cursor');
    x('key', 'F8'); await until('verdict names the better item', async () => /Dread Shell is better/.test(await hud.locator('#card').textContent())); await screenShot('live-verdict');

    // save worn gear, then try to sell an upgrade
    await main((p) => p.handlers.gearScan()); await focusGame(); await over('a'); x('key', 'F8');
    await until('worn armour is saved', () => main((p) => p.S.gear.body?.name === 'Woe Ward')); x('key', 'Escape');
    await over('b'); const n0 = await game.evaluate(() => copies); x('keydown', 'ctrl'); await sleep(700); x('keyup', 'ctrl');
    assert.equal(await game.evaluate(() => copies), n0); console.log('ok   sell guard stays off outside town');
    fs.appendFileSync(log, 'Generating level 1 area "G1_town" with seed 1\n'); await until('town is recognised', () => main((p) => p.live.zone?.safe === true));
    x('keydown', 'ctrl'); await until('sell guard warns about an upgrade', async () => /Don't sell this/.test(await hud.locator('#toasts').textContent())); x('keyup', 'ctrl'); await screenShot('live-sell');

    // loot drop
    await until('screen watch is running', () => hud.evaluate(() => !!watch?.timer));
    await sleep(1500); assert.ok(!/Jackpot/.test(await hud.locator('#toasts').textContent())); console.log('ok   no false alarm before the drop');
    await game.evaluate(() => { document.getElementById('drop').style.display = 'block'; });
    await until('drop on screen raises an alert', async () => /Jackpot drop/.test(await hud.locator('#toasts').textContent())); await screenShot('live-loot');

    // level and act
    const loot = panel.locator('#alerts');
    fs.appendFileSync(log, 'Generating level 40 area "G3_7" with seed 1\n'); await until('entering a boss zone gives a heads-up', async () => /Ignagduk, the Bog Witch is here/.test(await hud.locator('#toasts').textContent()));
    await until('picks follow the act', async () => /act 3, The Azak Bog/.test(await loot.textContent()) && /Uncut Spirit Gem \(Level 10\)/.test(await loot.textContent())); await main((p) => p.send(p.panel, 'tab', 'alerts')); await shot(panel, 'alerts');
    await loot.getByRole('button', { name: 'Stop alerting me about Exalted Orb' }).click({ force: true }); await loot.getByLabel('Add an item').fill('orb of annulment'); await loot.getByRole('button', { name: 'Add item' }).click();
    await until('a turned-off pick and an added item reach the filter', () => { const f = fs.readFileSync(path.join(filters, 'PathOfRetards.filter'), 'utf8'); return !f.includes('"Exalted Orb"') && f.includes('AreaLevel <= 100') && (f.match(/"Orb of Annulment"/g) || []).length === 2; });
    if (process.env.HTTPS_PROXY || process.env.POR_ONLINE) await until('real item pictures load', () => panel.evaluate(() => { const i = [...document.querySelectorAll('#alerts img.art')]; return i.length > 6 && i.every((x) => x.complete && x.naturalWidth > 20); }), 20000);
    await main((p) => p.handlers.set({ muted: [], customBases: [] }));

    // talking back
    await hud.evaluate(() => { window.said = []; speechSynthesis.speak = (u) => said.push(u.text); });
    for (const [text, done] of [['Pick up the bow. It has', false], ['Pick up the bow. It has **20.5%** more damage.', false], ['Pick up the bow. It has **20.5%** more damage. Go', true]]) await main((p, d) => p.send(p.hud, 'answer', { question: 'q', speak: true, ...d }), { text, done });
    await until('answers are spoken a sentence at a time', async () => (await hud.evaluate(() => said.join('|'))) === 'Pick up the bow.|It has 20.5% more damage.|Go'); await main((p) => p.send(p.hud, 'answer', { question: 'typed', text: 'Silent.', done: true })); assert.equal(await hud.evaluate(() => said.length), 3);

    // updates
    await until('an update is offered', async () => /Update to 9\.9\.9/.test(await panel.locator('.upd').textContent()));

    // questions
await main((p) => p.handlers.ask('hello')); await until('asking without the model explains what to do', async () => /Download the advisor first/.test(await panel.locator('#log').textContent()));
    await until('the AI engine loads inside the app', () => main((p) => !!p.live.engine?.probe), 30000);
    if (process.env.POR_MODEL) { // a real model file: a full question and answer inside the app
      fs.mkdirSync(path.join(tmp, 'model'), { recursive: true }); fs.symlinkSync(process.env.POR_MODEL, path.join(tmp, 'model', 'Qwen3.5-4B-Q4_K_M.gguf')); await main((p) => p.handlers.set({ ai: 'fast' })); await main((p) => { p.handlers.ask('How does deflect work?'); });
      await until('the local AI answers inside the app', async () => /40\s?%/.test(await panel.locator('#log').textContent()) && main((p) => !p.live.busy), 150000); await main((p) => p.send(p.panel, 'tab', 'ask')); await shot(panel, 'real-answer');
      console.log('     answer:', await main((p) => p.live.history.at(-1).content));
    }
    console.log(process.exitCode ? 'FAILED' : 'ALL PASSED');
  } catch (e) { console.error('FAIL', e.message, await game.evaluate(() => ({ over, copies, focus: document.hasFocus(), keys: window.keys })), x('getwindowfocus', 'getwindowname')); await screenShot('fail'); process.exitCode = 1; }
  await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {}); await browser.close(); feed.close(); wm.forEach((p) => p.kill()); process.exit();
})();
