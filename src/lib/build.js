'use strict';
// Reads a Path of Building 2 export code: URL-safe base64 of zlib-compressed XML.
// PoB has already done the maths and saves its results in <PlayerStat>, so the numbers shown are PoB's own.
const zlib = require('zlib');
const { XMLParser } = require('fast-xml-parser');
const { addMod } = require('./item');

const SLOTS = { 'Weapon 1': ['weapon', 'Weapon'], 'Weapon 2': ['offhand', 'Off hand'], Helmet: ['helmet', 'Helmets'], 'Body Armour': ['body', 'Body Armours'], Gloves: ['gloves', 'Gloves'],
  Boots: ['boots', 'Boots'], Amulet: ['amulet', 'Amulets'], 'Ring 1': ['ring1', 'Rings'], 'Ring 2': ['ring2', 'Rings'], Belt: ['belt', 'Belts'] };
const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const cap = (s, n = 80) => String(s ?? '').slice(0, n);

function readItem(raw, slot, itemClass) {
  const lines = String(raw).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const at = lines.findIndex((l) => l.startsWith('Rarity:'));
  if (at < 0) return null;
  const rarity = { RARE: 'Rare', UNIQUE: 'Unique', MAGIC: 'Magic', NORMAL: 'Normal', RELIC: 'Unique' }[lines[at].slice(7).trim().toUpperCase()] || 'Normal';
  const named = rarity === 'Rare' || rarity === 'Unique';
  const item = { text: `pob:${slot}:${raw}`, itemClass, rarity, name: cap(lines[at + 1]), base: cap(named ? lines[at + 2] : lines[at + 1]), slot: slot.replace(/\d$/, ''),
    twoHanded: false, props: {}, stats: {}, mods: [], unscored: [], reqLevel: 0, itemLevel: 0, identified: true, corrupted: false };
  let implicits = 0;
  const variant = (String(raw).match(/^Selected Variant: (\d+)/m) || [])[1];
  for (const line of lines.slice(at + (named ? 3 : 2))) {
    let m;
    if ((m = line.match(/^(Armour|Evasion|Energy Shield): ([\d.]+)$/))) item.props[{ Armour: 'armour', Evasion: 'evasion', 'Energy Shield': 'es' }[m[1]]] = Math.round(+m[2]);
    else if ((m = line.match(/^Spirit: (\d+)$/))) item.stats.spirit = +m[1];
    else if ((m = line.match(/^LevelReq: (\d+)/))) item.reqLevel = +m[1];
    else if ((m = line.match(/^Item Level: (\d+)/))) item.itemLevel = +m[1];
    else if ((m = line.match(/^Quality: \+?(\d+)/))) item.props.quality = +m[1];
    else if ((m = line.match(/^Implicits: (\d+)/))) implicits = +m[1];
    else if (/^(Twice )?Corrupted$/.test(line)) item.corrupted = true;
    else if (/^[A-Z][A-Za-z ]*:/.test(line)) continue;
    else if ((m = line.match(/\{variant:([\d,]+)\}/)) && !m[1].split(',').includes(variant)) continue;
    else {
      const range = parseFloat((line.match(/\{range:([\d.]+)/) || [])[1] ?? '0.5');
      const kind = /\{rune\}/.test(line) ? 'rune' : /\{enchant\}/.test(line) ? 'enchant' : implicits > 0 ? 'implicit' : 'explicit';
      if (implicits > 0) implicits--;
      const text = line.replace(/\{[^}]*\}/g, '').replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => { const v = +a + range * (b - a); return String(/\./.test(a + b) ? Math.round(v * 100) / 100 : Math.round(v)); });
      if (text) addMod(item, cap(text, 160) + (kind === 'explicit' ? '' : ` (${kind})`), slot === 'weapon');
    }
  }
  // PoB leaves the finished damage out of its export, so an imported weapon can be shown but not scored.
  const { armour, evasion, es } = item.props;
  if (slot === 'weapon' || (slot === 'offhand' && !(armour || evasion || es || /quiver|focus|shield|buckler/i.test(item.base)))) item.partial = true;
  return item;
}

function parseBuild(code) {
  code = String(code || '').trim();
  if (/^https?:/i.test(code)) throw new Error('Paste the build code itself, not a link. In Path of Building 2, open Import/Export and press Generate, then Copy.');
  let xml;
  try { xml = zlib.inflateSync(Buffer.from(code.replace(/-/g, '+').replace(/_/g, '/'), 'base64'), { maxOutputLength: 20e6 }).toString('utf8'); }
  catch { throw new Error("That isn't a Path of Building code. Copy the whole code and try again."); }
  let doc;
  try { doc = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', parseAttributeValue: false, parseTagValue: false, textNodeName: 'text', processEntities: true }).parse(xml); } catch { doc = {}; }
  const root = doc.PathOfBuilding2;
  if (!root?.Build) throw new Error(doc.PathOfBuilding ? 'That build is for the first Path of Exile.' : "That code doesn't contain a Path of Exile 2 build.");
  const b = root.Build, stats = {};
  for (const s of list(b.PlayerStat)) { const v = parseFloat(s.value); if (s.stat && Number.isFinite(v)) stats[s.stat] = v; }
  const pick = (all, id) => list(all).find((x) => x.id === id) || list(all)[0] || {};
  const skillSet = pick(root.Skills?.SkillSet, root.Skills?.activeSkillSet), mainGroup = +b.mainSocketGroup || 1;
  const skills = list(skillSet.Skill).map((g, i) => {
    const gems = list(g.Gem).filter((x) => x.enabled !== 'false' && x.nameSpec);
    const lead = gems.filter((x) => !/Support/.test(x.skillId || x.gemId || ''))[(+g.mainActiveSkill || 1) - 1] || gems[0];
    return { name: cap(lead?.nameSpec || g.label), supports: gems.filter((x) => x !== lead).map((x) => cap(x.nameSpec)).slice(0, 8), main: i + 1 === mainGroup, on: g.enabled !== 'false' && g.removed !== 'true' };
  }).filter((s) => s.name && s.on).slice(0, 30);
  const items = Object.fromEntries(list(root.Items?.Item).map((i) => [i.id, i.text])), set = pick(root.Items?.ItemSet, root.Items?.activeItemSet), gear = {};
  for (const s of list(set.Slot)) { const to = SLOTS[s.name], raw = to && items[s.itemId]; if (raw) { const it = readItem(raw, ...to); if (it) gear[to[0]] = it; } }
  const spec = list(root.Tree?.Spec)[(+root.Tree?.activeSpec || 1) - 1] || {};
  const none = (x) => (!x || x === 'None' ? '' : cap(x, 40));
  return { level: Math.max(1, Math.min(100, +b.level || 1)), className: none(b.className), ascendancy: none(b.ascendClassName), stats, skills,
    passives: String(spec.nodes || '').split(',').filter(Boolean).length, gear, importedAt: Date.now() };
}

// Uncapped totals, which is what the resistance scoring needs.
const resistsOf = (s) => Object.fromEntries(['Fire', 'Cold', 'Lightning', 'Chaos'].map((r) => [r.toLowerCase(), s[`${r}Resist`] == null ? null : Math.round(s[`${r}Resist`] + (s[`${r}ResistOverCap`] || 0))]));
const defenceOf = (s) => ((s.EnergyShield || 0) > (s.Life || 0) ? 'es' : (s.Evasion || 0) > (s.Armour || 0) ? 'evasion' : 'armour');
module.exports = { parseBuild, resistsOf, defenceOf };
