// Small helpers shared by both windows. Item text comes from the clipboard, so everything goes in as text, never HTML.
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e[k] = v; else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat(3).filter((x) => x != null && x !== false && x !== ''));
  return e;
};
const NS = 'http://www.w3.org/2000/svg';
function svg(href, cls, box) {
  const s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
  s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); if (box) s.setAttribute('viewBox', box);
  u.setAttribute('href', href); s.append(u); return s;
}
const icon = (n) => svg(`../../vendor/icons.svg#${n}`, 'ic');
function tooltip(item) {
  const p = item.props, body = h('div', { class: 'body' });
  const prop = (k, v) => v && body.append(h('div', { class: 'prop' }, k, h('b', {}, String(v))));
  prop('Damage per second', p.dps); prop('Physical', p.dps && p.physDps); prop('Elemental', p.dps && p.eleDps);
  prop('Critical hit chance', p.crit && p.crit + '%'); prop('Attacks per second', p.aps);
  prop('Armour', p.armour); prop('Evasion', p.evasion); prop('Energy shield', p.es); prop('Block chance', p.block && p.block + '%');
  prop('Requires level', item.reqLevel);
  if (item.mods.length || !item.identified) body.append(h('hr'));
  for (const m of item.mods) body.append(h('div', { class: m.kind === 'rune' ? 'mod rune' : 'mod' }, m.text));
  if (!item.identified) body.append(h('div', { class: 'cor' }, 'Unidentified'));
  if (item.corrupted) body.append(h('div', { class: 'cor' }, 'Corrupted'));
  return h('div', { class: `tip r-${item.rarity}` }, h('header', {}, h('div', {}, item.name), item.base !== item.name && h('div', {}, item.base)), body);
}
