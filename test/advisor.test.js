const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto');
const { search, find, book, foreign } = require('../src/lib/knowledge'), { findings, rolls } = require('../src/lib/findings'), advisor = require('../src/lib/advisor'), { makeModel } = require('../src/lib/model');
const { parseBuild } = require('../src/lib/build'), { parseItem } = require('../src/lib/item'), { compareItems } = require('../src/lib/score'), worth = require('../src/lib/worth'), D = require('./demo');
const { gear, ...build } = parseBuild(require('./pobcode')(D.build)); gear.weapon = parseItem(D.duel[0]);
const profile = { damage: 'attackEle', defence: 'evasion', level: 67, resists: { fire: 61, cold: 75, lightning: 68, chaos: 12 } }, [a, b] = D.duel.map(parseItem);
const state = { profile, gear, build, zone: null, worth: worth.now({ profile, gear, zone: null }), lastCompare: { a, b, result: compareItems(a, b, profile) } };
const first = (q) => search(q)[0].name;

test('the reference book covers the game', () => { const n = {}; for (const d of book().docs) n[d.kind] = (n[d.kind] || 0) + 1; assert.ok(n['Support gem'] > 500 && n['Skill gem'] > 400 && n['Unique item'] > 400 && n.Term > 800 && n['Notable passive'] > 900); });
test('no leftover markup or placeholder text in the book', () => assert.deepEqual(book().docs.filter((d) => /[\[\]{}|<>]|\b(undefined|null|NaN)\b/.test(d.text)).map((d) => d.name), []));
test('finds names as people say them, and as speech recognition mangles them', () => {
  for (const [q, want] of [['what does an exalt do', 'Exalted Orb'], ['supports for lighting arrow', 'Lightning Arrow'], ['omen of whitling', 'Omen of Whittling'], ['what is hearld of thunder', 'Herald of Thunder'], ['who is the boss in azak bog', 'The Azak Bog'], ['is wanderlust good', 'Wanderlust'], ['how does deflect work', 'Deflect'], ['what mods should I look for on boots', 'Boots modifiers']]) assert.equal(first(q), want, q);
});
test('book facts match the game files', () => {
  assert.match(find('Lightning Arrow', ['Skill gem']).text, /Needs: Bow.*80% \/ 153% \/ 250%.*Chain I/); assert.match(find('Boots modifiers').text, /35% increased Movement Speed \(item level 82\)/); assert.match(find('Shock', ['Term']).text, /20% increased damage/);
});
test('works out what to fix, worst first', () => {
  const f = findings(state); assert.match(f[0], /replace your gloves.*fire resistance/); assert.match(f[1], /Fire resistance is 61%, 14% short/); assert.ok(f.some((x) => /3 of up to 5 supports/.test(x)) && f.some((x) => /gloves is 66 levels behind.*boots is 56/.test(x)) && f.some((x) => /Weakest against chaos/.test(x)) && f.some((x) => /Dragon Wing beats Storm Thirst by 51%/.test(x)));
  assert.deepEqual(findings({ profile: { level: 5, resists: {} }, gear: {} }), []);
});
test('Path of Exile 1 leftovers in the game files are left out, and named as such when asked about', () => {
  assert.deepEqual(book().docs.filter((d) => /^(Currency|Omen)$/.test(d.kind) && /Scouring|Fusing|Scarab|Fossil|Sextant|Tainted|Eldritch|Chromatic/.test(d.name)).map((d) => d.name), []);
  for (const n of ['Orb of Annulment', 'Orb of Chance', 'Fracturing Orb', "Architect's Orb", 'Flesh Catalyst', 'Chaos Orb', 'Greater Exalted Orb', 'Scroll of Wisdom', "Gemcutter's Prism", 'Simulacrum']) assert.ok(find(n), n);
  assert.match(advisor.compose('how do I use the orb of scouring', state), /NOTE\n"orb of scouring" is from Path of Exile 1/); assert.match(advisor.compose('What are chromatic orbs for?', state), /chromatic orbs" is from Path of Exile 1/);
});
test('supports are suggested for the free sockets only', () => {
  const c = advisor.compose('What supports should I add to lighting arrow?', state); assert.match(c, /has 3 of up to 5 supports[^\n]*Add these first[^:]*: Chain I, Lightning Attunement\. Alternatives: Innervate, Volt, Electrocute\./); assert.ok(!c.includes('Supports the game recommends'));
  assert.ok(!advisor.compose('Where do I get Skin of the Loyal?', state).includes('Worn'));
});
test('the boss of the current zone comes from the zone, not from a search', () => {
  const zone = { id: 'G3_7', level: 40 }, p = { ...profile, level: 39 }, c = advisor.compose('Who is the boss here and what does it drop?', { profile: p, gear: {}, zone, worth: worth.now({ profile: p, gear: {}, zone }) });
  assert.match(c, /The boss in The Azak Bog is Ignagduk, the Bog Witch\. The first kill gives \+30 spirit/); assert.ok(!c.includes('REFERENCE'));
});
test('a question in another language is looked up in English', async () => {
  const seen = [], brain = { ask: async (m) => { seen.push(m); return seen.length === 1 ? 'Romanian: What does deflect do?' : 'Deflect previne 40%.'; } };
  assert.equal(await advisor.ask({ brain, question: 'Ce face deflect pentru armura mea?', state }), 'Deflect previne 40%.'); assert.match(seen[1].prompt, /\[Term\] Deflect[\s\S]*asked it in Romanian: Ce face[\s\S]*answer in Romanian/);
  for (const q of ['who is the boss in azak bog', 'how do i kill count geonor faster', 'What should I pick up in this zone?']) assert.equal(foreign(q), false, q);
});
test('highest rolls are looked up, not guessed', () => {
  assert.match(rolls('max movement speed on boots?')[0], /boots is 35% increased Movement Speed .*82/); assert.match(rolls('How much life can roll on a helmet?')[0], /\+\(160-179\) to maximum Life/); assert.match(rolls('best fire resistance on a ring')[0], /Fire Resistance/); assert.deepEqual(rolls('what do boots do'), []);
  assert.match(advisor.compose('What is the max movement speed I can get on boots?', state), /WORKED OUT[^\n]*\n1\. The highest roll on boots is 35%/);
});
test('the model sees the right pages, the character and the question last', () => {
  const p = advisor.compose('What supports should I add to lighting arrow?', state); assert.match(p, /\[Skill gem\] Lightning Arrow/); assert.match(p, /\[Support gem\] Chain I:/); assert.match(p, /QUESTION\nWhat supports[^\n]*$/); assert.ok(p.length < 9000, `${p.length}`);
  assert.match(advisor.compose('Which of the two bows I compared is better?', state), /Compared item 2: Dragon Wing/); assert.ok(!advisor.compose('How does deflect work?', state).includes('Worn helmet'));
});
test('a follow-up keeps the subject of the question before', async () => {
  let got; const text = await advisor.ask({ brain: { ask: async (m) => { got = m; return 'Yes.'; } }, question: 'and why is that?', state, history: [{ role: 'user', content: 'How does deflect work?' }, { role: 'assistant', content: 'It softens hits.' }], spoken: true });
  assert.equal(text, 'Yes.'); assert.match(got.prompt, /\[Term\] Deflect/); assert.match(got.prompt, /read aloud/); assert.equal(got.history.length, 2);
});
test('sentences with made-up numbers or gems are dropped', () => {
  const src = 'Boots: 35% increased Movement Speed (item level 82). Wanderlust 20%. Chain I. Your biggest hit is 2119.';
  assert.equal(advisor.vet('The most is 35% at item level 82. With Wanderlust you reach 55%.', src), 'The most is 35% at item level 82.');
  assert.equal(advisor.vet('Add Chain I. Lightning Attunement also helps. You survive 2,119.', src), 'Add Chain I. You survive 2,119.');
  assert.equal(advisor.vet('Use 2 of them, it is 27.7 better.', '27.7'), 'Use 2 of them, it is 27.7 better.');
});

test('the model download survives a dropped connection, checks the file, and starts only when needed', async () => {
  const body = crypto.randomBytes(300000), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-')); let asks = [];
  const srv = http.createServer((q, r) => { const from = +(q.headers.range || '').match(/\d+/)?.[0] || 0; asks.push(from); r.writeHead(from ? 206 : 200); if (asks.length === 1) { r.write(body.subarray(0, 100000)); setTimeout(() => r.destroy(), 80); } else r.end(body.subarray(from)); }).listen(0); await new Promise((ok) => srv.once('listening', ok));
  const url = `http://127.0.0.1:${srv.address().port}/m`, models = { fast: { label: 'Fast', file: 'm.gguf', url, size: body.length, sha256: crypto.createHash('sha256').update(body).digest('hex') }, bad: { label: 'Bad', file: 'b.gguf', url, size: body.length, sha256: 'x' } };
  let live = 0, sent = []; const spawn = () => { live++; let on, gone; return { send: (m) => { sent.push(m.do); setTimeout(() => { if (m.do === 'load') on({ ready: true }); if (m.do === 'ask') { on({ id: m.id, text: 'Hel' }); on({ id: m.id, done: true, text: 'Hello' }); } }, 5); }, onMessage: (f) => { on = f; }, onExit: (f) => { gone = f; }, kill: () => { live--; gone(); } }; };
  const ai = makeModel({ dir, fetch, spawn, models, idle: 60 });
  await assert.rejects(ai.brain('fast').ask({ prompt: 'x' }), /Download the advisor/); assert.equal(ai.state('fast').status, 'none');
  await ai.download('fast'); assert.equal(ai.state('fast').status, 'ready'); assert.ok(asks.length === 2 && asks[1] > 0 && asks[1] <= 100000, `resumed from ${asks[1]}`);
  await ai.download('bad'); assert.match(ai.state('bad').error, /damaged/); assert.ok(!fs.existsSync(path.join(dir, 'b.gguf.part')));
  const parts = []; assert.equal(await ai.brain('fast').ask({ prompt: 'x' }, (t) => parts.push(t)), 'Hello'); assert.deepEqual([parts, sent, live], [['Hel'], ['load', 'ask'], 1]);
  await new Promise((ok) => setTimeout(ok, 120)); assert.equal(live, 0, 'memory is given back when idle'); ai.remove('fast'); assert.equal(ai.has('fast'), false); srv.close(); fs.rmSync(dir, { recursive: true });
});
