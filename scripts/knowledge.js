// Rebuilds src/data/knowledge.json.gz, the reference book the advisor looks things up in: node scripts/knowledge.js
// Sources: repoe-fork/poe2 (exported from the game files) and Path of Building 2. Set KB_CACHE to a folder to keep the downloads.
const { OLD } = require('../src/lib/knowledge');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const RE = 'https://raw.githubusercontent.com/repoe-fork/poe2/master/data/', POB = 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/', TREE = '1_0';
const cache = process.env.KB_CACHE;
const get = async (u) => { const f = cache && path.join(cache, u.replace(/^https:\/\/[^/]+\//, '').replace(/\W+/g, '_')); if (f && fs.existsSync(f)) return fs.readFileSync(f, 'utf8'); const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); const t = await r.text(); if (f) fs.writeFileSync(f, t); return t; };
const json = async (f) => JSON.parse(await get(RE + f + '.json'));
const plain = (s) => String(s || '').replace(/<<[^>]*>>/g, '').replace(/<[^<>{}]*>(?=\{)/g, '').replace(/[{}]/g, '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]|]*)\]/g, '$1').replace(/\b(\w+)\|\1s?\]/g, '$1').replace(/[\[\]|]/g, '').replace(/\s*[\r\n]+\s*/g, ' ').replace(/([.:!?])(\s*\.)+/g, '$1').replace(/\(\w+\) \.(?=\s)/g, '').replace(/\s+/g, ' ').trim();
const bad = /DNT|UNUSED|^\[|\bNOT USED\b/;
const { REWARDS } = require('../src/lib/worth');

(async () => {
  const UNIQ = ['amulet', 'belt', 'body', 'boots', 'bow', 'crossbow', 'dagger', 'flask', 'focus', 'gloves', 'helmet', 'jewel', 'mace', 'quiver', 'ring', 'sceptre', 'spear', 'staff', 'sword', 'talisman', 'wand'];
  const [words, bases, gems, skills, augments, tree, modLua, essLua, ...uniq] = await Promise.all([json('keywords'), json('base_items'), json('skill_gems'), json('skills'), json('augments'), get(`${POB}TreeData/${TREE}/tree.json`).then(JSON.parse), get(POB + 'Data/ModItem.lua'), get(POB + 'Data/Essence.lua'), ...UNIQ.map((f) => get(`${POB}Data/Uniques/${f}.lua`))]);
  const game = require('../src/data/game.json'), docs = [], seen = new Set();
  const add = (kind, name, text) => { name = plain(name); text = plain(text); const k = kind + name; if (!name || !text || /Coming Soon|Playtest|^Soul Crystal/.test(name) || bad.test(name) || bad.test(text) || seen.has(k)) return; seen.add(k); docs.push([kind, name, text]); };

  for (const w of Object.values(words)) add('Term', w.term, w.definition);

  // ---- gems ----
  const gemName = Object.fromEntries(Object.entries(gems).map(([id, g]) => [id, g.base_item?.display_name]));
  const lines = (sk, lvl) => (sk.stat_sets || []).flatMap((s, i) => [...Object.values(s.static?.stat_text || {}), ...Object.values(s.per_level?.[lvl]?.stat_text || {})].map((t) => (i && s.label ? `(${[].concat(s.label)[0]}) ` : '') + t));
  for (const g of Object.values(gems)) {
    const name = g.base_item?.display_name, sk = skills[g.grants_skills?.[0]]; if (!name || !sk) continue;
    if (g.gem_type === 'support') { add('Support gem', name, `${g.is_lineage ? 'Lineage support. ' : ''}${g.support_text || ''} ${[...new Set(lines(sk, 1))].join('. ')}. ${sk.static?.cost_multiplier > 100 ? `Cost multiplier ${sk.static.cost_multiplier}%.` : ''} ${g.crafting_level ? `Needs a level ${g.crafting_level} uncut support gem.` : ''}`); continue; }
    const a = sk.active_skill || {}, set = sk.stat_sets?.[0], dmg = [1, 10, 20].map((l) => set?.per_level?.[l]?.damage_multiplier).filter(Boolean), cost = [1, 10, 20].map((l) => sk.per_level?.[l]?.costs?.Mana).filter(Boolean), spirit = sk.static?.reservations?.spirit ?? sk.per_level?.['1']?.reservations?.spirit;
    const out = [a.description, a.weapon_restrictions?.length ? `Needs: ${a.weapon_restrictions.join(', ')}.` : '', `Tags: ${g.tags.filter((t) => !/^grants_|^(strength|dexterity|intelligence)$/.test(t)).join(', ')}.`,
      dmg.length > 1 ? `Damage ${dmg.join('% / ')}% of base at gem level 1 / 10 / 20.` : '', cost.length > 1 ? `Mana cost ${cost.join(' / ')}.` : '', spirit ? `Reserves ${spirit} spirit.` : '', `At level 20: ${[...new Set(lines(sk, 20))].slice(0, 12).join('. ')}.`,
      g.recommended_supports?.length ? `Supports the game recommends: ${[...new Set(g.recommended_supports.map((r) => gemName[r]).filter(Boolean))].join(', ')}.` : ''];
    add(g.gem_type === 'spirit' ? 'Spirit gem' : 'Skill gem', name, out.join(' '));
  }

  // ---- uniques: keep only the lines of the current version ----
  for (const [, raw] of uniq.join('').matchAll(/\[\[\n([\s\S]*?)\]\]/g)) {
    const L = raw.split('\n').filter(Boolean), [name] = L, on = {};
    for (const key of ['Version', 'Variant']) { const all = L.filter((l) => l.startsWith(key + ': ')); const cur = all.findIndex((l) => /: Current/.test(l)); on[key.toLowerCase()] = { n: all.map((l) => l.split(': ')[1]), cur: cur + 1, old: all.some((l) => /: Pre /.test(l)) }; }
    const mods = [], src = []; let base;
    for (const l of L.slice(1)) {
      if (/^Source: /.test(l)) { src.push(l.slice(8).replace(/(\w+)\{([^}]+)\}/g, '$2')); continue; }
      if (/^[A-Z][A-Za-z ]+: /.test(l) && !/^\{/.test(l)) continue;
      let keep = true, tag = '';
      for (const [, k, v] of l.matchAll(/\{(version|variant):([\d,]+)\}/g)) { const o = on[k], ids = v.split(',').map(Number); if (o.cur) keep &&= ids.includes(o.cur); else if (o.old) keep &&= ids.includes(o.n.length); else tag = `(${ids.map((i) => o.n[i - 1]).filter(Boolean).slice(0, 3).join(' or ')}) `; }
      const bare = l.replace(/\{[^}]*\}/g, ''); if (game.gear[bare] || l === L[1]) { if (keep) base = bare; continue; } // some uniques changed base type over time
      if (keep) mods.push(tag + bare);
    }
    const boss = Object.entries(game.bossUniques).find(([, u]) => u.includes(name));
    add('Unique item', name, `Unique ${base}${game.gear[base] ? ` (${game.gear[base][0]}, base level ${game.gear[base][1]})` : ''}. ${mods.join('. ')}. ${src.length ? src.join('. ') + '.' : boss ? `Drops from ${boss[0]}.` : ''}`);
  }

  // ---- currency, omens, runes, essences ----
  for (const b of Object.values(bases)) {
    if (b.release_state !== 'released' || !b.properties?.description || !/Currency|Omen|Uncut|MapFragment|Pinnacle|TowerAug|Socket/.test(b.item_class + b.inherits_from) || /Microtransaction|Hideout|Quest/.test(b.item_class + b.inherits_from)) continue;
    const how = plain(b.properties.directions || '').replace(/^(Right|Left) click.*?\.\s*/i, '').replace(/Shift click to unstack\.?/i, '');
    if (OLD.test(b.name)) continue;
    add(/Omen/.test(b.item_class) ? 'Omen' : 'Currency', b.name, `${b.properties.description}. ${how} ${b.drop_level > 1 ? `Drops from area level ${b.drop_level}.` : ''}`);
  }
  for (const [id, a] of Object.entries(augments)) add('Rune or soul core', bases[id]?.name, `${Object.entries(a.categories).map(([k, c]) => `In ${k}: ${(c.stat_text || []).join('. ')}`).join('. ')}. ${a.required_level ? `Needs level ${a.required_level}.` : ''} ${a.limit ? `Limit ${a.limit}.` : ''}`);
  const mods = {};
  for (const [, id, body] of modLua.matchAll(/\n\t\["([^"]+)"\] = \{(.*)\},/g)) {
    const type = (body.match(/type = "(\w+)"/) || [])[1], head = body.slice(0, body.indexOf('statOrder')), text = [...head.replace(/(type|affix) = "[^"]*",/g, '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    const list = (k) => ((body.match(new RegExp(`${k} = \\{([^}]*)\\}`)) || [])[1] || '').split(',').map((x) => x.trim().replace(/"/g, '')).filter(Boolean);
    mods[id] = { type, text: text.join(' and '), level: +(body.match(/ level = (\d+)/) || [])[1], group: (body.match(/group = "([^"]*)"/) || [])[1], keys: list('weightKey'), vals: list('weightVal').map(Number) };
  }
  for (const [, , name, body] of essLua.matchAll(/\["([^"]+)"\] = \{ name = "([^"]+)".*?mods = \{(.*?)\}, \}/g)) {
    const by = {}; for (const [, slot, id] of body.matchAll(/\["([^"]+)"\] = "([^"]+)"/g)) if (mods[id]?.text) (by[mods[id].text] ||= []).push(slot);
    add('Essence', name, Object.entries(by).map(([t, s]) => `${t} on ${s.join(', ')}`).join('. '));
  }

  // ---- what can roll on what ----
  const ARM = ['str_armour', 'dex_armour', 'int_armour', 'str_dex_armour', 'str_int_armour', 'dex_int_armour', 'str_dex_int_armour'];
  const KIND = { Boots: ['boots', ...ARM], Gloves: ['gloves', ...ARM], Helmets: ['helmet', ...ARM], 'Body armours': ['body_armour', ...ARM], Shields: ['shield', ...ARM], Foci: ['focus', 'int_armour'], Rings: ['ring'], Amulets: ['amulet'], Belts: ['belt'], Quivers: ['quiver'],
    Bows: ['bow', 'ranged', 'two_hand_weapon', 'weapon'], Crossbows: ['crossbow', 'ranged', 'two_hand_weapon', 'weapon'], Spears: ['spear', 'one_hand_weapon', 'weapon'], Quarterstaves: ['warstaff', 'two_hand_weapon', 'weapon'], Wands: ['wand', 'one_hand_weapon', 'weapon'], Staves: ['staff', 'two_hand_weapon', 'weapon'], Sceptres: ['sceptre', 'one_hand_weapon', 'weapon'], 'One hand maces': ['mace', 'one_hand_weapon', 'weapon'], 'Two hand maces': ['mace', 'two_hand_weapon', 'weapon'], Talismans: ['talisman', 'two_hand_weapon', 'weapon'] };
  const special = (tags) => (m) => { for (let i = 0; i < m.keys.length; i++) if (tags.includes(m.keys[i])) { if (m.vals[i] > 0) return true; if (!ARM.includes(m.keys[i])) return false; } return m.keys.at(-1) === 'default' && m.vals.at(-1) > 0; };
  const fam = {}, top = (l) => l.reduce((a, b) => (b.level > a.level ? b : a));
  for (const [kind, tags] of Object.entries(KIND)) {
    const groups = {}; for (const m of Object.values(mods)) if (/Prefix|Suffix/.test(m.type) && m.text && m.level <= 86 && special(tags)(m)) (groups[m.type + m.text.replace(/[\d.()-]+/g, '#')] ||= []).push(m);
    for (const [g, l] of Object.entries(groups)) { const f = fam[g] ||= { on: {} }; f.on[kind] = l.sort((a, b) => a.level - b.level); }
    const best = (t) => Object.entries(groups).filter(([g]) => g.startsWith(t)).map(([, l]) => { const b = top(l); return `${b.text} (item level ${b.level})`; }).join('; ');
    add('Modifiers', `${kind} modifiers`, `Best tier of each modifier that can roll. Prefixes: ${best('Prefix')}. Suffixes: ${best('Suffix')}.`);
  }
  for (const [g, f] of Object.entries(fam)) {
    const by = {}; for (const [k, l] of Object.entries(f.on)) (by[l.map((m) => `${m.text} at item level ${m.level}`).join('; ')] ||= []).push(k);
    add('Modifier', g.replace(/^(Prefix|Suffix)/, '').replace(/[+#%]+/g, ' ').replace(/\s+/g, ' ').trim(), `${g.startsWith('P') ? 'Prefix' : 'Suffix'}. ${Object.entries(by).map(([t, k]) => `On ${k.join(', ').toLowerCase()}, by tier: ${t}`).join('. ')}.`);
  }

  // ---- passives ----
  const asc = {};
  for (const n of Object.values(tree.nodes)) {
    if (!n.stats?.length || !n.name) continue; const t = n.stats.map(plain).join('. ');
    if (n.ascendancyName) { if (n.isNotable) (asc[n.ascendancyName] ||= []).push(`${n.name}: ${t}`); if (n.isNotable) add('Ascendancy passive', n.name, `${n.ascendancyName} ascendancy. ${t}.`); }
    else if (n.isKeystone) add('Keystone passive', n.name, `${t}.`); else if (n.isNotable) add('Notable passive', n.name, `${t}.`);
  }
  const of = {}; for (const c of tree.classes) for (const a of c.ascendancies || []) of[a.name] = c.name;
  for (const [a, l] of Object.entries(asc)) add('Ascendancy', a, `${of[a] ? `${of[a]} ascendancy. ` : ''}${l.join('. ')}.`);

  // ---- places ----
  for (const [id, [act, level, name, bosses]] of Object.entries(game.zones)) if (act) { const r = REWARDS[id]; add('Zone', name, `Act ${act}, area level ${level}. ${bosses.length ? `Boss: ${bosses.join(', ')}.` : 'No boss.'} ${r ? `${r[0]} drops ${r[1]}.` : ''}`); }
  for (const [boss, u] of Object.entries(game.bossUniques)) add('Boss', boss, `Unique items only this boss drops: ${u.join(', ')}.`);
  const cls = {}; for (const [n, [c, lvl, ar, ev, es, dps]] of Object.entries(game.gear)) (cls[c] ||= []).push([lvl, `${n} (level ${lvl}${[ar && `${ar} armour`, ev && `${ev} evasion`, es && `${es} energy shield`, dps && `${dps} damage per second`].filter(Boolean).map((x) => ', ' + x).join('')})`]);
  for (const [n, [c, lvl, ar, ev, es, dps]] of Object.entries(game.gear)) add('Item base', n, `${c}, usable from level ${lvl}. ${[ar && `${ar} armour`, ev && `${ev} evasion`, es && `${es} energy shield`, dps && `about ${dps} base physical damage per second`].filter(Boolean).join(', ')}`);

  const out = path.join(__dirname, '../src/data/knowledge.json.gz'); fs.writeFileSync(out, zlib.gzipSync(JSON.stringify(docs), { level: 9 }));
  const n = {}; for (const d of docs) n[d[0]] = (n[d[0]] || 0) + 1; console.log(n, docs.length, 'entries', fs.statSync(out).size >> 10, 'KB');
})().catch((e) => { console.error(e.stack); process.exit(1); });
