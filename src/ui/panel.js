const $ = (s) => document.querySelector(s);
const NAV = [['home', 'Home', 'house'], ['gear', 'Items', 'shirt'], ['compare', 'Compare', 'scale'], ['ask', 'Advisor', 'sparkles'], null, ['alerts', 'Loot alerts', 'bell'], ['import', 'Import build', 'file-input'], ['settings', 'Settings', 'settings']];
const TITLES = { gear: 'Items', compare: 'Compare', ask: 'Advisor', alerts: 'Loot alerts', import: 'Import build', settings: 'Settings', account: 'Account' };
const KEYS = { overlay: ['Open overlay', 'Shows and hides this window.'], talk: ['Talk', 'Hold it, ask your question, let go.'], compare: ['Compare cursor', 'Press it over one item, then over another.'] };
const SLOTS = { weapon: 'Weapon', offhand: 'Off hand', helmet: 'Helmet', body: 'Body armour', gloves: 'Gloves', boots: 'Boots', belt: 'Belt', amulet: 'Amulet', ring1: 'Left ring', ring2: 'Right ring' };
const DOLL = { weapon: '1/1/5/3', helmet: '1/4/3/6', offhand: '1/7/5/9', ring1: '4/3/5/4', body: '3/4/7/6', amulet: '3/6/4/7', ring2: '4/6/5/7', gloves: '5/1/8/4', belt: '7/4/8/6', boots: '5/6/8/9' };
const DAMAGE = { attackPhys: 'Physical attacks', attackEle: 'Elemental attacks', spell: 'Spells', minion: 'Minions' };
const DEFENCE = { armour: 'Armour', evasion: 'Evasion', es: 'Energy shield', hybrid: 'Evasion and energy shield' };
const LANGS = ['english', 'romanian', 'german', 'french', 'spanish', 'portuguese', 'italian', 'polish', 'russian', 'turkish', 'korean', 'japanese', 'chinese'];
let S, tab = 'home', step = 0, waiting = null, bindNote = null, signMode = 'login', recovery = null;
const set = (patch) => por.call('set', patch);
const options = (map, value, onchange, label) => h('select', { onchange: (e) => onchange(e.target.value), 'aria-label': label }, Object.entries(map).map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
const toggle = (on, onchange, label) => h('input', { type: 'checkbox', class: 'sw', checked: on, onchange: (e) => onchange(e.target.checked), 'aria-label': label });
const field = (title, hint, ...ctl) => h('div', { class: 'field' }, h('div', {}, h('h3', {}, title), hint && h('p', {}, hint)), h('div', { class: 'ctl' }, ctl));
const btn = (text, onclick, cls = '', ic) => h('button', { class: `btn ${cls}`, onclick, type: 'button' }, ic && icon(ic), text);
const wrap = (...k) => h('div', { class: 'wrap' }, k);
const sec = (t, to) => (to ? h('button', { class: 'sec', onclick: () => go(to), style: 'font-weight:600' }, t, icon('chevron-right')) : h('h2', { class: 'sec' }, t));
const n = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const gearArt = (slot, i) => art(i?.art, i ? i.name : SLOTS[slot]);
const skillTile = (name, small) => { const box = h('div', { class: `sk pic${small ? ' s' : ''}` }), i = art(name); i.onerror = () => box.replaceWith(h('div', { class: 'sk' + (small ? ' s' : ''), style: '--h:215' }, name[0])); box.append(i); return box; };

function go(t) {
  tab = t;
  for (const s of document.querySelectorAll('section')) s.classList.toggle('on', s.id === t && S.setupDone);
  $('#app').classList.toggle('norail', !['home', 'gear', 'compare'].includes(t) || !S.setupDone);
  renderSide(); renderTop();
  if (t === 'ask') $('#q').focus();
}

// ---------- frame ----------
const UPDATE = { idle: ['Check for updates'], off: ['Development copy'], checking: ['Checking for updates'], latest: ["You're up to date"], error: ["Couldn't update, try again"],
  available: (u) => [`Update to ${u.version}`, 'hot'], downloading: (u) => [`Downloading ${u.percent}%`, 'hot'], ready: () => ['Restart to update', 'hot'] };
function renderSide() {
  const u = S.update, d = UPDATE[u.status], [text, cls = ''] = typeof d === 'function' ? d(u) : d;
  const a = S.account;
  $('#side').replaceChildren(h('div', { class: 'brand' }, 'Path of Retards', h('small', {}, `v${S.version}`)),
    ...NAV.map((x) => (x ? h('button', { class: 'nav', 'aria-selected': String(tab === x[0]), onclick: () => go(x[0]) }, icon(x[2]), x[1]) : h('div', { class: 'gap' }))), h('div', { class: 'push' }),
    h('button', { class: `upd ${cls}`, disabled: ['off', 'checking', 'downloading'].includes(u.status), onclick: () => por.call('update') }, icon(['available', 'downloading', 'ready'].includes(u.status) ? 'download' : u.status === 'latest' ? 'check' : 'refresh-cw'), text, u.status === 'downloading' && h('i', { style: `width:${u.percent}%` })),
    h('button', { class: 'me', onclick: () => go('account') }, h('div', { class: 'av' }, a ? a.name[0].toUpperCase() : icon('circle-user')), h('div', {}, h('b', {}, a ? a.name : 'Sign in'), h('small', {}, a ? S.sync || 'Signed in' : 'Sync your build'))));
}
function gaps() { // resistances that are known and under the cap
  return Object.entries(S.profile.resists).filter(([k, v]) => v != null && v < 75 && k !== 'chaos').map(([k, v]) => `${k} ${v}%`);
}
function renderTop() {
  const b = S.build, low = gaps();
  $('#top').replaceChildren(...[h('h1', {}, !S.setupDone ? 'Set up' : tab === 'home' ? (b ? 'Imported build' : 'Your character') : TITLES[tab]),
    S.setupDone && S.profile.level > 1 && h('span', { class: 'chip' }, `Character Lv. ${S.profile.level}`), S.setupDone && b?.className && h('span', { class: 'chip' }, b.className), S.setupDone && b?.ascendancy && h('span', { class: 'chip' }, b.ascendancy),
    S.setupDone && low.length > 0 && h('span', { class: 'warn', title: `Under the 75% cap: ${low.join(', ')}` }, icon('triangle-alert'), `${low.length} low ${low.length > 1 ? 'resistances' : 'resistance'}`),
    h('div', { class: 'push' }), h('button', { class: 'icon', id: 'close', 'aria-label': 'Close overlay', title: 'Close overlay', onclick: () => por.call('hide') }, icon('x'))].filter(Boolean));
}

// ---------- stats rail: Path of Building's numbers when there is a build, gear totals when there isn't ----------
function renderRail() {
  const s = S.build?.stats || {}, line = (label, v, c, extra) => (v == null ? null : h('div', { class: 'st', style: c ? `--c:var(--${c})` : null }, label, h('b', {}, v, extra != null && h('em', {}, ` / ${extra}`))));
  const has = (k, d = 0, suffix = '', mul = 1) => (s[k] == null ? null : n(s[k] * mul, d) + suffix);
  const group = (title, ...lines) => { const l = lines.filter(Boolean); return l.length ? h('div', { class: 'grp' }, h('h3', {}, title), l) : null; };
  let groups;
  if (S.build) groups = [
    group('Offense', line('Combined DPS', has('CombinedDPS', 1)), line('Hit DPS', has('TotalDPS', 1)), line('Average damage', has('AverageDamage', 1)), line('Attack or cast rate', has('Speed', 2)), line('Crit chance', has('PreEffectiveCritChance', 2, '%') || has('CritChance', 2, '%')), line('Crit multiplier', has('CritMultiplier', 0, '%', 100)), line('Hit chance', has('HitChance', 0, '%')), line('Ignite DPS', has('IgniteDPS', 1))),
    group('Attributes', line('Strength', has('Str'), 'str', s.ReqStr && n(s.ReqStr)), line('Dexterity', has('Dex'), 'dex', s.ReqDex && n(s.ReqDex)), line('Intelligence', has('Int'), 'int', s.ReqInt && n(s.ReqInt))),
    group('Max hit taken', line('Physical', has('PhysicalMaximumHitTaken')), line('Fire', has('FireMaximumHitTaken'), 'fire'), line('Cold', has('ColdMaximumHitTaken'), 'cold'), line('Lightning', has('LightningMaximumHitTaken'), 'lightning'), line('Chaos', has('ChaosMaximumHitTaken'), 'chaos')),
    group('Resources', line('Spirit', has('Spirit'), 'spirit'), line('Unreserved spirit', has('SpiritUnreserved'), 'spirit'), line('Life', has('Life'), 'life'), line('Life regen', has('LifeRegenRecovery', 1), 'life'), line('Mana', has('Mana'), 'mana'), line('Mana regen', has('ManaRegenRecovery', 1), 'mana'), line('Energy shield', has('EnergyShield'), 'es')),
    group('Mitigation', line('Effective hit pool', has('TotalEHP')), line('Armour', has('Armour')), line('Physical reduction', has('PhysicalDamageReduction', 0, '%')), line('Evasion', has('Evasion'), 'dex'), line('Evade chance', has('EvadeChance', 0, '%'), 'dex'), line('Block chance', has('EffectiveBlockChance', 0, '%'))),
    group('Resistances', ...['Fire', 'Cold', 'Lightning', 'Chaos'].map((r) => line(r, has(`${r}Resist`, 0, '%'), r.toLowerCase())))];
  else {
    const t = {}; for (const i of Object.values(S.gear)) { for (const [k, v] of Object.entries(i.stats)) t[k] = (t[k] || 0) + v; for (const k of ['armour', 'evasion', 'es', 'dps']) if (i.props[k]) t[k] = (t[k] || 0) + i.props[k]; }
    const g = (k, sfx = '', d = 0) => (t[k] ? n(t[k], d) + sfx : null);
    groups = [group('Offense', line('Weapon DPS', g('dps', '', 1)), line('Attack speed', g('attackSpeed', '%')), line('Cast speed', g('castSpeed', '%')), line('Spell damage', g('spellDamage', '%'))), group('Attributes', line('Strength', g('str'), 'str'), line('Dexterity', g('dex'), 'dex'), line('Intelligence', g('int'), 'int')),
      group('Resources', line('Life', g('life'), 'life'), line('Mana', g('mana'), 'mana'), line('Spirit', g('spirit'), 'spirit'), line('Energy shield', g('es'), 'es')), group('Mitigation', line('Armour', g('armour')), line('Evasion', g('evasion'), 'dex')), group('Resistances', ...['fire', 'cold', 'lightning', 'chaos'].map((r) => line(r[0].toUpperCase() + r.slice(1), g(r, '%'), r)))];
  }
  groups = groups.filter(Boolean);
  const top = $('#rail .scroll')?.scrollTop || 0;
  $('#rail').replaceChildren(h('div', { class: 'for' }, h('small', {}, 'Score items for'), options(DAMAGE, S.profile.damage, (v) => set({ profile: { damage: v } }), 'Score items for')),
    h('div', { class: 'scroll' }, groups.length ? groups : h('p', { class: 'lead', style: 'padding-top:16px' }, 'Import a build or save your gear to see your numbers here.')),
    h('footer', {}, S.build ? 'Calculated by Path of Building' : groups.length ? 'From your saved gear only' : 'No numbers yet'));
  $('#rail .scroll').scrollTop = top;
}

// ---------- pages ----------
function renderHome() {
  const b = S.build, s = b?.stats || {}, main = b && (b.skills.find((x) => x.main) || b.skills[0]);
  const dps = s.CombinedDPS || s.TotalDPS, five = [['Life', 'Life', 'life'], ['Energy shield', 'EnergyShield', 'es'], ['Mana', 'Mana', 'mana'], ['Spirit', 'Spirit', 'spirit'], ['Effective HP', 'TotalEHP', 'mute']];
  const doll = h('div', { class: 'card doll' }, Object.entries(DOLL).map(([k, area]) => { const i = S.gear[k];
    return h('button', { class: `cell ${i ? `r-${i.rarity}` : 'no'}`, style: `grid-area:${area}`, onclick: () => go('gear'), title: i ? `${i.name}\n${i.mods.map((m) => m.text).join('\n')}` : `${SLOTS[k]}: nothing saved`, 'aria-label': i ? `${SLOTS[k]}: ${i.name}` : `${SLOTS[k]}, empty` }, gearArt(k, i)); }));
  $('#home').replaceChildren(wrap(h('p', { class: 'lead' }, 'Review your gear, skills and passives together.'),
    b ? h('div', { class: 'card hero' }, h('div', { class: 't' }, main && skillTile(main.name), h('div', { class: 'grow' }, h('small', {}, 'Main skill'), h('div', { class: 'big' }, main?.name || 'None')),
      (dps || s.AverageDamage) && h('div', { style: 'text-align:right' }, h('small', {}, dps ? 'Damage per second' : 'Average damage'), h('div', { class: 'big num' }, n(dps || s.AverageDamage, 1)))),
    h('div', { class: 'five' }, five.map(([l, k, c]) => h('div', { style: `--c:var(--${c})` }, h('small', {}, l), h('b', { class: 'num' }, k === 'Spirit' && s.SpiritUnreserved != null ? `${n(s.SpiritUnreserved)} / ${n(s.Spirit || 0)}` : n(s[k] || 0))))))
      : h('div', { class: 'card blank' }, h('h2', {}, 'Bring in your build'), h('p', {}, 'Paste a Path of Building 2 code to see your damage, defences, skills and gear here. The advisor uses it too.'), h('div', { class: 'row' }, btn('Import build', () => go('import'), 'main', 'file-input'), btn('Save my worn gear', () => por.call('gearScan')))),
    h('div', { class: 'two' }, h('div', {}, sec('Equipment', 'gear'), doll),
      h('div', {}, sec('Skills'), b?.skills.length ? h('ul', { class: 'skills' }, b.skills.slice(0, 9).map((x) => h('li', {}, skillTile(x.name, true), h('b', {}, x.name), h('small', {}, x.main ? 'Main' : x.supports.length ? `${x.supports.length} support${x.supports.length > 1 ? 's' : ''}` : '')))) : h('p', { class: 'lead' }, 'Your skills show up once you import a build.'),
        b && [sec('Passive tree'), h('p', { class: 'lead', style: 'margin:0' }, h('b', { style: 'color:var(--text)' }, String(b.passives)), ' passives allocated')])),
    h('div', {}, sec(`Watch for now, ${where()}`, 'alerts'), h('div', { class: 'strip' }, S.worth.picks.filter((p) => !p.off).slice(0, 6).map((p) => want(p))))));
}
// ---------- what matters at this level and act ----------
const where = () => { const w = S.worth; return `${w.act ? `act ${w.act}` : 'endgame'}${w.known && w.place ? `, ${w.place}` : ''}`; };
const want = (p, btnEl) => h('div', { class: 'card want' + (p.off ? ' off' : '') }, art(p.art, p.name), h('div', { class: 'grow' }, h('b', {}, p.name), h('small', {}, p.why)), btnEl);
const bossCard = (b, here) => h('div', { class: 'card boss' }, h('h3', {}, here ? `${b.name} is in this zone` : b.name), b.reward ? h('p', {}, 'First kill drops ', h('span', { class: 'gain' }, b.reward), '.') : here && !b.uniques.length && h('p', {}, 'No permanent bonus that we know of. Bosses drop better gear than normal monsters, so check the rares.'),
  b.uniques.length > 0 && h('div', { class: 'uni' }, b.uniques.map((u) => h('span', { class: 'u' }, art(u.art), u.name))));
let known = null; // every item name in the game, with whether we have its picture
por.call('names').then((l) => { known = new Map(l); $('#allitems').append(...l.map(([x]) => h('option', { value: x }))); if (S) render(); });
function nowBlock() {
  const w = S.worth, note = h('div', { class: 'note bad' }), add = h('input', { class: 'grow', placeholder: 'Add any item, like Orb of Annulment', 'aria-label': 'Add an item', list: 'allitems' });
  const put = () => { const v = add.value.trim(), hit = known && [...known.keys()].find((x) => x.toLowerCase() === v.toLowerCase()); if (!v) return; if (!hit) { note.textContent = `There's no item called ${v}. Pick one from the list.`; return; } add.blur(); set({ customBases: [...new Set([...S.customBases, hit])] }); };
  add.onkeydown = (e) => { if (e.key === 'Enter') put(); };
  return [h('h2', {}, `What matters now, ${where()}`), h('p', { class: 'lead' }, `Picked for area level ${w.area}, your build and what you're wearing. It changes as you level and move through the acts. ${w.known ? '' : "The game log hasn't told us your zone yet, so this goes by your level."}`),
    w.bosses.map((b) => bossCard(b, true)),
    h('div', { class: 'now' }, w.picks.map((p) => want(p, h('button', { class: 'icon', title: p.off ? 'Alert me again' : 'Stop alerting me', 'aria-label': `${p.off ? 'Alert me about' : 'Stop alerting me about'} ${p.name}`, onclick: () => set({ muted: p.off ? S.muted.filter((x) => x !== p.name) : [...S.muted, p.name] }) }, icon(p.off ? 'plus' : 'x'))))),
    sec('Your own list'), h('p', { class: 'lead', style: 'margin-bottom:10px' }, 'These always alert, whatever your level.'),
    S.customBases.length > 0 && h('div', { class: 'now', style: 'margin-bottom:12px' }, S.customBases.map((x) => want({ name: x, art: known?.get(x) ? x : null, why: 'On your list' }, h('button', { class: 'icon', 'aria-label': `Remove ${x}`, onclick: () => set({ customBases: S.customBases.filter((y) => y !== x) }) }, icon('trash-2'))))),
    h('div', { class: 'row' }, add, btn('Add item', put)), note,
    w.endgame.length > 0 && [sec('Endgame bosses and what only they drop'), w.endgame.map((b) => bossCard(b))]];
}
function renderGear() {
  $('#gear').replaceChildren(wrap(h('div', { class: 'row' }, h('p', { class: 'lead grow', style: 'margin:0' }, 'Sell warnings compare against these pieces. Save them again when you change gear.'), btn('Save my worn gear', () => por.call('gearScan'), 'main')),
    h('div', { class: 'wear' }, Object.entries(SLOTS).map(([k, name]) => { const i = S.gear[k];
      return h('div', { class: `card piece r-${i?.rarity || 'Normal'}` }, h('div', { class: 'cell' + (i ? '' : ' no') }, gearArt(k, i)), h('div', { class: 'grow' }, h('small', {}, name), h('b', { style: i ? null : 'color:var(--mute);font-weight:500' }, i ? i.name : 'Nothing saved'),
        i && h('p', {}, i.partial ? 'Imported without damage. Save it in game to compare it.' : i.mods.map((m) => m.text).join(', '))), i && h('button', { class: 'icon', 'aria-label': `Remove ${i.name}`, onclick: () => por.call('gearClear', k) }, icon('trash-2'))); })),
    h('div', { class: 'card opt', style: 'margin-top:16px' }, h('div', { class: 'grow' }, h('h3', {}, 'Warn me before I sell an upgrade'), h('p', {}, 'Works in towns and hideouts. Hold Ctrl over an item and wait a beat before you click.')), toggle(S.sellGuard, (v) => set({ sellGuard: v }), 'Sell warnings'))));
}
function renderCompare() {
  const c = S.compare || {}, r = c.result;
  const side = (w, item) => h('div', { class: 'side ' + (r?.winner ? (r.winner === w ? 'win' : 'lose') : '') }, item ? tooltip(item) : h('div', { class: 'slot0' }, w === 'a' ? 'First item' : 'Second item'),
    h('button', { class: 'link', onclick: async () => { const x = await por.call('paste', w); if (x.error) { $('#cnote').textContent = x.error; } } }, 'Paste a copied item'));
  const share = r?.ok ? (r.scoreB / Math.max(1, r.scoreA + r.scoreB)) * 100 : 50;
  $('#compare').replaceChildren(wrap(h('div', { class: 'duel' }, side('a', c.a), h('div', { class: 'verdict' },
    r ? r.ok ? [h('h2', {}, r.winner ? `${c[r.winner].name} is better` : 'Too close to call'), h('p', { style: 'color:var(--mute)' }, r.winner ? `Ahead by ${r.margin}% for your build` : 'Within 5% for your build'),
      h('div', { class: 'meter' }, h('i', { style: share >= 50 ? `left:${100 - share}%;right:0` : `left:0;right:${share}%` })), h('ul', {}, r.reasons.map((x) => h('li', {}, x))),
      btn('Ask the advisor', () => { go('ask'); ask(`Compare ${c.a.name} and ${c.b.name} for my build. Which should I wear, and why?`); }, '', 'sparkles')] : h('p', {}, r.error)
      : h('p', { style: 'color:var(--mute);padding-top:34px' }, S.keys.compare ? `In game, hover an item and press ${S.keys.compare.label}. Then do the same over a second one.` : 'Choose a compare button in Settings first.'), h('div', { class: 'note bad', id: 'cnote' })), side('b', c.b)),
  r?.ok && [h('div', { class: 'card', style: 'margin-top:20px' }, h('table', { style: 'margin:0' }, h('tbody', {}, r.rows.map((x) => h('tr', { class: x.matters ? '' : 'off' }, h('td', { class: x.diff < 0 ? 'up' : '' }, x.aText), h('td', { class: 'nm' }, x.label), h('td', { class: x.diff > 0 ? 'up' : '' }, x.bText)))))),
    r.caveats.length > 0 && h('ul', { class: 'caveats' }, r.caveats.map((x) => h('li', {}, x)))]));
}
const importBox = () => {
  const t = h('textarea', { rows: 6, placeholder: 'Paste your build code here', 'aria-label': 'Path of Building code', spellcheck: false }), note = h('div', { class: 'note' });
  return h('div', { class: 'card', style: 'padding:16px' }, t, h('div', { class: 'row', style: 'margin-top:12px' }, btn('Import build', async () => { const r = await por.call('importBuild', t.value); if (r.error) { note.className = 'note bad'; note.textContent = r.error; } else if (S.setupDone) go('home'); else { note.className = 'note good'; note.textContent = 'Build imported.'; } }, 'main'),
    S.build && btn('Remove current build', () => por.call('clearBuild'))), note);
};
const renderImport = () => $('#import').replaceChildren(wrap(h('h2', {}, 'Paste a Path of Building 2 code'), h('p', { class: 'lead' }, 'In Path of Building 2, open Import/Export, press Generate, then Copy. This replaces your saved gear, level and resistances.'), importBox()));

const keyRows = () => [h('div', { class: 'card list' }, Object.entries(KEYS).map(([k, [title, hint]]) => field(title, hint, h('button', { class: 'key' + (waiting === k ? ' wait' : ''), onclick: () => { waiting = k; bindNote = null; por.call('bind', k); render(true); } }, waiting === k ? 'Press a key' : S.keys[k]?.label || 'Choose a key')))),
  h('div', { class: 'note' + (bindNote || S.hookError ? ' bad' : '') }, bindNote || S.hookError || "Use keys the game isn't using. Side mouse buttons work too. Esc cancels.")];
const buildRows = () => { const p = S.profile, up = (x) => set({ profile: x });
  return h('div', { class: 'card list' }, field('Damage', 'What does the killing.', options(DAMAGE, p.damage, (v) => up({ damage: v }), 'Damage')), field('Defence', null, options(DEFENCE, p.defence, (v) => up({ defence: v }), 'Defence')),
    field('Level', 'Follows the game once its log is found.', h('input', { type: 'number', min: 1, max: 100, value: p.level, style: 'width:74px', 'aria-label': 'Level', onchange: (e) => up({ level: Math.max(1, Math.min(100, +e.target.value || 1)) }) })),
    field('Resistances', 'Totals, including anything past 75%.', h('div', { class: 'res' }, ['fire', 'cold', 'lightning', 'chaos'].map((r) => h('label', { style: `--c:var(--${r})` }, r[0].toUpperCase() + r.slice(1), h('input', { type: 'number', placeholder: '%', value: p.resists[r] ?? '', onchange: (e) => up({ resists: { ...p.resists, [r]: e.target.value === '' ? null : +e.target.value } }) }))))),
    field('Notes for the advisor', 'Plans, budget, playstyle.', h('input', { style: 'width:100%', value: p.build || '', placeholder: 'Saving for a new bow', 'aria-label': 'Notes for the advisor', onchange: (e) => up({ build: e.target.value.slice(0, 600) }) }))); };
const keyField = () => { const input = h('input', { type: 'password', class: 'grow', placeholder: S.hasKey ? 'A key is saved' : 'sk-ant-…', 'aria-label': 'Claude API key', autocomplete: 'off' }), note = h('div', { class: 'note' });
  const saveKey = async (v) => { const r = await por.call('setKey', v); note.className = 'note ' + (r.error ? 'bad' : 'good'); note.textContent = r.error || (v ? 'Key saved.' : 'Key removed.'); input.value = ''; };
  return field('Claude API key', 'From platform.claude.com. Questions are billed to your own account. The key never leaves this PC except to ask Claude.', h('div', { class: 'row', style: 'width:100%' }, input, btn('Save key', () => input.value.trim() && saveKey(input.value)), S.hasKey && h('button', { class: 'link', onclick: () => saveKey('') }, 'Remove')), note); };
const voicePicker = () => { const list = speechSynthesis.getVoices(); return h('div', { class: 'row' }, options(Object.fromEntries([['', 'Match my language'], ...list.map((v) => [v.name, `${v.name} (${v.lang})`])]), S.voice, (v) => set({ voice: v }), 'Voice'),
  btn('Test voice', () => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance('Exalted Orb on the ground. Pick it up.'); const v = list.find((x) => x.name === S.voice); if (v) { u.voice = v; u.lang = v.lang; } speechSynthesis.speak(u); })); };
speechSynthesis.onvoiceschanged = () => S && render();
const alertRows = () => { const note = h('div', { class: 'note' }), src = h('select', { 'aria-label': 'Your current filter', onchange: (e) => set({ filterSource: e.target.value }) }, h('option', { value: '' }, 'None, use the game default'));
  por.call('filters').then(({ list }) => list.forEach((f) => src.append(h('option', { value: f, selected: f === S.filterSource }, f.replace(/\.filter$/i, '')))));
  return [h('div', { class: 'card list' }, Object.entries(S.tiers).map(([id, t]) => h('div', { class: 'tier' }, h('div', { class: 'label', style: `background:rgb(${t.rgb})` }, { jackpot: 'Divine Orb', unique: 'Any unique', currency: 'Chaos Orb', custom: 'Your list', level: 'Exalted Orb' }[id]),
    h('div', {}, h('h3', {}, t.label), h('p', {}, { unique: 'Every unique item, whatever the base.', custom: S.customBases.join(', ') || 'Nothing on your list yet.', level: 'Gear, gems, flasks and currency that matter for your level and act.' }[id] || t.bases.join(', '))),
    toggle(S.alerts[id], (v) => set({ alerts: { [id]: v } }), t.label)))),
  h('div', { class: 'card list', style: 'margin-top:16px' }, field('Build on your filter', 'Your own file is never changed.', src), field('Loot filter', "Covers every act, so levelling needs no reload. After you change gear, reload it in the game's options.", h('div', { class: 'row' }, btn('Show a test alert', () => por.call('testAlert')), btn('Save loot filter', async () => { const r = await por.call('writeFilter'); note.className = 'note ' + (r.error ? 'bad' : 'good'); note.textContent = r.error || `Saved. In game, open Options, find Item Filter and pick ${r.name}.`; }, 'main')), note))]; };
const renderAlerts = () => $('#alerts').replaceChildren(wrap(nowBlock(), sec('How alerts look'), h('p', { class: 'lead' }, "The game doesn't tell other apps what dropped. A loot filter paints these items in the colours below, and the overlay watches your screen for them."), alertRows(),
  h('div', { class: 'card list', style: 'margin-top:16px' }, field('Watch my screen', 'Looks for those colours twice a second. Nothing is saved or sent.', toggle(S.alerts.scan, (v) => set({ alerts: { scan: v } }), 'Watch my screen')), field('Alert sound', null, toggle(S.alerts.sound, (v) => set({ alerts: { sound: v } }), 'Alert sound')))));
const renderSettings = () => $('#settings').replaceChildren(wrap(h('h2', { class: 'sec', style: 'margin-top:0' }, 'Buttons'), keyRows(), sec('Your build'), buildRows(), sec('Advisor'), h('div', { class: 'card list' }, keyField(), field('AI model', null, options(S.models, S.model, (v) => set({ model: v }), 'AI model')),
  field('Language you speak', 'Speech becomes text on your PC. The first use downloads about 80 MB.', options(Object.fromEntries(LANGS.map((l) => [l, l[0].toUpperCase() + l.slice(1)])), S.voiceLang, (v) => set({ voiceLang: v }), 'Language you speak')), field('Speak answers', 'When you ask by voice, the advisor talks back.', toggle(S.speak, (v) => set({ speak: v }), 'Speak answers')), field('Voice', 'Uses the voices installed in Windows. Add more in Windows speech settings.', voicePicker())),
sec('Game'), h('div', { class: 'card list' }, field('Game log', S.logFound ? 'Found. Zone and level come from here.' : "Not found. Sell warnings need it to know you're in town.", btn('Find Client.txt', () => por.call('pickLog')), S.logPath && h('div', { class: 'note', style: 'overflow-wrap:anywhere;text-align:right' }, S.logPath))),
h('div', { class: 'row', style: 'margin-top:22px' }, h('span', { class: 'grow', style: 'color:var(--mute);font-size:13px' }, `Early access ${S.version}. Fan-made, not affiliated with Grinding Gear Games.`), btn('Quit the app', () => por.call('quit')))));

function renderAccount() {
  const el = $('#account'), out = (...k) => el.replaceChildren(h('div', { class: 'card signin' }, k));
  if (recovery) return out(h('h2', {}, 'Save your recovery code'), h('p', { class: 'lead', style: 'margin:0' }, "This is the only way back in if you forget your password. We don't have your email, and we can't show this again."), h('div', { class: 'code' }, recovery), btn("I've saved it", () => { recovery = null; renderAccount(); }, 'main'));
  if (S.cloudChoice) return out(h('h2', {}, 'Which build do you want to keep?'), h('p', { class: 'lead' }, 'Your account and this PC have different builds and settings. The other copy is replaced.'), h('div', { style: 'display:grid;gap:10px' }, btn('Use the one in my account', () => por.call('keepCopy', 'cloud'), 'main'), btn('Keep the one on this PC', () => por.call('keepCopy', 'local'))));
  if (S.account) { const note = h('div', { class: 'note bad' }); let sure = false;
    return out(h('h2', {}, S.account.name), h('p', { class: 'lead' }, S.sync || 'Signed in'), h('p', { class: 'lead' }, 'Your build, gear, buttons and alert settings follow you to any PC. Your Claude API key stays here.'), h('div', { style: 'display:grid;gap:10px' }, btn('Sign out', () => por.call('signOut'), '', 'log-out'),
      h('button', { class: 'btn red', onclick: async (e) => { if (!sure) { sure = true; e.target.textContent = 'Press again to delete for good'; return; } const r = await por.call('deleteAccount'); if (r.error) note.textContent = r.error; } }, 'Delete account')), note); }
  const T = { login: ['Sign in', 'Pick up your build on any PC.', 'Sign in'], register: ['Create an account', 'No email needed. Everything also works without an account.', 'Create account'], recover: ['Set a new password', 'Use the recovery code you saved when you signed up.', 'Set new password'] }[signMode];
  const i = (type, label, auto) => h('input', { type, required: true, autocomplete: auto, 'aria-label': label });
  const name = i('text', 'Name', 'username'), pass = i('password', 'Password', signMode === 'login' ? 'current-password' : 'new-password'), rec = i('text', 'Recovery code', 'off'), note = h('div', { class: 'note bad' }), submit = h('button', { class: 'btn main', disabled: !S.accountsOn }, T[2]);
  const to = (m) => () => { signMode = m; renderAccount(); };
  out(h('h2', {}, T[0]), h('p', { class: 'lead', style: 'margin:0' }, T[1]), h('form', { onsubmit: async (e) => { e.preventDefault(); note.textContent = ''; submit.disabled = true; submit.textContent = 'One moment';
    const r = await por.call(signMode, { name: name.value, password: pass.value, recovery: rec.value }); if (r.error) { note.textContent = r.error; submit.disabled = false; submit.textContent = T[2]; } else { recovery = r.recovery || null; signMode = 'login'; renderAccount(); } } },
  h('div', { class: 'pair' }, h('label', {}, 'Name', name), signMode === 'recover' && h('label', {}, 'Recovery code', rec), h('label', {}, signMode === 'recover' ? 'New password' : 'Password', pass)), submit, note),
  !S.accountsOn && h('div', { class: 'note' }, "Accounts aren't switched on in this build yet."),
  h('div', { class: 'foot' }, signMode === 'login' ? [h('button', { class: 'link', onclick: to('register') }, 'Create an account'), h('button', { class: 'link', onclick: to('recover') }, 'Forgot password')] : h('button', { class: 'link', onclick: to('login') }, 'Back to sign in')));
}

// ---------- first run ----------
const STEPS = [['Buttons', 'Choose your buttons', "You'll use these three while you play.", keyRows], ['Build', 'What are you playing?', 'Import a build, or set the basics by hand. This decides which stats count when items are compared.', () => [importBox(), h('div', { style: 'height:16px' }), buildRows()]],
  ['Loot alerts', 'What should we shout about?', 'The overlay warns you when one of these drops.', alertRows], ['Advisor', 'Connect the advisor', 'Questions go to Claude. You can skip this: comparing, sell warnings and loot alerts work without it.', () => h('div', { class: 'card list' }, keyField())]];
function renderSetup() {
  $('#setup').classList.toggle('on', !S.setupDone); $('#app').classList.toggle('first', !S.setupDone);
  if (S.setupDone) return $('#setup').replaceChildren();
  const [, title, lead, rows] = STEPS[step], ready = step > 0 || Object.values(S.keys).every(Boolean), last = step === STEPS.length - 1;
  $('#setup').replaceChildren(h('div', { class: 'scroll' }, wrap(h('div', { class: 'steps' }, STEPS.map(([t], i) => h('span', { class: i === step ? 'now' : i < step ? 'did' : '' }, t))), h('h2', { style: 'font-size:22px' }, title), h('p', { class: 'lead' }, lead), rows())),
    h('footer', {}, wrap(step ? btn('Back', () => { step--; render(true); }) : h('span'), h('button', { class: 'btn main', disabled: !ready, onclick: async () => { if (last) { await set({ setupDone: true }); go('home'); } else { step++; render(true); } } }, last ? 'Finish setup' : 'Next'))));
}

function render(force) {
  // Redrawing under someone's cursor would throw away what they're typing.
  const typing = document.activeElement?.matches('input:not([type=checkbox]),textarea') && document.activeElement.id !== 'q';
  renderSide(); renderTop(); renderRail();
  if (typing && !force) return;
  const at = Object.fromEntries([...document.querySelectorAll('section')].map((s) => [s.id, s.scrollTop])), st = $('#setup .scroll')?.scrollTop || 0;
  renderSetup(); renderHome(); renderCompare(); renderGear(); renderAlerts(); renderImport(); renderSettings(); if (tab !== 'account' || !typing) renderAccount();
  for (const s of document.querySelectorAll('section')) s.scrollTop = at[s.id];
  if ($('#setup .scroll') && !force) $('#setup .scroll').scrollTop = st;
  $('#talkhint').textContent = S.keys.talk ? `Hold ${S.keys.talk.label} to ask out loud, in game or here` : 'Choose a talk button in Settings';
}

// ---------- conversation ----------
const STARTERS = ['What should I upgrade next?', "How do I get past the boss I'm stuck on?", 'Which currency should I save, and which should I spend?'];
const starters = () => $('#log').replaceChildren(h('h2', { style: 'margin-top:12vh;font-size:24px' }, 'What do you need, Exile?'), h('p', { class: 'lead' }, 'The advisor knows your level, build and saved gear, and looks up current game data.'), h('div', { id: 'starters' }, STARTERS.map((q) => h('button', { class: 'card', onclick: () => ask(q) }, q))));
let current = null;
function onAnswer(d) {
  if (!current || current.q !== d.question || current.done) {
    if ($('#starters')) $('#log').replaceChildren();
    current = { q: d.question, a: h('div', { class: 'a wait' }, 'Looking into it') };
    $('#log').append(h('div', { class: 'q' }, d.question), current.a);
  }
  if (d.error || d.text) { current.a.className = 'a' + (d.error ? ' err' : ''); current.a.textContent = d.error || d.text; }
  current.done = d.done; $('#log').scrollTop = 1e9;
}
async function ask(q) { const r = await por.call('ask', q); if (r?.error && !r.done) onAnswer({ question: q, error: r.error, done: true }); }
$('form.askbar').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) { $('#q').value = ''; ask(q); } };
$('#forget').onclick = () => { por.call('forget'); current = null; starters(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !waiting && S.setupDone) por.call('hide'); });

por.on('state', (s) => { const was = S; S = s; render(); if (was.setupDone !== s.setupDone) go(tab); if (!was.cloudChoice && s.cloudChoice) go('account'); });
por.on('tab', (t) => S && go(t));
por.on('answer', onAnswer);
por.on('bound', (b) => { waiting = null; bindNote = b.clash ? `${b.label} is already used for ${KEYS[b.clash][0].toLowerCase()}. Choose another.` : null; render(true); });
por.call('state').then((s) => { S = s; render(true); starters(); go('home'); });
