'use strict';
// What is worth picking up right now, for this level, act and build. The same picks drive the list in the
// app and the loot filter, which carries every stage at once so it never has to be reloaded while levelling.
const DATA = require('../data/game.json');
const { gear: BASES, zones: ZONES, bossUniques: BOSS_UNIQUES } = DATA;

// Permanent bonuses that campaign bosses drop once. Only the ones that more than one guide agrees on.
const REWARDS = {
  G1_2: ['Beira of the Rotten Pack', '+10% cold resistance, for good'], G1_11: ['The Crowbell', '2 weapon set passive points'],
  G1_12: ['The King in the Mists', '+30 spirit, for good'], G1_15: ['Candlemass, the Living Rite', '+20 maximum life, for good'],
  G2_4_1: ['Kabala, Constrictor Queen', '2 weapon set passive points'], G3_6_1: ['Blackjaw, the Remnant', '+10% fire resistance, for good'],
  G3_7: ['Ignagduk, the Bog Witch', '+30 spirit, for good'], G5_8_2: ['Heart of the Blight', '+40 spirit, for good'],
};
// [name, from area level, up to area level, why]. The start is never earlier than the game lets it drop.
const CURRENCY = [
  ['Regal Orb', 5, 64, 'Turns a good magic item rare'], ['Orb of Alchemy', 5, 64, 'Turns a plain item rare'], ["Artificer's Orb", 5, 64, 'Adds a rune socket'],
  ['Exalted Orb', 5, 74, 'Adds a modifier to a rare item'], ["Lesser Jeweller's Orb", 25, 45, 'Third support socket on a skill'], ["Gemcutter's Prism", 12, 100, 'Raises gem quality'],
  ['Vaal Orb', 35, 74, 'Corrupts an item, and trades well'], ["Greater Jeweller's Orb", 45, 100, 'Fourth support socket on a skill'],
  ['Greater Exalted Orb', 72, 100, 'Adds a stronger modifier'], ['Greater Regal Orb', 72, 100, 'Adds a stronger modifier'], ['Greater Chaos Orb', 72, 100, 'Swaps in a stronger modifier'],
  ['Perfect Exalted Orb', 79, 100, 'Adds a top modifier'], ['Perfect Regal Orb', 79, 100, 'Adds a top modifier'], ['Perfect Chaos Orb', 79, 100, 'Swaps in a top modifier'],
];
const GEMS = [1, 4, 7, 11, 15, 19, 23, 27, 32, 37, 42, 47, 53, 59]; // area level where uncut gems of level 1, 2, 3... start
const FLASKS = Object.entries(BASES).filter(([, b]) => b[0] === 'Life Flasks').sort((a, b) => a[1][1] - b[1][1]);
const RES_RING = { fire: 'Ruby Ring', cold: 'Sapphire Ring', lightning: 'Topaz Ring', chaos: 'Amethyst Ring' };
const ARMOUR = { helmet: 'Helmets', body: 'Body Armours', gloves: 'Gloves', boots: 'Boots' };
const SLOT_NAME = { weapon: 'weapon', helmet: 'helmet', body: 'body armour', gloves: 'gloves', boots: 'boots', ring1: 'rings', ring2: 'rings', amulet: 'amulet', belt: 'belt' };
const WEIGHT = { armour: [1, 0.2, 0.2], evasion: [0.2, 1, 0.2], es: [0.1, 0.1, 2], hybrid: [0.1, 1, 2] };

function baseOf(item) { // magic items carry their base inside a longer name
  if (!item) return null;
  if (BASES[item.base]) return item.base;
  return Object.keys(BASES).filter((b) => item.name.includes(b)).sort((a, b) => b.length - a.length)[0] || null;
}
const strength = (base, profile) => { const [cls, lvl, a, e, es, dmg] = BASES[base]; const w = WEIGHT[profile.defence]; return dmg && !/Wands|Staves|Sceptres/.test(cls) ? dmg : a || e || es ? a * w[0] + e * w[1] + es * w[2] : lvl; };
const bestBases = (cls, level, profile, n = 1) => Object.keys(BASES).filter((b) => BASES[b][0] === cls && BASES[b][1] <= level && strength(b, profile) > 0).sort((x, y) => strength(y, profile) - strength(x, profile)).slice(0, n);

function weaponClasses(gear, profile) {
  const worn = baseOf(gear.weapon); if (worn) return [BASES[worn][0]];
  return { spell: ['Wands', 'Staves'], minion: ['Sceptres'] }[profile.damage] || [];
}

// `area` is the area level. Bosses and rare monsters drop items up to two levels above it.
function picksAt(area, { profile, gear = {} }) {
  const out = [], reach = area + 2, act = area >= 65 ? 0 : 1;
  const add = (p) => { if (!out.some((x) => x.name === p.name)) out.push(p); };
  const wornLevel = (slot) => { const b = baseOf(gear[slot]); return b ? Math.max(BASES[b][1], gear[slot].reqLevel || 0) : null; };
  for (const [name, from, to, why] of CURRENCY) if (area >= from && area <= to) add({ kind: 'currency', name, why, rank: /Exalted|Perfect/.test(name) ? 95 : /Jeweller/.test(name) ? 80 : 60 });

  if (area < 65) {
    const gem = GEMS.filter((l) => l <= area).length;
    add({ kind: 'gem', name: `Uncut Skill Gem (Level ${gem})`, gem: ['Uncut Skill Gem', gem], why: `Level ${gem} is the highest that drops here`, rank: 85 });
    if (gem >= 4) add({ kind: 'gem', name: `Uncut Spirit Gem (Level ${gem})`, gem: ['Uncut Spirit Gem', gem], why: 'Heralds, auras and companions', rank: 84 });
    const f = FLASKS.filter(([, b]) => b[1] <= area).pop();
    if (f && area - f[1][1] <= 5 && area > 3) add({ kind: 'flask', name: f[0], bases: [f[0]], why: 'Heals more than your last flask', rank: 70 });
  } else for (const t of ['Skill', 'Spirit']) add({ kind: 'gem', name: `Uncut ${t} Gem (Level 19)`, gem: [`Uncut ${t} Gem`, 19], why: 'Level 19 and above only', rank: 85 });

  for (const cls of weaponClasses(gear, profile)) {
    const lvl = wornLevel('weapon');
    for (const b of bestBases(cls, reach, profile, area >= 65 ? 2 : 1)) if (lvl == null || BASES[b][1] > lvl || area >= 75)
      add({ kind: 'gear', name: b, bases: [b], rarity: act ? 'Magic Rare' : 'Rare', slot: 'weapon', why: lvl == null || area >= 75 ? 'Best base for your weapon' : `Your weapon is ${area - lvl > 0 ? `${area - lvl} levels behind` : 'a weaker base'}`, rank: 90 + Math.min(9, area - (lvl ?? area)) });
  }
  for (const [slot, cls] of Object.entries(ARMOUR)) {
    const lvl = wornLevel(slot), [b] = bestBases(cls, reach, profile);
    if (!b || (lvl != null && (BASES[b][1] <= lvl || area - lvl < 8))) continue;
    add({ kind: 'gear', name: b, bases: [b], rarity: 'Rare', slot, why: lvl == null ? `Best base for your ${SLOT_NAME[slot]}` : `Your ${SLOT_NAME[slot]} ${/s$/.test(SLOT_NAME[slot]) ? 'are' : 'is'} ${area - lvl} levels behind`, rank: 50 + Math.min(30, area - (lvl ?? area)) });
  }
  for (const [r, b] of Object.entries(RES_RING)) {
    const have = profile.resists?.[r]; if (have == null || have >= (r === 'chaos' ? 0 : 75) || !BASES[b] || BASES[b][1] > reach || (area < 25 && have >= 30)) continue;
    add({ kind: 'jewellery', name: b, bases: [b], rarity: 'Rare', why: `You're at ${have}% ${r} resistance`, rank: 78 - Math.max(0, have) / 5 });
  }
  for (const [slot, cls] of [['amulet', 'Amulets'], ['belt', 'Belts']]) {
    const lvl = wornLevel(slot); if (lvl != null && area - lvl < 15) continue;
    add({ kind: 'jewellery', name: `Rare ${SLOT_NAME[slot]}`, cls, rarity: 'Rare', art: slot === 'amulet' ? 'Amber Amulet' : 'Rawhide Belt', why: lvl == null ? `You have no ${SLOT_NAME[slot]} saved` : `Yours is ${area - lvl} levels behind`, rank: 66 });
  }
  return out.sort((a, b) => b.rank - a.rank);
}

const ACT_START = [1, 16, 33, 46, 54, 61, 65];
const actAt = (area) => (area >= 65 ? 0 : ACT_START.filter((l) => l <= area).length); // 0 means maps

function now({ profile, gear, zone }) {
  const z = zone && ZONES[zone.id.replace(/^C_/, '')];
  // A town's own level says nothing about where you're fighting, so use yours.
  const area = zone && !zone.safe ? zone.level : Math.max(1, Math.min(80, profile.level));
  const act = z && z[0] ? z[0] : actAt(area), bosses = (z && !zone.safe && z[3]) || [], reward = z && !zone.safe && REWARDS[zone.id];
  const picks = picksAt(area, { profile, gear });
  return { act, area, place: z ? z[2] : zone ? zone.id : '', known: !!zone, picks,
    bosses: [...new Set([...(reward ? [reward[0]] : []), ...bosses])].map((name) => ({ name, reward: reward && reward[0] === name ? reward[1] : '', uniques: z && z[0] === 0 ? BOSS_UNIQUES[name] || [] : [] })) };
}
const endgameBosses = () => Object.entries(BOSS_UNIQUES).map(([name, uniques]) => ({ name, uniques }));

// Rules for the filter: one per pick, for the stretch of area levels where it applies.
function stages(ctx, muted = []) {
  const rules = new Map();
  for (let area = 1; area <= 82; area++) for (const p of picksAt(area, ctx)) {
    if (muted.includes(p.name)) continue;
    const key = JSON.stringify([p.gem || p.cls || p.name, p.rarity]), last = rules.get(key)?.at(-1);
    if (last && last.to === area - 1) last.to = area; else rules.set(key, [...(rules.get(key) || []), { from: area, to: area, pick: p }]);
  }
  return [...rules.values()].flat().map((r) => ({ from: r.from, to: r.to === 82 ? 100 : r.to, gem: r.pick.gem, cls: r.pick.cls, rarity: r.pick.rarity, bases: r.pick.bases || [r.pick.name] }));
}
module.exports = { now, picksAt, stages, actAt, endgameBosses, baseOf, REWARDS, DATA };
