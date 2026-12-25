// Shared by the main process (writes the filter) and the HUD (looks for its colours on screen).
// The game never tells other programs what dropped. So the filter paints watched items in colours
// nothing else in the game uses, and the HUD looks for those colours.
(function (root) {
  const TIERS = {
    jackpot: { label: 'Jackpot drop', rgb: [255, 0, 168], effect: 'Pink', sound: 6,
      bases: ['Mirror of Kalandra', 'Divine Orb', "Perfect Jeweller's Orb", "Hinekora's Lock", 'Fracturing Orb'] },
    unique: { label: 'Unique drop', rgb: [0, 232, 190], effect: 'Cyan', sound: 3, rarity: 'Unique' },
    currency: { label: 'Valuable currency', rgb: [124, 40, 255], effect: 'Purple', sound: 2, bases: ['Chaos Orb', 'Orb of Annulment'] },
    level: { label: 'Useful at your level', rgb: [168, 255, 0], effect: 'Green', sound: 4, staged: true },
    custom: { label: 'Item on your list', rgb: [255, 238, 0], effect: 'Yellow', sound: 1, bases: [] },
  };
  const START = '# >>> Path of Retards loot alerts', END = '# <<< Path of Retards loot alerts';

  const quote = (list) => list.map((b) => `"${b.replace(/["\r\n]/g, '').trim()}"`).join(' ');
  // `stages` come from worth.js: what matters in each stretch of area levels.
  function buildBlock(enabled, customBases, stages = []) {
    const out = [START, '# Made by the app. Turn alerts on or off there, not here.'];
    const look = (t) => out.push('\tSetFontSize 45', '\tSetTextColor 0 0 0 255', `\tSetBackgroundColor ${t.rgb.join(' ')} 255`, '\tSetBorderColor 0 0 0 255',
      `\tPlayAlertSound ${t.sound} 300`, `\tPlayEffect ${t.effect}`, `\tMinimapIcon 0 ${t.effect} Star`);
    for (const [id, t] of Object.entries(TIERS)) {
      if (!enabled[id]) continue;
      if (t.staged) {
        for (const r of stages) {
          out.push('', `Show # ${t.label}`, `\tAreaLevel >= ${r.from}`, `\tAreaLevel <= ${r.to}`);
          if (r.rarity) out.push(`\tRarity ${r.rarity}`);
          if (r.gem) out.push(`\tGemLevel >= ${r.gem[1]}`, `\tBaseType "${r.gem[0]}"`);
          else if (r.cls) out.push(`\tClass "${r.cls}"`); else out.push(`\tBaseType == ${quote(r.bases)}`);
          look(t);
        }
        continue;
      }
      const bases = (id === 'custom' ? customBases || [] : t.bases || []).map((b) => b.replace(/["\r\n]/g, '').trim()).filter(Boolean);
      if (!t.rarity && !bases.length) continue;
      out.push('', `Show # ${t.label}`);
      if (t.rarity) out.push(`\tRarity ${t.rarity}`);
      else out.push(`\tBaseType == ${quote(bases)}`);
      look(t);
    }
    out.push('', END, '');
    return out.join('\r\n');
  }
  // The first matching block wins, so ours goes on top of whatever filter the player already uses.
  function mergeFilter(existing, block) {
    const i = existing.indexOf(START), j = existing.indexOf(END);
    const rest = i >= 0 && j > i ? existing.slice(0, i) + existing.slice(j + END.length).replace(/^[\r\n]+/, '') : existing;
    return block + rest;
  }

  // px: RGBA bytes. A label is a wide patch of one colour with dark letters punched out of it.
  function detectTiers(px, w, h, tol = 16) {
    const found = {};
    for (const [id, t] of Object.entries(TIERS)) {
      const [r, g, b] = t.rgb;
      let streak = 0, streakX = 0, miss = 0;
      for (let y = 0; y < h && !found[id]; y += 2) {
        let hit = 0, start = -1, last = -99, bestHit = 0, bestX = 0;
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (Math.abs(px[i] - r) > tol || Math.abs(px[i + 1] - g) > tol || Math.abs(px[i + 2] - b) > tol) continue;
          if (x - last > 14) { hit = 0; start = x; }
          hit++; last = x;
          if (hit > bestHit) { bestHit = hit; bestX = start; }
        }
        if (bestHit >= 24 && (streak === 0 || Math.abs(bestX - streakX) < 30)) {
          streak++; streakX = bestX; miss = 0;
          if (streak >= 4) found[id] = { x: bestX, y };
        } else if (++miss > 1) streak = 0;
      }
    }
    return found;
  }

  // One alert per drop: a tier must be off screen for `quiet` ms before it can alert again.
  function makeAlerter(quiet = 8000) {
    const seen = {};
    return (found, now) => Object.keys(found).filter((id) => {
      const fresh = !seen[id] || now - seen[id] > quiet;
      seen[id] = now;
      return fresh;
    });
  }
  const api = { TIERS, buildBlock, mergeFilter, detectTiers, makeAlerter };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Loot = api;
})(typeof self !== 'undefined' ? self : this);
