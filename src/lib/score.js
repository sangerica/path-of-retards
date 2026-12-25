'use strict';
// Transparent weighted score. Rough by design: it ranks two pieces for one build, it does not price them.

const LABELS = {
  life: 'Life', mana: 'Mana', es: 'Energy shield', spirit: 'Spirit',
  fire: 'Fire resistance', cold: 'Cold resistance', lightning: 'Lightning resistance', chaos: 'Chaos resistance',
  str: 'Strength', dex: 'Dexterity', int: 'Intelligence',
  moveSpeed: 'Movement speed', attackSpeed: 'Attack speed', castSpeed: 'Cast speed',
  spellDamage: 'Spell damage', eleDamage: 'Elemental damage', physDamage: 'Physical damage',
  critChance: 'Critical hit chance', critDamage: 'Critical damage', minionDamage: 'Minion damage', minionLife: 'Minion life',
  minionLevels: 'Minion skill levels', spellLevels: 'Spell skill levels', attackLevels: 'Attack skill levels',
  rarity: 'Item rarity', lifeRegen: 'Life regeneration', manaRegen: 'Mana regeneration',
  flatPhys: 'Added physical damage', flatEle: 'Added elemental damage',
  armour: 'Armour', evasion: 'Evasion', block: 'Block chance', physDps: 'Physical DPS', eleDps: 'Elemental DPS', crit: 'Base critical chance',
};
const PERCENT = new Set(['fire', 'cold', 'lightning', 'chaos', 'moveSpeed', 'attackSpeed', 'castSpeed', 'spellDamage', 'eleDamage',
  'physDamage', 'critChance', 'critDamage', 'minionDamage', 'minionLife', 'rarity', 'manaRegen', 'block', 'crit']);
const RES = ['fire', 'cold', 'lightning', 'chaos'];

const BASE = { life: 1, mana: 0.35, spirit: 1.2, fire: 1.4, cold: 1.4, lightning: 1.4, chaos: 1.6, str: 0.25, dex: 0.25, int: 0.25,
  moveSpeed: 4, rarity: 0.6, lifeRegen: 0.8, manaRegen: 0.25, block: 1.5 };
const DAMAGE = {
  attackPhys: { physDps: 1.6, eleDps: 0.8, attackSpeed: 3, flatPhys: 5, flatEle: 2.5, physDamage: 1, eleDamage: 0.4, critChance: 0.8, critDamage: 0.8, attackLevels: 28, crit: 5 },
  attackEle: { physDps: 0.8, eleDps: 1.6, attackSpeed: 3, flatPhys: 2.5, flatEle: 4, physDamage: 0.3, eleDamage: 1, critChance: 0.8, critDamage: 0.8, attackLevels: 28, crit: 5 },
  spell: { spellDamage: 1, castSpeed: 2.5, spellLevels: 32, critChance: 0.7, critDamage: 0.7, mana: 0.6, manaRegen: 0.6, eleDamage: 0.6 },
  minion: { minionDamage: 1, minionLife: 0.7, minionLevels: 32, spirit: 2.4, castSpeed: 0.6, mana: 0.5 },
};
const DEFENCE = {
  armour: { armour: 0.09, evasion: 0.03, es: 0.2 },
  evasion: { evasion: 0.09, armour: 0.03, es: 0.2 },
  es: { es: 0.7, evasion: 0.03, armour: 0.03, life: 0.7 },
  hybrid: { es: 0.45, evasion: 0.06, armour: 0.06 },
};
const DEFAULT_PROFILE = { damage: 'attackPhys', defence: 'armour', level: 1, resists: { fire: null, cold: null, lightning: null, chaos: null } };

const allStats = (item) => {
  const { armour, evasion, block, physDps, eleDps, crit, es } = item.props;
  const out = { ...item.stats };
  for (const [k, v] of Object.entries({ armour, evasion, block, physDps, eleDps, crit })) if (v) out[k] = v;
  if (es) out.es = (out.es || 0) + es;
  return out;
};

// `worn` is the piece this one would replace: resistance past the 75% cap is worth nothing.
function scoreItem(item, profile = DEFAULT_PROFILE, worn = null) {
  const w = { ...BASE, ...DAMAGE[profile.damage], ...DEFENCE[profile.defence] };
  const s = allStats(item), wornStats = worn ? allStats(worn) : {};
  let score = 0;
  for (const [k, v] of Object.entries(s)) {
    let value = v;
    const total = RES.includes(k) ? profile.resists?.[k] : null;
    if (total != null && total !== '') {
      const without = Number(total) - (wornStats[k] || 0);
      value = Math.max(0, Math.min(75, without + v) - Math.min(75, without));
    }
    score += value * (w[k] || 0);
  }
  return Math.round(score);
}

const fmt = (k, v) => `${Math.round(v * 10) / 10}${PERCENT.has(k) ? '%' : ''}`;

function compareItems(a, b, profile = DEFAULT_PROFILE, worn = null) {
  if (!a.slot || !b.slot) return { ok: false, error: `${(!a.slot ? a : b).name} isn't a piece of gear I can score.` };
  if (a.slot !== b.slot) return { ok: false, error: `Those go in different slots (${a.itemClass} and ${b.itemClass}). Pick two pieces for the same slot.` };
  const sa = allStats(a), sb = allStats(b);
  const scoreA = scoreItem(a, profile, worn), scoreB = scoreItem(b, profile, worn);
  const w = { ...BASE, ...DAMAGE[profile.damage], ...DEFENCE[profile.defence] };
  const rows = [...new Set([...Object.keys(sa), ...Object.keys(sb)])]
    .map((k) => ({ key: k, label: LABELS[k] || k, a: sa[k] || 0, b: sb[k] || 0, aText: fmt(k, sa[k] || 0), bText: fmt(k, sb[k] || 0),
      diff: (sb[k] || 0) - (sa[k] || 0), matters: !!w[k], impact: Math.abs(((sb[k] || 0) - (sa[k] || 0)) * (w[k] || 0)) }))
    .sort((x, y) => y.impact - x.impact);
  const top = Math.max(scoreA, scoreB, 1);
  const margin = Math.round((Math.abs(scoreA - scoreB) / top) * 100);
  const winner = margin < 5 ? null : scoreA > scoreB ? 'a' : 'b';
  const caveats = [];
  for (const it of [a, b]) {
    if (!it.identified) caveats.push(`${it.name} is unidentified, so its modifiers aren't counted.`);
    if (it.rarity === 'Unique') caveats.push(`${it.name} is unique. Its special effects aren't in the score.`);
    else if (it.unscored.length) caveats.push(`Not scored on ${it.name}: ${it.unscored.slice(0, 3).join('; ')}.`);
    if (profile.level > 1 && it.reqLevel > profile.level) caveats.push(`${it.name} needs level ${it.reqLevel}. You're ${profile.level}.`);
  }
  if (a.slot === 'weapon' && a.twoHanded !== b.twoHanded) caveats.push('One is two-handed, so remember what you gain or lose in the off hand.');
  const lead = winner === 'a' ? -1 : 1;
  const reasons = winner ? rows.filter((r) => r.diff * lead > 0 && r.matters).slice(0, 3)
    .map((r) => `${fmt(r.key, Math.abs(r.diff))} more ${r.label.toLowerCase().replace('dps', 'DPS')}`) : [];
  return { ok: true, winner, margin, scoreA, scoreB, rows, reasons, caveats };
}

// Rolls worth a second look on any build before they go to a vendor.
const GOOD_ROLL = { life: 100, spirit: 40, moveSpeed: 30, chaos: 20, spellLevels: 3, attackLevels: 3, minionLevels: 3, physDps: 250, eleDps: 300 };
const notableRolls = (item) => {
  const s = allStats(item);
  return Object.entries(GOOD_ROLL).filter(([k, min]) => (s[k] || 0) >= min).map(([k]) => `${fmt(k, s[k])} ${LABELS[k].toLowerCase().replace('dps', 'DPS')}`);
};

// Should we stop the player from selling this? Returns null when it is fine to sell.
function sellCheck(item, gear, profile = DEFAULT_PROFILE) {
  if (!item || !item.slot) return null;
  if (Object.values(gear).some((g) => g && g.text === item.text)) return { level: 'worn', title: 'You saved this as worn gear', detail: item.name };
  if (!item.identified) return item.rarity === 'Unique' || item.rarity === 'Rare'
    ? { level: 'look', title: 'Identify it before you sell', detail: `${item.name} is an unidentified ${item.rarity.toLowerCase()}.` } : null;
  const slots = item.slot === 'ring' ? ['ring1', 'ring2'] : [item.slot];
  let best = null;
  for (const slot of slots) {
    const worn = gear[slot];
    if (!worn || worn.partial) continue; // imported weapons have no damage figures to compare with
    const c = compareItems(worn, item, profile, worn);
    if (c.ok && c.winner === 'b' && (!best || c.scoreB - c.scoreA > best.c.scoreB - best.c.scoreA)) best = { c, worn };
  }
  if (best) {
    const later = profile.level > 1 && item.reqLevel > profile.level;
    return { level: 'upgrade', title: later ? `Keep this for level ${item.reqLevel}` : "Don't sell this, wear it",
      detail: `${item.name} beats your ${best.worn.name} by ${best.c.margin}%: ${best.c.reasons.join(', ')}.`, compare: best.c, worn: best.worn };
  }
  if (item.rarity === 'Unique') return { level: 'look', title: 'Check the price first', detail: `${item.name} is unique. Look it up on trade before you sell.` };
  const rolls = notableRolls(item);
  if (rolls.length >= 2) return { level: 'look', title: 'This could be worth trading', detail: `${item.name} has ${rolls.join(', ')}.` };
  return null;
}

module.exports = { scoreItem, compareItems, sellCheck, DEFAULT_PROFILE, LABELS };
