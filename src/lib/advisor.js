'use strict';
// Turns a question into something a small model answers well: the character, what the app worked out, and the right pages of the reference book.
const { search, find, words, book, foreign, OLD } = require('./knowledge'), { findings, rolls, bossHere, gems } = require('./findings');

const SYSTEM = `You are the advisor inside a Path of Exile 2 overlay. The player is in the game right now.
Rules:
- Start with the direct answer in one sentence. Add one or two short sentences only if they give a fact written below that the player needs. Then stop. No headings, tables or bullet lists.
- Take every name, number and effect from REFERENCE, CHARACTER or WORKED OUT. They come from the current game files, so they beat anything you remember. Never use Path of Exile 1 knowledge.
- If those sections don't hold the answer, say plainly that you don't have it. Never make up an item, skill, number or drop location.
- Copy numbers exactly. Never add numbers up, never mix one item's numbers with another's, and never explain a cause or benefit that isn't written below.
- WORKED OUT is already correct. Use its numbers as they are and don't recalculate. When asked what to improve or fix first, answer with number 1.
- REFERENCE is general game data. The player only has what CHARACTER lists, so never say they have something that is only in REFERENCE.
- Never say something is unavailable, locked or too high for the player unless it is written below.
- Name exact items, gems or modifiers the player can act on, and only ones that fit their weapon and build.
- The question may come from speech recognition, so read misheard words as the closest game term.
- Answer in the language of the question. Keep game names in English.`;
const SPOKEN = ' Your answer is read aloud mid-fight: two short spoken sentences, no symbols.';

function describe(item) {
  const p = item.props;
  const line = [p.dps && `${p.dps} DPS (${p.physDps} physical, ${p.eleDps} elemental)`, p.armour && `${p.armour} armour`, p.evasion && `${p.evasion} evasion`, p.es && `${p.es} energy shield`].filter(Boolean).join(', ');
  return `${item.name} [${item.rarity} ${item.itemClass}, ${item.base}${line ? ', ' + line : ''}]: ${item.mods.map((m) => m.text).join('; ') || 'no modifiers'}`;
}
const FOCUS = { attackPhys: 'physical attacks', attackEle: 'elemental attacks', spell: 'spells', minion: 'minions' };
const STATS = { CombinedDPS: 'damage per second', Life: 'life', EnergyShield: 'energy shield', Mana: 'mana', Spirit: 'spirit', TotalEHP: 'effective hit points', Armour: 'armour', Evasion: 'evasion', CritChance: 'critical chance %' };

function gameState({ profile, zone, gear, lastCompare, build, worth }, full = true, compared = full) {
  const out = [`Level ${profile.level > 1 ? profile.level : 'unknown'}, built around ${FOCUS[profile.damage] || profile.damage}, defended by ${profile.defence === 'es' ? 'energy shield' : profile.defence}.`];
  if (profile.build) out.push(`Player's notes: ${profile.build}`);
  if (zone) out.push(`Now in ${worth?.place || zone.id}, area level ${zone.level}, ${worth?.act ? `act ${worth.act}` : 'endgame'}.${worth?.bosses.length ? ` Boss here: ${worth.bosses.map((b) => b.name + (b.reward ? ` (first kill gives ${b.reward})` : '')).join('; ')}.` : ''}`);
  if (build) {
    out.push(`${[build.ascendancy, build.className].filter(Boolean).join(' ')} with ${build.passives} passives. Skills: ${build.skills.map((x) => `${x.main ? 'main skill ' : ''}${x.name}${x.supports.length ? ` [supports: ${x.supports.join(', ')}]` : ''}`).join('; ')}.`);
    out.push(`Path of Building: ${Object.entries(STATS).filter(([k]) => build.stats[k]).map(([k, n]) => `${n} ${Math.round(build.stats[k])}`).join(', ')}.`);
  }
  const res = Object.entries(profile.resists || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k} ${v}%`);
  if (res.length) out.push(`Resistances: ${res.join(', ')}.`);
  if (full) for (const [slot, item] of Object.entries(gear)) if (item) out.push(`Worn ${slot}: ${describe(item)}`);
  if (lastCompare && compared) out.push(`Compared item 1: ${describe(lastCompare.a)}`, `Compared item 2: ${describe(lastCompare.b)}`);
  return out.join('\n');
}

const ABOUT_ME = /\b(my|mine|i|me|i'm|should|upgrade\w*|improv\w*|fix\w*|weak\w*|better|next|builds?|dying|die|died|surviv\w*|stronger|need|compar\w*|worn)\b/i, COMPARED = /\b(compar\w*|which|better|versus|vs|two|both|first one|second one|sell|keep|wear)\b/i;
const ABOUT_GEAR = /\b(gear|items?|wear\w*|equip\w*|upgrade\w*|slots?|weapons?|bows?|helmets?|boots|gloves|rings?|amulets?|belts?|body|armou?r|chest|sell|keep|craft\w*|resist\w*|improv\w*|fix|dying|die|weak\w*|compar\w*|worn)\b/i;

// The pages to show the model, inside a size budget so an answer stays quick on an ordinary PC.
function pages(question, state, last = '', budget = 5200) {
  let hits = search(question, { limit: 8 });
  if (last && (!hits.length || hits[0].score < 25)) hits = [...hits.slice(0, 3), ...search(last, { limit: 3 })]; // "and why?" leans on the question before
  const top = hits[0]?.score || 0, out = top >= 25 ? hits.filter((h) => h.score >= top * 0.45) : hits.filter((h) => h.score >= Math.max(7, top * 0.6)).slice(0, 4), push = (d, at = out.length) => d && !out.some((o) => o.i === d.i) && out.splice(at, 0, d);
  const main = state.build?.skills.find((x) => x.main) || state.build?.skills[0];
  const skill = out.find((d) => /Skill gem|Spirit gem/.test(d.kind) && d.score > 25) || (main && /\b(skills?|supports?|gems?|links?|damage|dps|build|main)\b/i.test(question) && find(main.name, ['Skill gem', 'Spirit gem']));
  if (skill) push(skill, 0);
  if (skill && /\b(support|supports|gems?|link|links|damage|dps|better|improve)\b/i.test(question)) {
    const have = new Set(state.build?.skills.find((x) => x.name === skill.name)?.supports || []);
    const rec = ((skill.text.match(/Supports the game recommends: ([^.]+)/) || [])[1] || '').split(', ').filter((n) => n && !have.has(n));
    rec.slice(0, 7).forEach((n, i) => push(find(n, ['Support gem']), 1 + i));
  }
  if (/\b(ascend\w*|notable|passives?|tree)\b/i.test(question) && state.build?.ascendancy) push(find(state.build.ascendancy, ['Ascendancy']), 0);
  let left = budget; const lines = [];
  for (const d of out) { const room = d.kind === 'Modifiers' ? 2800 : lines.length ? 700 : 1500, t = d.text.length > room ? d.text.slice(0, room).replace(/[^.;]*$/, '') : d.text; if (t.length > left) continue; left -= t.length; lines.push(`[${d.kind}] ${d.name}: ${t}`); }
  return lines;
}

function compose(question, state, history = [], spoken = false) {
  const last = history.filter((m) => m.role === 'user').at(-1)?.content || '', ref = pages(question, state, last), hit = search(question, { limit: 1 })[0], named = hit?.score > 25;
  // "Where do I get X?" is about X, not about the player.
  const me = ABOUT_ME.test(question) && !(named && /^\W*(where|what does|what is|how does|how (do|can) (i|you) (get|find|farm))\b/i.test(question));
  const mine = state.build?.skills.find((x) => x.name === hit?.name) || (!named && state.build?.skills.find((x) => x.main)), link = /\b(supports?|links?)\b/i.test(question) && mine ? gems(mine, find(mine.name, ['Skill gem', 'Spirit gem'])) : '';
  const old = question.match(OLD)?.[0], boss = bossHere(question, state.worth), roll = rolls(question), top = [...roll, ...boss, ...(link ? [link] : [])], facts = top.length ? top : me || !named ? findings(state) : [], loot = /\b(pick\w*|loot\w*|drops?|farm\w*|grab|look for|zone|here|boss)\b/i.test(question) && state.worth;
  if ((boss.length || roll.length) && !named) ref.length = 0; // the fact below says it all, and look-alikes only confuse
  if (link) ref.forEach((r, i) => { ref[i] = r.replace(/ ?Supports the game recommends: [^.]+\./, ''); });
  return [ref.length && `REFERENCE (general game data, not what the player has)\n${ref.join('\n')}`,
    !roll.length && (me || !named || loot) ? `CHARACTER (what the player has)\n${gameState(state, ABOUT_GEAR.test(question), COMPARED.test(question))}` : `CHARACTER\nLevel ${state.profile.level} ${state.build?.ascendancy || state.build?.className || ''}. The question isn't about this character.`,
    loot && `WORTH PICKING UP HERE\n${state.worth.picks.filter((p) => !p.off).slice(0, 10).map((p) => `${p.name} (${p.why})`).join('; ')}`,
    facts.length && `${top.length ? "WORKED OUT (this is the correct answer to the question, so say it first)" : 'WORKED OUT (most urgent first, so number 1 is what to fix first)'}\n${facts.map((f, i) => `${i + 1}. ${f}`).join('\n')}`,
    old && `NOTE\n"${old}" is from Path of Exile 1. It doesn't exist in Path of Exile 2, so say that first and don't explain how to use it.`,
    `QUESTION\n${question}${spoken ? `\n(${SPOKEN.trim()})` : ''}`].filter(Boolean).join('\n\n');
}

// `brain.ask` runs the model. History holds plain questions and answers, never the reference pages.
// Small models sometimes add a sentence with a made-up figure or a gem nobody mentioned. Every number and every game name
// in an answer has to be in what the model was given, or the sentence is dropped.
const figures = (t) => (t.replace(/(\d)[,\u00a0](?=\d{3}\b)/g, '$1').match(/\d+(?:[.,]\d+)?(?:\s?%)?/g) || []).map((n) => n.replace(',', '.').replace(/\s/g, ''));
let names;
function vet(text, source) {
  names ||= new Set(book().docs.map((d) => d.name).filter((n) => /\s/.test(n)));
  const have = new Set(figures(source).flatMap((n) => [n, n.replace('%', '')])), low = source.toLowerCase();
  const known = (s) => figures(s).every((n) => have.has(n) || (!n.includes('%') && +n <= 5)) && !(s.match(/[A-Z][\w']+(?:\s(?:of|the|to|and)(?=\s[A-Z])|\s(?:[A-Z][\w']+|[IVX]+\b))+/g) || []).some((run) => {
    const w = run.split(/\s/); for (let a = 0; a < w.length; a++) for (let b = w.length; b > a + 1; b--) { const n = w.slice(a, b).join(' '); if (names.has(n)) return !low.includes(n.toLowerCase()); } return false; });
  return text.split(/(?<=[.!?])\s+(?=\S)/).filter(known).join(' ').trim();
}
const TRANSLATE = 'Translate the Path of Exile 2 question into English. Reply with the name of its language, a colon, and the English question. Example: "Was macht Schock?" becomes "German: What does shock do?"';
async function ask({ brain, question: asked, state, history = [], onText = () => {}, spoken = false }) {
  // The reference book is in English, so a question in another language is translated first and answered in its own.
  const said = foreign(asked) && (await brain.ask({ system: TRANSLATE + (state.language ? ` The player's own language is probably ${state.language}.` : ''), history: [], prompt: asked, maxTokens: 70 })), [, language, english] = (said || '').match(/^\W*(\p{L}+)\W*:\s*(.+?)["”]?$/su) || [];
  const question = english || asked;
  const prompt = compose(question, state, history, spoken) + (language ? `\n\nThe player asked it in ${language}: ${asked}\nWrite your answer in ${language}. Keep game names in English.` : ''), past = history.slice(-6), source = [prompt, ...past.map((m) => m.content)].join('\n');
  // Shown a sentence at a time, once each one is checked.
  const raw = await brain.ask({ system: SYSTEM, history: past, prompt, maxTokens: spoken ? 160 : 380 }, (t) => { const done = t.match(/^[\s\S]*[.!?](?=\s)/)?.[0]; if (done) onText(vet(done, source)); });
  if (!raw) throw new Error('The advisor had no answer. Ask again.');
  return vet(raw, source) || "I can't answer that from the game data I have.";
}
module.exports = { ask, vet, compose, pages, gameState, SYSTEM, words };
