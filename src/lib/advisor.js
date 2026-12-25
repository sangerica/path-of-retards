'use strict';
const Anthropic = require('@anthropic-ai/sdk').default;

const MODELS = {
  'claude-opus-5-6': 'Claude Opus 5.6 (best answers)',
  'claude-sonnet-5-6': 'Claude Sonnet 5.6 (half the price)',
};
const SITES = ['poe2db.tw', 'poe2wiki.net', 'pathofexile.com'];
const SYSTEM = `You are the advisor inside a Path of Exile 2 overlay. The player is in the game right now and reads your answer over it, or hears it spoken.

Answer first, then at most three short supporting sentences. Use plain sentences, no headings or tables. Go longer only when asked to.
This is Path of Exile 2, not the first game: they share names but differ in mechanics, items and numbers. Patches change numbers often, so search before you state a specific value, drop source, recipe or patch detail, and say so when you could not confirm it.
Questions may come from speech recognition. Read misheard game terms as the likeliest PoE2 term.
Each question carries a <game_state> block written by the app: level, zone, build focus, saved worn gear and the last comparison. Use what is relevant and leave the rest unmentioned. The app's score is a rough weighted sum, so disagree with it when the build calls for it.`;

const SPOKEN = '\n\n(Asked by voice. Your answer is read aloud mid-fight, so talk like a person: two or three short sentences, no lists, symbols, links or markdown, in the language the question was asked in.)';

function describe(item) {
  const p = item.props;
  const line = [p.dps && `${p.dps} DPS (${p.physDps} phys, ${p.eleDps} ele)`, p.armour && `${p.armour} armour`, p.evasion && `${p.evasion} evasion`, p.es && `${p.es} ES`].filter(Boolean).join(', ');
  return `${item.name} [${item.rarity} ${item.itemClass}, ${item.base}${line ? ', ' + line : ''}]: ${item.mods.map((m) => m.text).join('; ') || 'no modifiers'}`;
}

const KEY_STATS = ['CombinedDPS', 'AverageDamage', 'Life', 'EnergyShield', 'Mana', 'Spirit', 'TotalEHP', 'Armour', 'Evasion', 'CritChance', 'PhysicalMaximumHitTaken', 'FireMaximumHitTaken', 'ColdMaximumHitTaken', 'LightningMaximumHitTaken', 'ChaosMaximumHitTaken'];
function gameState({ profile, zone, gear, lastCompare, build, worth }) {
  const out = [`Level: ${profile.level > 1 ? profile.level : 'unknown'}`, `Build focus: ${profile.damage} damage, ${profile.defence} defence`];
  if (profile.build) out.push(`Build notes from the player: ${profile.build}`);
  if (zone) out.push(`Zone: ${worth?.place || zone.id} (area level ${zone.level}, ${worth?.act ? `act ${worth.act}` : 'endgame'})`);
  if (worth) {
    if (worth.bosses.length) out.push(`Bosses in this zone: ${worth.bosses.map((b) => b.name + (b.reward ? ` (drops ${b.reward})` : '')).join('; ')}`);
    out.push(`Drops the app suggests picking up now: ${worth.picks.filter((p) => !p.off).slice(0, 10).map((p) => p.name).join(', ')}`);
  }
  if (build) {
    out.push(`Imported from Path of Building: ${[build.ascendancy, build.className].filter(Boolean).join(' ')}, ${build.passives} passives`);
    out.push(`Skills: ${build.skills.map((x) => `${x.main ? '(main) ' : ''}${x.name}${x.supports.length ? ` [${x.supports.join(', ')}]` : ''}`).join('; ')}`);
    out.push(`Path of Building results: ${KEY_STATS.filter((k) => build.stats[k]).map((k) => `${k} ${Math.round(build.stats[k])}`).join(', ')}`);
  }
  const res = Object.entries(profile.resists || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k} ${v}%`);
  if (res.length) out.push(`Resistances: ${res.join(', ')}`);
  for (const [slot, item] of Object.entries(gear)) if (item) out.push(`Worn ${slot}: ${describe(item)}`);
  if (lastCompare) out.push(`Last comparison, item 1: ${describe(lastCompare.a)}`, `Last comparison, item 2: ${describe(lastCompare.b)}`);
  return `<game_state>\n${out.join('\n')}\n</game_state>`;
}

// history holds plain text turns only, so nothing in it is tied to a model or a container.
async function ask({ apiKey, model, question, state, history = [], onText = () => {}, client, spoken = false }) {
  client ||= new Anthropic({ apiKey, timeout: 120_000 });
  const messages = [...history.slice(-12), { role: 'user', content: `${gameState(state)}\n\n${question}${spoken ? SPOKEN : ''}` }];
  let search = { type: 'web_search_20260318', name: 'web_search', max_uses: 3, allowed_domains: SITES };
  let container, text = '';
  for (let turn = 0; turn < 4; turn++) {
    let msg;
    try {
      const stream = client.beta.messages.stream({
        model, max_tokens: 16000, system: SYSTEM, tools: [search], messages,
        output_config: { effort: 'low' }, // someone is waiting mid-fight
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        ...(container ? { container } : {}),
      });
      stream.on('text', (d) => { text += d; onText(text); });
      msg = await stream.finalMessage();
    } catch (e) {
      // A site can refuse the search crawler, which rejects the whole request. Search everywhere instead.
      if (e instanceof Anthropic.BadRequestError && /domain/i.test(e.message) && search.allowed_domains) {
        const { allowed_domains, ...open } = search; search = open; continue;
      }
      throw e;
    }
    if (msg.container) container = msg.container.id;
    if (msg.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: msg.content }); continue; }
    if (msg.stop_reason === 'refusal') throw new Error("The AI declined that question. Try asking it another way.");
    text = text.trim();
    if (!text) throw new Error('The AI sent back an empty answer. Ask again.');
    return text;
  }
  if (text.trim()) return text.trim();
  throw new Error('That search took too long. Try a narrower question.');
}

function explainError(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'Your Claude API key was rejected. Check it in Settings.';
  if (e instanceof Anthropic.PermissionDeniedError) return "Your API key isn't allowed to use this model. Pick another in Settings.";
  if (e instanceof Anthropic.RateLimitError) return 'Too many questions at once. Wait a moment and ask again.';
  if (e instanceof Anthropic.APIConnectionError) return "Can't reach the AI. Check your internet connection.";
  if (e instanceof Anthropic.APIError) return /credit/i.test(e.message) ? 'Your Claude API account is out of credit. Top it up in the Claude Console.' : `The AI service returned an error (${e.status}). Try again.`;
  return e.message;
}

module.exports = { ask, explainError, gameState, MODELS };
