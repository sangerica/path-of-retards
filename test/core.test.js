const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { parseItem } = require('../src/lib/item');
const { compareItems, sellCheck, scoreItem, DEFAULT_PROFILE } = require('../src/lib/score');
const { parseLogLine, watchLog } = require('../src/lib/gamelog');
const Loot = require('../src/lib/loot');
const { ask, gameState } = require('../src/lib/advisor');
const S = require('./samples');

test('parses a rare armour with advanced rolls, runes and local defences', () => {
  const i = parseItem(S.bodyGood);
  assert.equal(i.slot, 'body'); assert.equal(i.rarity, 'Rare'); assert.equal(i.name, 'Dread Shell'); assert.equal(i.base, 'Full Plate');
  assert.equal(i.stats.life, 112); assert.equal(i.stats.fire, 38); assert.equal(i.props.armour, 1204);
  assert.equal(i.reqLevel, 65); assert.equal(i.itemLevel, 79);
  assert.ok(!i.unscored.length, i.unscored.join());
});
test('weapon DPS comes from the damage lines and local mods are not counted twice', () => {
  const i = parseItem(S.bow);
  assert.equal(i.props.physDps, 112.5); assert.equal(i.props.eleDps, 45);
  assert.equal(i.stats.flatPhys, undefined); assert.equal(i.stats.attackSpeed, undefined);
});
test('non-item clipboard text is ignored', () => { assert.equal(parseItem('hello'), null); assert.equal(parseItem(''), null); });
test('currency parses but has no slot', () => assert.equal(parseItem(S.divine).slot, null));

test('better body armour wins, with reasons', () => {
  const c = compareItems(parseItem(S.bodyBad), parseItem(S.bodyGood));
  assert.equal(c.winner, 'b'); assert.ok(c.margin > 5); assert.ok(c.reasons.length);
  assert.equal(compareItems(parseItem(S.bodyGood), parseItem(S.bodyBad)).winner, 'a');
});
test('different slots are refused', () => assert.equal(compareItems(parseItem(S.bow), parseItem(S.bodyBad)).ok, false));
test('resistance above the 75% cap is worth nothing', () => {
  const ring = parseItem(S.ringFire);
  const capped = { ...DEFAULT_PROFILE, resists: { fire: 75 } }, open = { ...DEFAULT_PROFILE, resists: { fire: 0 } };
  assert.ok(scoreItem(ring, open) > scoreItem(ring, capped));
});
test('sell guard: upgrade warns, junk is silent, worn and unidentified are flagged', () => {
  const gear = { body: parseItem(S.bodyBad) };
  assert.equal(sellCheck(parseItem(S.bodyGood), gear).level, 'upgrade');
  assert.equal(sellCheck(parseItem(S.bodyBad), { body: parseItem(S.bodyGood) }), null);
  assert.equal(sellCheck(parseItem(S.bodyBad), gear).level, 'worn');
  assert.equal(sellCheck(parseItem(S.unid), {}).level, 'look');
  assert.equal(sellCheck(parseItem(S.divine), gear), null);
});
test('sell guard compares a ring with both worn rings', () => {
  const r = sellCheck(parseItem(S.ringFire), { ring1: parseItem(S.ringFire2), ring2: parseItem(S.ringJunk) });
  assert.equal(r.level, 'upgrade'); assert.match(r.detail, /Bent Loop/);
});

test('log lines: town, map and level up', () => {
  const pre = '2026/12/25 20:00:00 123 abc [DEBUG Client 1] ';
  assert.equal(parseLogLine(pre + 'Generating level 1 area "G1_town" with seed 1').safe, true);
  assert.equal(parseLogLine(pre + 'Generating level 79 area "MapAugury" with seed 9').safe, false);
  assert.deepEqual(parseLogLine('2026/12/25 20:00:00 1 a [INFO Client 1] : Zed (Monk) is now level 12'), { type: 'level', name: 'Zed', ascendancy: 'Monk', level: 12 });
  assert.equal(parseLogLine('2026/12/25 20:00:00 1 a [INFO Client 1] @From Bob: x (y) is now level 99 lol'), null);
});
test('log watcher catches up, then follows new lines', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'por-')), 'Client.txt');
  fs.writeFileSync(f, 'Generating level 2 area "G1_2" with seed 1\nGenerating level 1 area "G1_town" with seed 1\n');
  const got = []; const stop = watchLog(f, (e) => got.push(e.id), 20);
  assert.deepEqual(got, ['G1_town']);
  fs.appendFileSync(f, 'Generating level 3 area "G1_'); await new Promise((r) => setTimeout(r, 60));
  fs.appendFileSync(f, '4" with seed 1\n'); await new Promise((r) => setTimeout(r, 60)); stop();
  assert.deepEqual(got, ['G1_town', 'G1_4']);
});

test('filter block goes on top and is replaced, never stacked', () => {
  const on = { jackpot: true, unique: true };
  const once = Loot.mergeFilter('Show\r\n\tClass "Rings"\r\n', Loot.buildBlock(on));
  assert.ok(once.indexOf('Divine Orb') < once.indexOf('Class "Rings"'));
  const twice = Loot.mergeFilter(once, Loot.buildBlock({ unique: true }));
  assert.equal(twice.match(/>>> Path of Retards/g).length, 1); assert.ok(!twice.includes('Divine Orb')); assert.ok(twice.includes('Class "Rings"'));
});
test('custom item names cannot break out of the filter syntax', () => {
  assert.ok(!Loot.buildBlock({ custom: true }, ['Bad"\nHide']).includes('\nHide'));
});
const frame = (w, h, paint) => { const p = new Uint8ClampedArray(w * h * 4).fill(30); paint((x, y, c) => p.set([...c, 255], (y * w + x) * 4)); return p; };
test('colour scan finds a label with text on it, ignores specks', () => {
  const lab = frame(400, 200, (set) => { for (let y = 90; y < 112; y++) for (let x = 100; x < 220; x++) set(x, y, x % 9 < 4 && y > 95 && y < 107 ? [0, 0, 0] : [250, 6, 160]); });
  assert.deepEqual(Object.keys(Loot.detectTiers(lab, 400, 200)), ['jackpot']);
  const specks = frame(400, 200, (set) => { for (let i = 0; i < 300; i++) set((i * 37) % 400, (i * 53) % 200, [255, 0, 168]); });
  assert.deepEqual(Loot.detectTiers(specks, 400, 200), {});
});
test('a drop alerts once while it stays on screen', () => {
  const a = Loot.makeAlerter(8000);
  assert.deepEqual(a({ unique: 1 }, 1), ['unique']); assert.deepEqual(a({ unique: 1 }, 5000), []);
  assert.deepEqual(a({}, 9000), []); assert.deepEqual(a({ unique: 1 }, 20000), ['unique']);
});

const fakeClient = (steps, calls) => ({ beta: { messages: { stream(p) {
  calls.push(structuredClone(p)); const s = steps.shift(); let cb;
  return { on: (_, f) => { cb = f; }, finalMessage: async () => { if (s.error) throw s.error; if (s.text) cb(s.text); return { content: [], ...s }; } };
} } } });
const state = { profile: { ...DEFAULT_PROFILE, level: 40 }, gear: { body: parseItem(S.bodyGood) }, zone: { id: 'G1_town', level: 1 } };
test('advisor sends game state and resumes a paused search', async () => {
  const calls = [];
  const client = fakeClient([{ stop_reason: 'pause_turn', container: { id: 'c1' } }, { stop_reason: 'end_turn', text: 'Cap fire first.' }], calls);
  assert.equal(await ask({ client, model: 'm', question: 'what next?', state }), 'Cap fire first.');
  assert.match(calls[0].messages[0].content, /Dread Shell[\s\S]*what next\?/); assert.equal(calls[1].container, 'c1');
});
test('advisor reports a refusal and retries when a site blocks the crawler', async () => {
  await assert.rejects(ask({ client: fakeClient([{ stop_reason: 'refusal' }], []), model: 'm', question: 'q', state }), /declined/);
  const { BadRequestError } = require('@anthropic-ai/sdk').default; const calls = [];
  const error = new BadRequestError(400, { error: { message: 'allowed_domains: domain not accessible' } }, undefined, new Headers());
  assert.equal(await ask({ client: fakeClient([{ error }, { stop_reason: 'end_turn', text: 'ok' }], calls), model: 'm', question: 'q', state }), 'ok');
  assert.equal(calls[1].tools[0].allowed_domains, undefined);
});
test('game state leaves out what is unknown', () => assert.ok(!gameState({ profile: DEFAULT_PROFILE, gear: {} }).includes('Zone')));
