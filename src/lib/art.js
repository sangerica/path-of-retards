'use strict';
// Real item pictures, by item name. They belong to Grinding Gear Games, so they aren't shipped with the app:
// each one is downloaded the first time it's shown and kept on this PC.
const fs = require('fs'), path = require('path');
const { art, cdn } = require('../data/game.json');
const { baseOf } = require('./worth');
const EXPORT = 'https://raw.githubusercontent.com/repoe-fork/poe2/master/data/Art/', GAME = 'https://web.poecdn.com/gen/image/';

const artName = (item) => [item.name, item.base, baseOf(item)].find((n) => n && (art[n] || cdn[n])) || null;
function makeArt(dir, fetchImpl) {
  const busy = new Map();
  return (name) => {
    const url = art[name] ? `${EXPORT}${art[name].split('/').map(encodeURIComponent).join('/')}.webp` : cdn[name] ? GAME + cdn[name] : null;
    if (!url) return Promise.resolve(null);
    const file = path.join(dir, (art[name] || cdn[name]).replace(/[^\w.-]+/g, '_').slice(-150));
    if (!busy.has(file)) busy.set(file, (async () => {
      try { return await fs.promises.readFile(file); } catch { /* not saved yet */ }
      const r = await fetchImpl(url, { signal: AbortSignal.timeout(15000) });
      const b = Buffer.from(await r.arrayBuffer());
      if (!r.ok || !(b.subarray(0, 4).toString('latin1') === 'RIFF' || b[0] === 0x89)) throw new Error(`No picture (${r.status})`);
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(`${file}.tmp`, b); await fs.promises.rename(`${file}.tmp`, file);
      return b;
    })().finally(() => busy.delete(file)));
    return busy.get(file);
  };
}
module.exports = { makeArt, artName, hasArt: (n) => !!(art[n] || cdn[n]) };
