import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './start.js';
let s;
before(async () => { s = await start(); }); after(() => s.stop());
const K = (c) => c.repeat(64);
const call = async (method, path, body, token, ip = '1.1.1.1') => {
  const r = await fetch(s.url + path, { method, headers: { 'cf-connecting-ip': ip, ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
test('sign up, sign in, sync, sign out', async () => {
  const a = await call('POST', '/v1/register', { name: 'Zed', authKey: K('a') });
  assert.equal(a.status, 201); assert.match(a.recovery, /^([0-9A-F]{6}-){3}[0-9A-F]{6}$/);
  assert.equal((await call('POST', '/v1/register', { name: 'zED', authKey: K('b') })).status, 409);
  assert.equal((await call('POST', '/v1/login', { name: 'zed', authKey: K('b') })).status, 401);
  assert.equal((await call('POST', '/v1/login', { name: 'nobody', authKey: K('b') })).status, 401);
  const b = await call('POST', '/v1/login', { name: 'zed', authKey: K('a') }); assert.equal(b.name, 'Zed');
  assert.deepEqual(await call('GET', '/v1/data', undefined, b.token), { status: 200, name: 'Zed', rev: 0, data: null });
  assert.equal((await call('PUT', '/v1/data', { rev: 0, data: { x: 1 } }, a.token)).rev, 1);
  assert.equal((await call('PUT', '/v1/data', { rev: 0, data: { x: 2 } }, b.token)).status, 409);
  assert.deepEqual((await call('GET', '/v1/data', undefined, b.token)).data, { x: 1 });
  await call('POST', '/v1/logout', undefined, b.token);
  assert.equal((await call('GET', '/v1/data', undefined, b.token)).status, 401); assert.equal((await call('GET', '/v1/data', undefined, a.token)).status, 200);
});
test('one player cannot see another, and bad tokens fail', async () => {
  const a = await call('POST', '/v1/register', { name: 'alice', authKey: K('a') }), b = await call('POST', '/v1/register', { name: 'bob', authKey: K('b') });
  await call('PUT', '/v1/data', { rev: 0, data: { secret: 'a' } }, a.token);
  assert.equal((await call('GET', '/v1/data', undefined, b.token)).data, null);
  for (const t of [undefined, K('0'), "' OR 1=1 --"]) assert.equal((await call('GET', '/v1/data', undefined, t)).status, 401);
});
test('recovery replaces the password, ends old sessions and works once', async () => {
  const a = await call('POST', '/v1/register', { name: 'lost', authKey: K('a') });
  assert.equal((await call('POST', '/v1/recover', { name: 'lost', authKey: K('c'), recovery: 'AAAAAA-AAAAAA-AAAAAA-AAAAAA' })).status, 401);
  const r = await call('POST', '/v1/recover', { name: 'lost', authKey: K('c'), recovery: a.recovery.toLowerCase() }); assert.equal(r.status, 200); assert.notEqual(r.recovery, a.recovery);
  assert.equal((await call('GET', '/v1/data', undefined, a.token)).status, 401);
  assert.equal((await call('POST', '/v1/login', { name: 'lost', authKey: K('a') })).status, 401); assert.equal((await call('POST', '/v1/login', { name: 'lost', authKey: K('c') })).status, 200);
  assert.equal((await call('POST', '/v1/recover', { name: 'lost', authKey: K('d'), recovery: a.recovery })).status, 401);
});
test('guessing is slowed down per address', async () => {
  await call('POST', '/v1/register', { name: 'target', authKey: K('a') }, undefined, '2.2.2.2');
  let last; for (let i = 0; i < 11; i++) last = await call('POST', '/v1/login', { name: 'target', authKey: K('f') }, undefined, '6.6.6.6');
  assert.equal(last.status, 429);
  assert.equal((await call('POST', '/v1/login', { name: 'target', authKey: K('a') }, undefined, '2.2.2.2')).status, 200);
});
test('bad input is refused and nothing readable is stored', async () => {
  assert.equal((await call('POST', '/v1/register', { name: 'x', authKey: K('a') }, undefined, '3.3.3.3')).status, 400);
  assert.equal((await call('POST', '/v1/register', { name: 'plain', authKey: 'password1' }, undefined, '3.3.3.3')).status, 400);
  assert.equal((await call('POST', '/v1/login', '{nope', undefined, '3.3.3.3')).status, 400);
  const a = await call('POST', '/v1/register', { name: 'big', authKey: K('9') }, undefined, '3.3.3.3');
  assert.equal((await call('PUT', '/v1/data', { rev: 0, data: { x: 'y'.repeat(600000) } }, a.token)).status, 413);
  const dump = JSON.stringify([s.rows('SELECT * FROM users'), s.rows('SELECT * FROM sessions'), s.rows('SELECT * FROM attempts')]);
  for (const secret of [K('9'), a.token, a.recovery, '3.3.3.3']) assert.ok(!dump.includes(secret));
});
test('deleting an account removes everything', async () => {
  const a = await call('POST', '/v1/register', { name: 'gone', authKey: K('a') }, undefined, '4.4.4.4');
  assert.equal((await call('DELETE', '/v1/account', undefined, a.token)).status, 200);
  assert.equal((await call('GET', '/v1/data', undefined, a.token)).status, 401);
  assert.equal(s.rows("SELECT count(*) n FROM users WHERE name = 'gone'")[0].n, 0);
});
