'use strict';
const { scrypt } = require('crypto');
const { promisify } = require('util');

// The password stays on this PC. The server only ever sees this slow hash of it.
const authKey = async (name, password) => (await promisify(scrypt)(password.normalize('NFKC'), `path-of-retards:v1:${name.trim().toLowerCase()}`, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })).toString('hex');

class AccountError extends Error { constructor(m, status) { super(m); this.status = status; } }
function makeAccount(base, fetchImpl = fetch) {
  const call = async (method, path, { body, token } = {}) => {
    if (!base) throw new AccountError("Accounts aren't switched on in this build yet.", 0);
    let r;
    try { r = await fetchImpl(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) }); }
    catch { throw new AccountError("Can't reach the account server. Check your connection.", 0); }
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new AccountError(out.error || 'The account server had a problem. Try again.', r.status);
    return out;
  };
  const check = (name, password) => {
    if (!/^[A-Za-z0-9_-]{3,24}$/.test(name.trim())) throw new AccountError('Names are 3 to 24 letters, numbers, dashes or underscores.');
    if (password.length < 10) throw new AccountError('Use at least 10 characters for your password.');
  };
  return {
    register: async (name, password) => { check(name, password); return call('POST', '/v1/register', { body: { name: name.trim(), authKey: await authKey(name, password) } }); },
    login: async (name, password) => { check(name, password); return call('POST', '/v1/login', { body: { name: name.trim(), authKey: await authKey(name, password) } }); },
    recover: async (name, password, recovery) => { check(name, password); return call('POST', '/v1/recover', { body: { name: name.trim(), recovery, authKey: await authKey(name, password) } }); },
    logout: (token) => call('POST', '/v1/logout', { token }),
    pull: (token) => call('GET', '/v1/data', { token }),
    push: (token, rev, data) => call('PUT', '/v1/data', { token, body: { rev, data } }),
    remove: (token) => call('DELETE', '/v1/account', { token }),
  };
}
module.exports = { makeAccount };
