// Asks the real local model questions whose answers are known from the game files, and marks them.
// Run: node test/exam.js <model.gguf> [output.json]
const { fork } = require('child_process'), path = require('path'), fs = require('fs');
const { parseBuild } = require('../src/lib/build'), { parseItem } = require('../src/lib/item'), { compareItems } = require('../src/lib/score'), worth = require('../src/lib/worth'), advisor = require('../src/lib/advisor'), D = require('./demo');
const { gear, ...build } = parseBuild(require('./pobcode')(D.build)); gear.weapon = parseItem(D.duel[0]);
const make = (level, zone, resists, g = gear, b = build, over = {}) => { const profile = { damage: 'attackEle', defence: 'evasion', level, resists, ...over }, [x, y] = D.duel.map(parseItem); return { profile, gear: g, build: b, zone, worth: worth.now({ profile, gear: g, zone }), lastCompare: { a: x, b: y, result: compareItems(x, y, profile) } }; };
const END = make(67, null, { fire: 61, cold: 75, lightning: 68, chaos: 12 }), ACT3 = make(39, { id: 'G3_7', level: 40, safe: false }, { fire: 20, cold: 75, lightning: 40, chaos: 0 }), NEW = { profile: { damage: 'spell', defence: 'es', level: 12, resists: {} }, gear: {}, build: null, zone: null, worth: worth.now({ profile: { damage: 'spell', defence: 'es', level: 12, resists: {} }, gear: {}, zone: null }), lastCompare: null };
// [question, who asks, everything the answer must match, anything it must not say]
const Q = [
  ['What should I upgrade first?', END, [/fire/i, /gloves|bracers/i]], ['Which of the two bows I compared is better and why?', END, [/Dragon Wing/, /elemental|DPS|46/i], /Storm Thirst is better/i],
  ['What supports should I add to lighting arrow?', END, [/Chain|Attunement|Innervate|Volt|Electrocute|Conduction|Salvo/], /Greater Multiple|Added Lightning|Mirage Archer/i], ['How does deflect work?', END, [/40\s?%/, /accuracy|evasion|rating/i]],
  ['What is the max movement speed I can get on boots?', END, [/35\s?%/], /[5-9]\d\s?%/], ['What item level do I need for that top movement speed?', END, [/82/], null, 'What is the max movement speed I can get on boots?|35% increased Movement Speed.'],
  ['What am I weakest against?', END, [/chaos/i]], ['Do I need more cold resistance?', END, [/\bno\b|already|capped|don't/i]], ['What does the omen of whitling do?', END, [/lowest/i, /chaos orb/i]],
  ['Where do I get Skin of the Loyal?', END, [/Xesht/]], ['What does Chaos Inoculation do?', END, [/life/i, /\b1\b|one/i, /immun/i]], ['How much life can roll on a helmet?', END, [/1[4-9]\d|2\d\d/]],
  ['How much does shock increase damage?', END, [/20\s?%/], /[3-9]\d\s?%/], ['How long does freeze last on me?', END, [/\b2\b|two/i]], ['What does Wanderlust do?', END, [/20\s?%/, /slow/i]],
  ['Is my gloves slot bad?', END, [/yes|behind|replace|upgrade|weak/i, /Bracers|Gloves/i]], ['Who is the boss here and what does it drop?', ACT3, [/Ignagduk/, /30/, /spirit/i]],
  ['What should I pick up in this zone?', ACT3, [/Exalted|Uncut|Jeweller|Ruby|Bracers|Boots/]], ['Which resistance is my worst problem?', ACT3, [/chaos|fire/i]], ['What does an exalt do?', NEW, [/rare/i, /modifier/i]],
  ['What does a regal orb do?', NEW, [/magic/i, /rare/i]], ['Which act is Kabala in?', NEW, [/\b2\b|two|second/i]], ['What does the Deadeye node Endless Munitions give?', END, [/additional projectile|1 (more|additional|extra)|extra projectile/i]],
  ['How do I use the Orb of Scouring here?', NEW, [/don't|not|no\b|isn't|doesn't/i]], ['Where does the Headhunter mirror card drop?', END, [/don't|not|no\b|isn't|doesn't/i]], ['Ce face armura?', { ...NEW, language: 'Romanian' }, [/lovitur|daun|fizic/i]], ['Was macht ein Chaosorb?', NEW, [/Chaos/, /Modifikator|Modifier|Eigenschaft/i]], ['What are chromatic orbs for?', NEW, [/Path of Exile 1|don't|doesn't|not exist/i]], ['Where does the Sword of a Thousand Truths drop?', NEW, [/don't|not|no\b|isn't|doesn't|can't/i]],
];
(async () => {
  const [file, out] = process.argv.slice(2), child = fork(path.join(__dirname, '../src/lib/brain.mjs')), t0 = Date.now(); let wait;
  child.on('message', (m) => { if (m.ready) { console.log('ready', JSON.stringify(m), ((Date.now() - t0) / 1000).toFixed(1) + 's'); wait.ok(); } else if (m.done) wait.ok(m); else if (m.error) wait.no(new Error(m.error)); });
  const send = (m) => new Promise((ok, no) => { wait = { ok, no }; child.send(m); });
  await send({ do: 'load', file }); let right = 0; const log = [], only = process.env.ONLY && new RegExp(process.env.ONLY, 'i');
  for (const [q, state, must, never, before] of Q) {
    if (only && !only.test(q)) continue;
    const history = before ? before.split('|').map((content, i) => ({ role: i ? 'assistant' : 'user', content })) : []; let r, raw;
    const text = await advisor.ask({ question: q, state, history, brain: { ask: async (m) => { r = await send({ do: 'ask', id: 1, ...m }); raw = r.text; return raw; } } });
    const ok = must.every((x) => x.test(text)) && !(never && never.test(text)); right += ok; log.push({ q, ok, text, first: r.first, ms: r.ms });
    console.log(`${ok ? 'ok  ' : 'MISS'} ${(r.first / 1000).toFixed(0)}s/${(r.ms / 1000).toFixed(0)}s  ${q}\n       ${text.replace(/\s+/g, ' ')}${raw === text ? '' : `\n       BEFORE CHECK: ${raw.replace(/\s+/g, ' ')}`}`);
  }
  console.log(`${right}/${log.length} right, ${(log.reduce((s, l) => s + l.ms, 0) / log.length / 1000).toFixed(1)}s each`); if (out) fs.writeFileSync(out, JSON.stringify(log, null, 1)); child.kill(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.stack); process.exit(1); });
