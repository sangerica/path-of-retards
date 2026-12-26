'use strict';
// Works out what is wrong with a character, worst first. The model is told these as facts, so it never has to do the maths.
const { find } = require('./knowledge');
const NAMES = { PhysicalMaximumHitTaken: 'physical', FireMaximumHitTaken: 'fire', ColdMaximumHitTaken: 'cold', LightningMaximumHitTaken: 'lightning', ChaosMaximumHitTaken: 'chaos' };
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

// Which supports to add: as many as there are free sockets, in the order the game itself recommends them.
function gems(skill, doc) {
  const family = (x) => x.replace(/ (I|II|III|IV|V)$/, ''), have = new Set(skill.supports.map(family)), free = 5 - skill.supports.length; if (free < 1) return '';
  const rec = ((doc?.text.match(/Supports the game recommends: ([^.]+)/) || [])[1] || '').split(', ').filter((x) => x && !have.has(family(x))).filter((x, i, all) => all.findIndex((y) => family(y) === family(x)) === i);
  return `${skill.name} has ${skill.supports.length} of up to 5 supports${skill.supports.length ? ` (${skill.supports.join(', ')})` : ''}.${rec.length ? ` Add these first, from the game's own recommendations: ${rec.slice(0, free).join(', ')}.${rec.length > free ? ` Alternatives: ${rec.slice(free, free + 3).join(', ')}.` : ''}` : ''}`;
}
function findings({ profile, build, worth, lastCompare }) {
  const out = [], add = (rank, text) => out.push([rank, text]), r = profile.resists || {}, end = worth ? worth.act === 0 : profile.level >= 65;
  const low = ['fire', 'cold', 'lightning'].filter((k) => r[k] !== '' && r[k] != null && r[k] < 75).sort((a, b) => r[a] - r[b]);
  if (low.length) { const gap = 75 - r[low[0]]; add(end ? 100 : gap > 40 ? 90 : 60, `${list(low.map((k) => `${k} resistance is ${r[k]}%, ${75 - r[k]}% short of the 75% cap`))}. Rings, boots, gloves, helmet, body armour, belt and shield can carry it.`); }
  const full = ['fire', 'cold', 'lightning'].filter((k) => r[k] >= 75); if (full.length && low.length) add(20, `${list(full)} resistance ${full.length > 1 ? 'are' : 'is'} already capped, so more of ${full.length > 1 ? 'them' : 'it'} does nothing.`);
  if (end && r.chaos != null && r.chaos !== '' && r.chaos < 30) add(r.chaos < 0 ? 70 : 45, `chaos resistance is ${r.chaos}%, which is low for maps.`);
  const behind = {}; for (const p of (worth?.picks || []).filter((p) => p.slot && /behind/.test(p.why))) (behind[p.slot] ||= { n: +(p.why.match(/(\d+) levels/) || [])[1] || 0, why: p.why, bases: [] }).bases.push(p.name);
  const old = Object.entries(behind).sort((x, y) => y[1].n - x[1].n);
  if (old.length) add(35 + Math.min(45, old[0][1].n), `outdated gear: ${old.slice(0, 5).map(([slot, b]) => `${slot === 'body' ? 'body armour' : slot} is ${b.n} levels behind (look for a rare ${b.bases.join(' or ')})`).join('; ')}.`);
  // One item that fixes the most at once: the most outdated slot, carrying the resistance that is short.
  const worst = old.find(([slot]) => slot !== 'weapon'), need = low.length ? low : end && r.chaos < 30 ? ['chaos'] : [];
  if (worst) add(110, `best next upgrade: replace your ${worst[0] === 'body' ? 'body armour' : worst[0]}, ${worst[1].n} levels behind the area, with a rare ${worst[1].bases[0]} that has ${list([...need.slice(0, 2).map((k) => `${k} resistance`), 'life'])}${worst[0] === 'boots' ? ', and movement speed' : ''}.`);
  if (build) {
    const s = build.stats, hits = Object.entries(NAMES).filter(([k]) => s[k] > 0).sort((a, b) => s[a[0]] - s[b[0]]);
    if (hits.length > 2) add(50, `weakest against ${hits[0][1]}: the biggest ${hits[0][1]} hit you survive is ${Math.round(s[hits[0][0]])}, against ${Math.round(s[hits.at(-1)[0]])} for ${hits.at(-1)[1]}.`);
    if (s.SpiritUnreserved >= 30) add(65, `${Math.round(s.SpiritUnreserved)} spirit is unused. A persistent buff or minion could use it.`);
    for (const a of ['Str', 'Dex', 'Int']) if (s[`Req${a}`] > s[a]) add(95, `${{ Str: 'strength', Dex: 'dexterity', Int: 'intelligence' }[a]} is ${Math.round(s[a])} but your gear and gems need ${Math.round(s[`Req${a}`])}.`);
    const main = build.skills.find((x) => x.main) || build.skills[0], doc = main && find(main.name, ['Skill gem', 'Spirit gem']);
    if (main) {
      const g = gems(main, doc); if (g) add(55, g);
    }
  }
  const c = lastCompare?.result; if (c?.reasons) add(10, c.winner ? `last comparison: ${lastCompare[c.winner].name} beats ${lastCompare[c.winner === 'a' ? 'b' : 'a'].name} by ${c.margin}% for this build, with ${c.reasons.join(', ')}.` : 'last comparison: the two items are about equal for this build.');
  return out.sort((a, b) => b[0] - a[0]).map(([, t]) => t[0].toUpperCase() + t.slice(1));
}
// "What's the most X I can get on Y?" has one right answer in the tables, so it's looked up here.
const SLOTS = [[/\bboots?\b|\bshoes\b/i, 'Boots'], [/\bgloves?\b/i, 'Gloves'], [/\bhelm(et)?s?\b/i, 'Helmets'], [/\b(body|chest)\b/i, 'Body armours'], [/\bshields?\b/i, 'Shields'], [/\bfoc(us|i)\b/i, 'Foci'], [/\brings?\b/i, 'Rings'], [/\bamulets?\b/i, 'Amulets'], [/\bbelts?\b/i, 'Belts'], [/\bquivers?\b/i, 'Quivers'], [/\bcrossbows?\b/i, 'Crossbows'], [/\bbows?\b/i, 'Bows'], [/\bspears?\b/i, 'Spears'], [/\bquarterstaff\b|\bquarterstaves\b/i, 'Quarterstaves'], [/\bwands?\b/i, 'Wands'], [/\bstaff\b|\bstaves\b/i, 'Staves'], [/\bsceptres?\b/i, 'Sceptres'], [/\btalismans?\b/i, 'Talismans']];
function rolls(question) {
  const slot = SLOTS.find(([r]) => r.test(question))?.[1], page = slot && find(`${slot} modifiers`); if (!page) return [];
  const q = question.toLowerCase();
  return page.text.split(/; |(?:Prefixes|Suffixes): /).filter((m) => /\(item level \d+\)/.test(m)).filter((m) => { const w = m.replace(/\(item level.*/, '').toLowerCase().match(/[a-z]{3,}/g)?.filter((x) => !['maximum', 'increased', 'and', 'the', 'total', 'rating'].includes(x)) || []; return w.length && w.every((x) => q.includes(x)); })
    .slice(0, 2).map((m) => `The highest roll on ${slot.toLowerCase()} is ${m.replace(/\.\s*$/, '').replace(/\(item level (\d+)\)/, '(the item must be item level $1 or higher)')}.`);
}
// The boss of the zone the player stands in, for "who's the boss here?"
const bossHere = (question, worth) => (/\bboss\w*\b/i.test(question) && /\b(here|this|next|the boss)\b/i.test(question) ? (worth?.bosses || []).map((b) => `The boss in ${worth.place || 'this zone'} is ${b.name}.${b.reward ? ` The first kill gives ${b.reward}.` : ''} ${b.uniques?.length ? `Unique items it can drop: ${b.uniques.map((u) => u.name || u).join(', ')}.` : 'It has no unique items of its own in the game data, so its other drops are the usual ones for the area.'}`) : []);
module.exports = { gems, bossHere, rolls, findings };
