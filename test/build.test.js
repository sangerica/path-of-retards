const test = require('node:test'), assert = require('node:assert/strict');
const { parseBuild, resistsOf, defenceOf } = require('../src/lib/build'), { sellCheck } = require('../src/lib/score'), { gameState } = require('../src/lib/advisor'), { parseItem } = require('../src/lib/item'), { DEFAULT_PROFILE } = require('../src/lib/score');
const code = require('./pobcode'), S = require('./samples');
const HELM = 'Rarity: RARE\nRaven Visor\nHunter Hood\nEvasion: 412\nUnique ID: abc\nItem Level: 66\nQuality: 20\nSockets: S\nRune: Glacial Rune\nLevelReq: 60\nImplicits: 1\n{rune}+12% to Cold Resistance\n{range:0.5}+(80-88) to maximum Life\n+31% to Fire Resistance';
const c = code({ level: 61, stats: { Life: 1817, FireResist: 75, FireResistOverCap: 6, Evasion: 900, Armour: 20 }, skills: [['Lightning Arrow', 'Martial Tempo'], ['Herald of Thunder']], items: { Helmet: HELM, 'Weapon 1': 'Rarity: RARE\nStorm Thirst\nDualstring Bow\nImplicits: 0\nAdds 6 to 141 Lightning Damage' } });
test('reads level, class, stats, skills, passives and gear', () => {
  const b = parseBuild(c);
  assert.deepEqual([b.level, b.className, b.ascendancy, b.passives, b.stats.Life], [61, 'Ranger', 'Deadeye', 84, 1817]);
  assert.deepEqual(b.skills[0], { name: 'Lightning Arrow', supports: ['Martial Tempo'], main: true, on: true });
  const h = b.gear.helmet; assert.equal(h.name, 'Raven Visor'); assert.equal(h.props.evasion, 412); assert.equal(h.stats.life, 84); assert.equal(h.stats.cold, 12); assert.equal(h.mods[0].kind, 'rune'); assert.equal(h.mods.length, 3);
  assert.deepEqual(resistsOf(b.stats), { fire: 81, cold: null, lightning: null, chaos: null }); assert.equal(defenceOf(b.stats), 'evasion');
  assert.match(gameState({ profile: DEFAULT_PROFILE, gear: b.gear, build: b }), /Lightning Arrow \[supports: Martial Tempo\]/);
});
test('an imported weapon never triggers a false sell warning', () => assert.equal(sellCheck(parseItem(S.bow), parseBuild(c).gear), null));
test('explains codes it cannot use', () => {
  assert.throws(() => parseBuild('hello there'), /isn't a Path of Building code/); assert.throws(() => parseBuild('https://pobb.in/x'), /not a link/);
  assert.throws(() => parseBuild(code({ root: 'PathOfBuilding' })), /first Path of Exile/);
});
