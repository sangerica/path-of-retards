'use strict';
// Parses the text PoE2 puts on the clipboard when you press Ctrl+C over an item (English client).

const SLOT_BY_CLASS = {
  'Body Armours': 'body', Helmets: 'helmet', Gloves: 'gloves', Boots: 'boots', Belts: 'belt',
  Amulets: 'amulet', Rings: 'ring',
  Shields: 'offhand', Bucklers: 'offhand', Foci: 'offhand', Quivers: 'offhand',
};
const WEAPON_CLASSES = new Set([
  'Bows', 'Crossbows', 'Wands', 'Sceptres', 'Staves', 'Quarterstaves', 'Warstaves', 'Spears', 'Flails', 'Claws', 'Daggers',
  'One Hand Maces', 'Two Hand Maces', 'One Hand Swords', 'Two Hand Swords', 'One Hand Axes', 'Two Hand Axes', 'Talismans',
]);
const TWO_HANDED = new Set(['Bows', 'Crossbows', 'Staves', 'Quarterstaves', 'Warstaves', 'Two Hand Maces', 'Two Hand Swords', 'Two Hand Axes', 'Talismans']);

const N = '([+-]?\\d+(?:\\.\\d+)?)';
const re = (s) => new RegExp('^' + s.replace(/#/g, N) + '$', 'i');
const one = (key) => (n) => ({ [key]: n[0] });
// First match wins. A mod that matches nothing is reported as "not scored" instead of being dropped silently.
const MODS = [
  [re('# to maximum Life'), one('life')],
  [re('# to maximum Mana'), one('mana')],
  [re('# to maximum Energy Shield'), one('es')],
  [re('# to Spirit'), one('spirit')],
  [re('#% to Fire Resistance'), one('fire')],
  [re('#% to Cold Resistance'), one('cold')],
  [re('#% to Lightning Resistance'), one('lightning')],
  [re('#% to Chaos Resistance'), one('chaos')],
  [re('#% to all Elemental Resistances'), (n) => ({ fire: n[0], cold: n[0], lightning: n[0] })],
  [re('#% to (Fire|Cold|Lightning|Chaos) and (Fire|Cold|Lightning|Chaos) Resistances'),
    (n, m) => ({ [m[2].toLowerCase()]: n[0], [m[3].toLowerCase()]: n[0] })],
  [re('# to (Strength|Dexterity|Intelligence)'), (n, m) => ({ [m[2].slice(0, 3).toLowerCase()]: n[0] })],
  [re('# to all Attributes'), (n) => ({ str: n[0], dex: n[0], int: n[0] })],
  [re('#% increased Movement Speed'), one('moveSpeed')],
  [re('#% increased Attack Speed'), one('attackSpeed')],
  [re('#% increased Cast Speed'), one('castSpeed')],
  [re('#% increased Spell Damage'), one('spellDamage')],
  [re('#% increased (?:Fire|Cold|Lightning|Chaos) Damage'), one('spellDamage')],
  [re('#% increased Elemental Damage(?: with Attacks)?'), one('eleDamage')],
  [re('#% increased (?:Global )?Physical Damage'), one('physDamage')],
  [re('#% increased Critical Hit Chance(?: for (?:Attacks|Spells))?'), one('critChance')],
  [re('#%? (?:to|increased) Critical (?:Damage Bonus|Hit Chance)(?: for (?:Attacks|Spells))?'), one('critDamage')],
  [re('#% increased Critical Spell Damage Bonus'), one('critDamage')],
  [re('Minions deal #% increased Damage'), one('minionDamage')],
  [re('Minions have #% increased maximum Life'), one('minionLife')],
  [re('# to Level of all Minion Skills'), one('minionLevels')],
  [re('# to Level of all (?:Fire|Cold|Lightning|Chaos|Physical)? ?Spell Skills'), one('spellLevels')],
  [re('# to Level of all (?:Attack|Melee|Projectile) Skills'), one('attackLevels')],
  [re('#% increased Rarity of Items found'), one('rarity')],
  [re('# Life Regeneration per second'), one('lifeRegen')],
  [re('#% increased Mana Regeneration Rate'), one('manaRegen')],
  [re('Adds # to # Physical Damage(?: to Attacks)?'), (n) => ({ flatPhys: (n[0] + n[1]) / 2 })],
  [re('Adds # to # (?:Fire|Cold|Lightning|Chaos) Damage(?: to Attacks)?'), (n) => ({ flatEle: (n[0] + n[1]) / 2 })],
];
// Already folded into the item's own DPS / defence lines, so counting them again would double up.
const LOCAL_WEAPON = new Set(['flatPhys', 'flatEle', 'attackSpeed', 'physDamage', 'critChance', 'critDamage']);
const LOCAL_ARMOUR = /increased (?:Armour|Evasion|Energy Shield)|to (?:Armour|Evasion Rating|maximum Energy Shield)$/i;

const num = (s) => parseFloat(String(s).replace(/,/g, ''));
const avgRanges = (s) => [...s.matchAll(/(\d+)-(\d+)/g)].reduce((t, m) => t + (+m[1] + +m[2]) / 2, 0);

function parseItem(raw) {
  const text = String(raw || '').replace(/\r/g, '').trim();
  if (!text.startsWith('Item Class:')) return null;
  const sections = text.split(/\n-{4,}\n?/).map((s) => s.split('\n').map((l) => l.trim()).filter(Boolean));
  const head = sections[0];
  const field = (k) => (head.find((l) => l.startsWith(k + ':')) || '').slice(k.length + 1).trim();
  const names = head.filter((l) => !/^(Item Class|Rarity):/.test(l) && !/^You cannot use this item/.test(l));
  const itemClass = field('Item Class');
  const weapon = WEAPON_CLASSES.has(itemClass);
  const item = {
    text, itemClass, rarity: field('Rarity') || 'Normal',
    name: names[0] || 'Unknown item', base: names[1] || names[0] || '',
    slot: weapon ? 'weapon' : SLOT_BY_CLASS[itemClass] || null,
    twoHanded: TWO_HANDED.has(itemClass),
    props: {}, stats: {}, mods: [], unscored: [], reqLevel: 0, itemLevel: 0,
    identified: true, corrupted: false,
  };
  const p = item.props;
  let physAvg = 0, eleAvg = 0;

  for (const lines of sections.slice(1)) {
    for (const line of lines) {
      let m;
      if (line === 'Unidentified') item.identified = false;
      else if (/^(Twice )?Corrupted$/.test(line)) item.corrupted = true;
      else if ((m = line.match(/^Item Level: (\d+)/))) item.itemLevel = +m[1];
      else if ((m = line.match(/^(?:Requires:? )?Level:? (\d+)/))) item.reqLevel = +m[1];
      else if ((m = line.match(/^Quality.*?: \+?(\d+)%/))) p.quality = +m[1];
      else if ((m = line.match(/^Armour: ([\d,]+)/))) p.armour = num(m[1]);
      else if ((m = line.match(/^Evasion(?: Rating)?: ([\d,]+)/))) p.evasion = num(m[1]);
      else if ((m = line.match(/^Energy Shield: ([\d,]+)/))) p.es = num(m[1]);
      else if ((m = line.match(/^Spirit: ([\d,]+)/))) item.stats.spirit = (item.stats.spirit || 0) + num(m[1]);
      else if ((m = line.match(/^Block chance: ([\d.]+)%/i))) p.block = num(m[1]);
      else if (/^Physical Damage: /.test(line)) physAvg += avgRanges(line);
      else if (/^(Elemental|Fire|Cold|Lightning|Chaos) Damage: /.test(line)) eleAvg += avgRanges(line);
      else if ((m = line.match(/^Critical Hit Chance: ([\d.]+)%/))) p.crit = num(m[1]);
      else if ((m = line.match(/^Attacks per Second: ([\d.]+)/))) p.aps = num(m[1]);
      else if (/^(Requirements|Requires|Sockets|Str|Dex|Int|Strength|Dexterity|Intelligence|Reload Time|Stack Size|Range|Limited to|Radius|Note)\b.*:/.test(line)) continue;
      else if (/^\{.*\}$/.test(line)) continue; // advanced-description header
      else addMod(item, line, weapon);
    }
  }
  if (p.aps) {
    p.physDps = Math.round(physAvg * p.aps * 10) / 10;
    p.eleDps = Math.round(eleAvg * p.aps * 10) / 10;
    p.dps = Math.round((p.physDps + p.eleDps) * 10) / 10;
  }
  return item;
}

function addMod(item, line, weapon) {
  const kind = (line.match(/\((implicit|enchant|rune|crafted|fractured|desecrated)\)$/) || [])[1] || 'explicit';
  const clean = line
    .replace(/\s*\((implicit|enchant|rune|crafted|fractured|desecrated|augmented)\)$/, '')
    .replace(/(\d)\(-?[\d.]+--?[\d.]+\)/g, '$1') // advanced rolls: 45(40-49) -> 45
    .replace(/\s*[—-]\s*Unscalable Value$/, '');
  if (!/\d/.test(clean)) { // flavour text and wordy mods
    if (item.rarity === 'Unique' && clean.length < 90) item.mods.push({ text: clean, kind });
    return;
  }
  item.mods.push({ text: clean, kind });
  if (!weapon && item.slot && LOCAL_ARMOUR.test(clean) && (item.props.armour || item.props.evasion || item.props.es)) return;
  for (const [rx, fn] of MODS) {
    const m = clean.match(rx);
    if (!m) continue;
    const got = fn(m.slice(1).map(parseFloat).filter((x) => !Number.isNaN(x)), m);
    for (const [k, v] of Object.entries(got)) {
      if (weapon && item.props.aps && LOCAL_WEAPON.has(k)) continue;
      item.stats[k] = (item.stats[k] || 0) + v;
    }
    return;
  }
  item.unscored.push(clean);
}

module.exports = { parseItem, addMod };
