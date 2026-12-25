// Accounts for the overlay: sign up, sign in, and keep one copy of the player's build and settings.
//
// Passwords never reach this server. The app runs scrypt on the password and sends the 32-byte result
// ("authKey"). We store only HMAC(pepper, salt + authKey), so a stolen database is no use without the PEPPER
// secret, and still costs a full scrypt run per guess with it. That also keeps us inside Workers CPU limits.
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const SESSION_DAYS = 90, MAX_BODY = 512 * 1024;
const now = () => Math.floor(Date.now() / 1000);

class Fail extends Error { constructor(status, message) { super(message); this.status = status; } }
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

async function hmac(env, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(env.PEPPER), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
function same(a, b) { // both are fixed-length hex digests
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function limit(env, key, max, seconds) {
  const t = now(), k = await hmac(env, 'limit:' + key); // no raw IP addresses at rest
  const row = await env.DB.prepare(`INSERT INTO attempts (key, count, reset_at) VALUES (?1, 1, ?2)
    ON CONFLICT(key) DO UPDATE SET count = CASE WHEN reset_at <= ?3 THEN 1 ELSE count + 1 END, reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END
    RETURNING count`).bind(k, t + seconds, t).first();
  if (row.count > max) throw new Fail(429, 'Too many tries. Wait a few minutes and try again.');
}

async function body(req) {
  const reader = req.body?.getReader();
  if (!reader) throw new Fail(400, 'Nothing was sent.');
  const parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.length; if (size > MAX_BODY) throw new Fail(413, 'That is too much data to sync.');
    parts.push(value);
  }
  try { const v = JSON.parse(await new Blob(parts).text()); if (v && typeof v === 'object') return v; } catch { /* handled below */ }
  throw new Fail(400, 'That request could not be read.');
}
const nameOf = (b) => { const n = String(b.name ?? '').trim(); if (!/^[A-Za-z0-9_-]{3,24}$/.test(n)) throw new Fail(400, 'Names are 3 to 24 letters, numbers, dashes or underscores.'); return n; };
const keyOf = (b) => { if (!/^[0-9a-f]{64}$/.test(b.authKey ?? '')) throw new Fail(400, 'That request could not be read.'); return b.authKey; };
const newRecovery = () => random(12).toUpperCase().match(/.{6}/g).join('-');
const cleanRecovery = (s) => String(s ?? '').toUpperCase().replace(/[^0-9A-F]/g, '');

async function openSession(env, userId) {
  const token = random(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, now() + SESSION_DAYS * 86400).run();
  return token;
}
async function whoIs(req, env) {
  const m = (req.headers.get('authorization') || '').match(/^Bearer ([0-9a-f]{64})$/);
  const row = m && await env.DB.prepare('SELECT u.id, u.name, u.data, u.rev, s.token_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').bind(await sha256(m[1]), now()).first();
  if (!row) throw new Fail(401, 'Sign in again.');
  return row;
}

const routes = {
  'POST /v1/register': async (req, env, ip) => {
    const b = await body(req), name = nameOf(b), authKey = keyOf(b);
    await limit(env, `register:${ip}`, 10, 3600);
    const id = crypto.randomUUID(), salt = random(16), recovery = newRecovery();
    const r = await env.DB.prepare('INSERT INTO users (id, name, name_key, salt, pass_hash, recovery_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(name_key) DO NOTHING')
      .bind(id, name, name.toLowerCase(), salt, await hmac(env, `pass:${salt}:${authKey}`), await hmac(env, `recovery:${salt}:${cleanRecovery(recovery)}`), now()).run();
    if (!r.meta.changes) throw new Fail(409, 'That name is taken.');
    return json({ name, token: await openSession(env, id), recovery }, 201);
  },
  'POST /v1/login': async (req, env, ip) => {
    const b = await body(req), name = nameOf(b), authKey = keyOf(b);
    await limit(env, `login-ip:${ip}`, 40, 900); await limit(env, `login:${ip}:${name.toLowerCase()}`, 10, 900);
    const u = await env.DB.prepare('SELECT id, name, salt, pass_hash FROM users WHERE name_key = ?').bind(name.toLowerCase()).first();
    const got = await hmac(env, `pass:${u?.salt ?? 'none'}:${authKey}`);
    if (!u || !same(got, u.pass_hash)) throw new Fail(401, 'That name and password do not match.');
    return json({ name: u.name, token: await openSession(env, u.id) });
  },
  'POST /v1/recover': async (req, env, ip) => {
    const b = await body(req), name = nameOf(b), authKey = keyOf(b);
    await limit(env, `recover:${ip}`, 10, 3600);
    const u = await env.DB.prepare('SELECT id, name, salt, recovery_hash FROM users WHERE name_key = ?').bind(name.toLowerCase()).first();
    const got = await hmac(env, `recovery:${u?.salt ?? 'none'}:${cleanRecovery(b.recovery)}`);
    if (!u || !same(got, u.recovery_hash)) throw new Fail(401, 'That name and recovery code do not match.');
    const salt = random(16), recovery = newRecovery();
    const [used] = await env.DB.batch([
      env.DB.prepare('UPDATE users SET salt = ?, pass_hash = ?, recovery_hash = ? WHERE id = ? AND recovery_hash = ?')
        .bind(salt, await hmac(env, `pass:${salt}:${authKey}`), await hmac(env, `recovery:${salt}:${cleanRecovery(recovery)}`), u.id, u.recovery_hash),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
    ]);
    if (!used.meta.changes) throw new Fail(401, 'That recovery code was already used.');
    return json({ name: u.name, token: await openSession(env, u.id), recovery });
  },
  'POST /v1/logout': async (req, env) => { const u = await whoIs(req, env); await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(u.token_hash).run(); return json({ ok: true }); },
  'GET /v1/data': async (req, env) => { const u = await whoIs(req, env); return json({ name: u.name, rev: u.rev, data: u.data ? JSON.parse(u.data) : null }); },
  'PUT /v1/data': async (req, env) => {
    const u = await whoIs(req, env), b = await body(req);
    if (!Number.isInteger(b.rev) || !b.data || typeof b.data !== 'object') throw new Fail(400, 'That request could not be read.');
    await limit(env, `save:${u.id}`, 240, 3600);
    // Only overwrite the copy the app has already seen, so two PCs can't silently undo each other.
    const r = await env.DB.prepare('UPDATE users SET data = ?, rev = rev + 1 WHERE id = ? AND rev = ?').bind(JSON.stringify(b.data), u.id, b.rev).run();
    if (!r.meta.changes) throw new Fail(409, 'Another PC saved newer data.');
    return json({ rev: b.rev + 1 });
  },
  'DELETE /v1/account': async (req, env) => {
    const u = await whoIs(req, env);
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id), env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id)]);
    return json({ ok: true });
  },
  'GET /v1/health': async () => json({ ok: true }),
};

export default {
  async fetch(req, env) {
    try {
      if (!env.PEPPER || env.PEPPER.length < 32) throw new Fail(503, 'Accounts are not set up yet.');
      const route = routes[`${req.method} ${new URL(req.url).pathname}`];
      if (!route) throw new Fail(404, 'Not found.');
      return await route(req, env, req.headers.get('cf-connecting-ip') || 'unknown');
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, e.status);
      console.error(e.stack);
      return json({ error: 'The account server had a problem. Try again.' }, 500);
    }
  },
  async scheduled(_event, env) {
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now()), env.DB.prepare('DELETE FROM attempts WHERE reset_at <= ?').bind(now())]);
  },
};
