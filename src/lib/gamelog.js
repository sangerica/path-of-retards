'use strict';
const fs = require('fs');
const path = require('path');

// Client.txt is the game's own log. It gives the zone and the character level, never loot.
function parseLogLine(line) {
  let m;
  if ((m = line.match(/Generating level (\d+) area "([^"]+)"/)))
    return { type: 'area', level: +m[1], id: m[2], safe: /town|hideout/i.test(m[2]) };
  if ((m = line.match(/\] : (\S+) \(([^)]+)\) is now level (\d+)$/)))
    return { type: 'level', name: m[1], ascendancy: m[2], level: +m[3] };
  return null;
}

function findLog() {
  const tails = [
    'Program Files (x86)/Steam/steamapps/common/Path of Exile 2', 'SteamLibrary/steamapps/common/Path of Exile 2',
    'Steam/steamapps/common/Path of Exile 2', 'Games/Steam/steamapps/common/Path of Exile 2',
    'Program Files (x86)/Grinding Gear Games/Path of Exile 2', 'Program Files/Epic Games/PathOfExile2',
  ];
  for (const drive of 'CDEFGH') for (const t of tails) {
    const f = path.join(`${drive}:/`, t, 'logs/Client.txt');
    try { if (fs.existsSync(f)) return f; } catch { /* drive not ready */ }
  }
  return '';
}

function watchLog(file, onEvent, interval = 1000) {
  let pos = -1, rest = '';
  const read = (from, to) => {
    const fd = fs.openSync(file, 'r');
    try { const b = Buffer.alloc(to - from); fs.readSync(fd, b, 0, b.length, from); return b; } finally { fs.closeSync(fd); }
  };
  const tick = () => {
    try {
      const { size } = fs.statSync(file);
      if (pos < 0) { // catch up: only the latest zone and level matter
        const last = {};
        for (const l of read(Math.max(0, size - 2_000_000), size).toString('utf8').split(/\r?\n/)) {
          const e = parseLogLine(l); if (e) last[e.type] = e;
        }
        pos = size; Object.values(last).forEach(onEvent); return;
      }
      if (size < pos) { pos = 0; rest = ''; }
      if (size === pos) return;
      const lines = (rest + read(pos, size).toString('utf8')).split(/\r?\n/);
      pos = size; rest = lines.pop();
      for (const l of lines) { const e = parseLogLine(l); if (e) onEvent(e); }
    } catch { /* game not running or log rotated; try again next tick */ }
  };
  tick();
  const t = setInterval(tick, interval);
  return () => clearInterval(t);
}

module.exports = { parseLogLine, watchLog, findLog };
