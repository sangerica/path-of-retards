const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const worth = require('../src/lib/worth'), { buildBlock } = require('../src/lib/loot'), { makeArt, artName } = require('../src/lib/art'), { DEFAULT_PROFILE } = require('../src/lib/score'), { parseItem } = require('../src/lib/item'), S = require('./samples');
const profile = { ...DEFAULT_PROFILE, damage: 'attackEle', defence: 'evasion', level: 34, resists: { fire: 20, cold: 75, lightning: 70, chaos: 12 } };
const gear = { weapon: { name: 'Old Bow', base: 'Warden Bow', reqLevel: 11 }, helmet: { name: 'New Hood', base: 'Hunter Hood', reqLevel: 33 } };
const at = (id, level, p = profile) => worth.now({ profile: p, gear, zone: { id, level, safe: /town/.test(id) } }), names = (n) => n.picks.map((x) => x.name);
test('knows the act and the zone', () => {
  assert.deepEqual([at('G3_3', 34).act, at('G3_3', 34).place], [3, 'Jungle Ruins']);
  assert.equal(at('G6_2', 61).act, 6); assert.equal(at('MapSomewhere', 79).act, 0); assert.equal(at('G1_town', 15).area, 34, 'a town goes by your own level');
  assert.equal(worth.now({ profile, gear, zone: null }).act, 3);
});
test('picks change with level', () => {
  const early = names(at('G1_11', 10)), mid = names(at('G3_3', 34)), late = names(at('MapX', 79));
  assert.ok(early.includes('Uncut Skill Gem (Level 3)') && !early.includes("Greater Jeweller's Orb"));
  assert.ok(mid.includes('Cultist Bow'), 'a better bow than the level 11 one'); assert.ok(mid.includes('Ruby Ring') && !mid.includes('Sapphire Ring'), 'only the short resistance');
  assert.ok(late.includes('Perfect Exalted Orb') && !late.includes('Orb of Alchemy')); assert.ok(!mid.some((x) => /Hood|Helm/.test(x)), 'a current helmet is left alone');
});
test('boss rewards name bosses that are really in that zone', () => {
  for (const [id, [boss]] of Object.entries(worth.REWARDS)) { const z = worth.DATA.zones[id]; assert.ok(z, id); if (id !== 'G1_12') assert.ok(z[3].includes(boss), `${boss} in ${z[2]}`); }
  assert.match(at('G1_2', 2).bosses[0].reward, /cold resistance/); assert.equal(at('G1_town', 15).bosses.length, 0);
});
test('the filter carries every stage and only real item names', () => {
  const st = worth.stages({ profile, gear }, ['Exalted Orb']), text = buildBlock({ level: true }, [], st), all = new Set(worth.DATA.names);
  for (const r of st) { assert.ok(r.from <= r.to); if (!r.gem && !r.cls) for (const b of r.bases) assert.ok(all.has(b), b); }
  assert.ok(!text.includes('"Exalted Orb"'), 'muted'); assert.match(text, /AreaLevel >= 34\r\n\tAreaLevel <= \d+/); assert.match(text, /GemLevel >= 9\r\n\tBaseType "Uncut Skill Gem"/); assert.match(text, /AreaLevel <= 100/);
});
test('finds the right picture for rare, magic and unique items', () => {
  assert.equal(artName(parseItem(S.bow)), parseItem(S.bow).base); assert.equal(artName({ name: 'Swift Suede Bracers of Haste', base: 'Swift Suede Bracers of Haste' }), 'Suede Bracers'); assert.equal(artName({ name: 'Wanderlust', base: 'Wrapped Sandals' }), 'Wanderlust');
});
test('downloads a picture once, then reads it from disk', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'art-')); let n = 0;
  const get = makeArt(dir, async () => { n++; return new Response(Buffer.from('RIFFxxxxWEBP')); });
  await Promise.all([get('Divine Orb'), get('Divine Orb')]); await get('Divine Orb'); assert.equal(n, 1); assert.equal(await get('../../etc/passwd'), null);
  await assert.rejects(makeArt(dir, async () => new Response('<html>', { status: 404 }))('Chaos Orb')); fs.rmSync(dir, { recursive: true });
});
