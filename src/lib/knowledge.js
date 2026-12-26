'use strict';
// Finds the entries of the reference book that bear on a question. Plain word matching, so it is instant and needs no second model.
// Names are matched loosely too, because questions often arrive through speech recognition ("lighting arrow").
const fs = require('fs'), path = require('path'), zlib = require('zlib');
let B;
const SAME = { res: 'resistance', resist: 'resistance', resists: 'resistance', resistances: 'resistance', dps: 'damage', dmg: 'damage', ms: 'movement speed', movespeed: 'movement speed', es: 'energy shield', ev: 'evasion', eva: 'evasion', hp: 'life', health: 'life', crit: 'critical', ci: 'chaos inoculation', gem: 'gem', armor: 'armour', helm: 'helmet', chest: 'body armour',
  exalt: 'exalted orb', exalts: 'exalted orb', exalted: 'exalted orb', ex: 'exalted orb', divine: 'divine orb', divines: 'divine orb', div: 'divine orb', regal: 'regal orb', alch: 'orb of alchemy', alchemy: 'orb of alchemy', annul: 'orb of annulment', annulment: 'orb of annulment', transmute: 'orb of transmutation', aug: 'orb of augmentation', vaal: 'vaal orb', gcp: "gemcutter's prism", la: 'lightning arrow' };
const STOP = new Set('a an the is are was be do does did i me my mine you your it its this that these those of to in on at for from with and or but if then than so what whats which who where when why how can could should would will shall have has had get got go give me need want use using used good better best more most much many any some one now right here there about just not no yes really tell explain please make up down out as by im ive should i first second next last work works working thing things stuff add adding upgrade upgrades improve fix take taking doing way ways keep keeps start help time run play playing player game poe poe2 path exile question answer mean means kind sort lot please thanks hey ok okay hi level levels compare compared item items gear'.split(' '));
const stem = (w) => (w.length > 3 ? w.replace(/(?<!s)s$/, '').replace(/ies$/, 'y') : w);
const words = (s) => String(s).toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9%+]+/).filter(Boolean);
// How far a name entry is preferred when it is matched by name, by kind of entry.
const KIND = { 'Skill gem': 1.25, 'Spirit gem': 1.25, 'Unique item': 1.2, 'Support gem': 1.15, Currency: 1.15, Omen: 1.15, Essence: 1.15, 'Keystone passive': 1.2, Ascendancy: 1.25, Term: 1.1, Modifiers: 1.3, Zone: 1.1, Boss: 1.2 };
const SLOTS = { boot: 'Boots', glove: 'Gloves', helmet: 'Helmets', 'body armour': 'Body armours', shield: 'Shields', focu: 'Foci', focus: 'Foci', ring: 'Rings', amulet: 'Amulets', belt: 'Belts', quiver: 'Quivers', bow: 'Bows', crossbow: 'Crossbows', spear: 'Spears', quarterstaff: 'Quarterstaves', wand: 'Wands', staff: 'Staves', sceptre: 'Sceptres', talisman: 'Talismans' };

function book() {
  if (B) return B;
  const docs = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '../data/knowledge.json.gz')))).map(([kind, name, text], i) => ({ i, kind, name, text }));
  const names = new Map(), index = new Map(); let total = 0;
  for (const d of docs) {
    d.key = words(d.name).map(stem).join(' '); (names.get(d.key) || names.set(d.key, []).get(d.key)).push(d);
    const plain = d.key.replace(/ (i|ii|iii|iv|v)$/, ''); if (plain !== d.key) (names.get(plain) || names.set(plain, []).get(plain)).push(d); // "Chain" finds Chain I
    const tf = new Map(); for (const w of [...words(d.name), ...words(d.name), ...words(d.kind), ...words(d.text)].map(stem)) if (!STOP.has(w)) tf.set(w, (tf.get(w) || 0) + 1);
    d.len = [...tf.values()].reduce((a, b) => a + b, 0); total += d.len;
    for (const [w, n] of tf) (index.get(w) || index.set(w, []).get(w)).push([d.i, n]);
  }
  const loose = [...names.keys()].filter((k) => k.length >= 6);
  return (B = { docs, names, index, avg: total / docs.length, loose, byLen: loose.reduce((m, k) => { (m[k.length] ||= []).push(k); return m; }, {}) });
}

function distance(a, b, max) { // edits needed, or max + 1 when it takes more
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, cur[j]); }
    if (low > max) return max + 1; prev = cur;
  }
  return prev[b.length];
}

const expand = (q) => words(q).flatMap((w) => (SAME[w] || w).split(' ')).map((w) => stem(w.replace(/'/g, '')));

function search(question, { limit = 6 } = {}) {
  const { docs, names, index, avg, byLen } = book(), toks = expand(question), score = new Map();
  const bump = (d, n) => score.set(d.i, (score.get(d.i) || 0) + n);
  // whole names in the question, longest first, each word used once
  const taken = new Array(toks.length).fill(false);
  for (let n = Math.min(6, toks.length); n > 0; n--) for (let i = 0; i + n <= toks.length; i++) {
    if (taken.slice(i, i + n).some(Boolean)) continue;
    const part = toks.slice(i, i + n), k = part.join(' '); if (part.every((w) => STOP.has(w))) continue;
    let hit = names.get(k), close = 1;
    if (!hit && k.length >= 7 && !part.some((w) => STOP.has(w) && n < 3) && !(n === 1 && index.has(k))) {
      const max = k.length >= 12 ? 2 : 1; let best = max + 1, found;
      for (let L = k.length - max; L <= k.length + max; L++) for (const c of byLen[L] || []) if (c[0] === k[0] || c.at(-1) === k.at(-1)) { const e = distance(k, c, best - 1); if (e < best) { best = e; found = c; } }
      if (found) { hit = names.get(found); close = 0.8; }
    }
    if (!hit) continue;
    for (let j = i; j < i + n; j++) taken[j] = true;
    hit.forEach((d, j) => bump(d, close * (n > 1 ? 30 + 6 * n : 13) * (KIND[d.kind] || 1) - j * 0.5));
  }
  // word statistics (BM25) for everything else
  for (const w of new Set(toks)) {
    if (STOP.has(w)) continue; const list = index.get(w); if (!list) continue;
    const idf = Math.log(1 + (docs.length - list.length + 0.5) / (list.length + 0.5));
    for (const [i, n] of list) bump(docs[i], idf * (n * 2.2) / (n + 1.2 * (0.25 + 0.75 * docs[i].len / avg)));
  }
  // "what should I look for on boots" wants the list of modifiers for that slot
  if (/\b(roll|mods?|modifiers?|stats?|affix\w*|look for|craft\w*|tiers?|prefix\w*|suffix\w*)\b/i.test(question)) for (const [w, k] of Object.entries(SLOTS)) if (toks.join(' ').split(' ').includes(w) || (w.includes(' ') && toks.join(' ').includes(w))) for (const d of names.get(words(`${k} modifiers`).map(stem).join(' ')) || []) bump(d, 45);
  return [...score].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([i, s]) => ({ ...docs[i], score: s }));
}

const find = (name, kinds) => (book().names.get(words(name).map(stem).join(' ')) || []).find((d) => !kinds || kinds.includes(d.kind));
// Most words unknown to an English book means the question is in another language.
function foreign(question) {
  const { index } = book(), w = question.toLowerCase().match(/[\p{L}\p{M}'’]+/gu) || []; if (/[^\x00-\u024f’]/.test(question.replace(/[\p{P}\p{S}\s]/gu, ''))) return true;
  const odd = w.filter((x) => { const y = stem(x.replace(/['’]/g, '')); return !STOP.has(y) && !STOP.has(x) && !index.has(y) && !SAME[x]; }).length;
  return odd >= 2 && odd / w.length >= 0.4;
}
// Path of Exile 1 items. The PoE2 game files still carry many of them, marked as released, but they can't be found in PoE2.
const OLD = /\b(orbs? of (scouring|alteration|regret|unmaking|fusing|binding|horizons|conflict|dominance)|(tainted )?chromatic orb|blessed orb|sacred orb|cartographer's (chisel|seal)|portal scroll|(harbinger|engineer|awakener|crusader|redeemer|hunter|warlord)'s (exalted )?orb|ancient orb|unshaping orb|tempering orb|tailoring orb|bestiary orb|enkindling orb|instilling orb|(rope|iron|steel|thaumaturgical|necromancy) net|[\w-]+ fossil|(alchemical|chaotic) resonator|\w+ sextant|surveyor's compass|blessing of (xoph|tul|esh|uul-netol|chayula)|(time-light|fragmentation|deregulation|electroshock|haemocombustion|specularity) scroll|facetor's lens|(prime|secondary) regrading lens|ritual vessel|divine vessel|(lesser|greater|grand|exceptional) eldritch \w+|eldritch (chaos|exalted) orb|eldritch orb of annulment|[\w'-]+ (\w+ )?breachstone|timeless \w+ emblem|\w+ \w+ scarab|(farric|saqawine|fenumal|craicic) lure|rogue's marker|tainted [\w' ]+|\w+ scouting report|oil extractor|divination cards?|mirage archer support|(greater|lesser) multiple projectiles)s?\b/i;
module.exports = { OLD, foreign, search, find, book, words, stem };
