// Rebuilds src/data/game.json after a game patch: node scripts/gamedata.js
// Sources: repoe-fork/poe2 (exported from the game files) and Path of Building 2 (zones, boss names, boss uniques).
const fs = require('fs'), path = require('path');
const RE = 'https://raw.githubusercontent.com/repoe-fork/poe2/master/data/', POB = 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/';
const EE = 'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/data/en/items.ndjson';
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.text(); };
const json = async (f) => JSON.parse(await get(RE + f));

const GEAR = { Bow: 'Bows', Crossbow: 'Crossbows', Spear: 'Spears', Warstaff: 'Quarterstaves', Wand: 'Wands', Staff: 'Staves', Sceptre: 'Sceptres', Talisman: 'Talismans', Flail: 'Flails', Claw: 'Claws', Dagger: 'Daggers',
  'One Hand Mace': 'One Hand Maces', 'Two Hand Mace': 'Two Hand Maces', 'One Hand Sword': 'One Hand Swords', 'Two Hand Sword': 'Two Hand Swords', 'One Hand Axe': 'One Hand Axes', 'Two Hand Axe': 'Two Hand Axes',
  Quiver: 'Quivers', Focus: 'Foci', Buckler: 'Bucklers', TowerShield: 'Shields', Targe: 'Shields', CrestShield: 'Shields', Helmet: 'Helmets', 'Body Armour': 'Body Armours', Gloves: 'Gloves', Boots: 'Boots',
  Ring: 'Rings', Amulet: 'Amulets', Belt: 'Belts', LifeFlask: 'Life Flasks', ManaFlask: 'Mana Flasks', UtilityFlask: 'Charms', Jewel: 'Jewels' };
const OTHER = new Set(['StackableCurrency', 'Omen', 'SoulCore', 'UncutSkillGemStackable', 'UncutReservationGemStackable', 'UncutSupportGemStackable', 'MapFragment', 'PinnacleKeyStackable', 'TowerAugmentation', 'Relic', 'Map']);

(async () => {
  const [bases, uniques, gems, areas, ee] = await Promise.all([json('base_items.json'), json('uniques.json'), json('skill_gems.json'), get(POB + 'WorldAreas.lua'), get(EE)]);
  const lua = await Promise.all(['amulet', 'belt', 'body', 'boots', 'bow', 'crossbow', 'dagger', 'flask', 'focus', 'gloves', 'helmet', 'jewel', 'mace', 'quiver', 'ring', 'sceptre', 'spear', 'staff', 'sword', 'talisman', 'wand'].map((f) => get(`${POB}Uniques/${f}.lua`)));
  const art = {}, gear = {}, names = new Set(), max = (x) => x?.max || 0;
  const put = (name, dds) => { if (name && dds && !/DNT|UNUSED/.test(name) && !art[name]) art[name] = dds.replace(/^Art\//, '').replace(/\.dds$/, ''); };
  for (const b of Object.values(bases)) {
    if (b.release_state !== 'released' || !b.name || /DNT|UNUSED|\[/.test(b.name) || !(GEAR[b.item_class] || OTHER.has(b.item_class))) continue;
    put(b.name, b.visual_identity?.dds_file);
    if (OTHER.has(b.item_class)) { if (/Currency|Omen|SoulCore|Uncut/.test(b.item_class)) names.add(b.name); continue; }
    names.add(b.name);
    if (gear[b.name] || /^Rune(forged|mastered) /.test(b.name)) continue;
    const p = b.properties, dmg = p.attack_time ? Math.round((p.physical_damage_min + p.physical_damage_max) / 2 * 1000 / p.attack_time) : 0;
    gear[b.name] = [GEAR[b.item_class], Math.max(b.drop_level, b.requirements?.level || 0), max(p.armour), max(p.evasion), max(p.energy_shield), dmg];
  }
  for (const u of Object.values(uniques)) if (!u.is_alternate_art) put(u.name, u.visual_identity?.dds_file);
  for (const g of Object.values(gems)) put(g.base_item?.display_name, g.icon_dds_file);
  const zones = {};
  for (const [, id, body] of areas.matchAll(/worldAreas\["([^"]+)"\] = \{([\s\S]*?)\n\}/g)) {
    const f = (re) => (body.match(re) || [])[1], name = f(/baseName = "([^"]*)"/), bosses = [...(f(/bossVarieties = \{([\s\S]*?)\}/) || '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    if (/DNT|UNUSED/.test(name) || !(/^G\d/.test(id) || (/isMap = true/.test(body) && name))) continue;
    zones[id] = [/isMap = true/.test(body) ? 0 : +f(/act = (\d+)/), +f(/\n\tlevel = (\d+)/), name, [...new Set(bosses)]];
  }
  const bossUniques = {};
  for (const block of lua.join('').matchAll(/\[\[\n([\s\S]*?)\]\]/g)) {
    const boss = (block[1].match(/^Source: Drops from unique\{([^}]+)\}/m) || [])[1], [name] = block[1].split('\n');
    if (boss) (bossUniques[boss] ||= []).push(name);
  }
  // A few newer pictures aren't in the export yet. The game's own image server has some of them.
  const have = new Set((await (await fetch('https://api.github.com/repos/repoe-fork/poe2/git/trees/master?recursive=1')).json().catch(() => ({}))).tree?.map((t) => t.path) || process.env.ART_LIST && fs.readFileSync(process.env.ART_LIST, 'utf8').split('\n') || []);
  const cdn = {}; let gone = 0;
  if (have.size) {
    const icons = Object.fromEntries(ee.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => /^https:\/\/web\.poecdn\.com\/gen\/image\//.test(x.icon)).map((x) => [x.name, x.icon.replace('https://web.poecdn.com/gen/image/', '')]));
    for (const [n, a] of Object.entries(art)) if (!have.has(`data/Art/${a}.webp`)) { delete art[n]; if (icons[n]) cdn[n] = icons[n]; else gone++; }
  }
  const out = path.join(__dirname, '../src/data'); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'game.json'), JSON.stringify({ art, cdn, gear, zones, bossUniques, names: [...names].sort() }));
  console.log({ art: Object.keys(art).length, cdn: Object.keys(cdn).length, noPicture: gone, gear: Object.keys(gear).length, zones: Object.keys(zones).length, bosses: Object.keys(bossUniques).length, names: names.size, KB: fs.statSync(path.join(out, 'game.json')).size >> 10 });
})().catch((e) => { console.error(e.message); process.exit(1); });
