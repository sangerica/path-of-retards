// Runs the real Worker, config and migration in Cloudflare's local runtime, with a throwaway database.
import { spawn, execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const cwd = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const bin = path.join(cwd, 'node_modules/wrangler/bin/wrangler.js');
export async function start(port = 18787) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'por-srv-')), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_PROXY: '127.0.0.1,localhost' };
  execFileSync(process.execPath, [bin, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd, env, stdio: 'pipe' });
  const p = spawn(process.execPath, [bin, 'dev', '--local', '--port', port, '--ip', '127.0.0.1', '--persist-to', dir, '--var', 'PEPPER:test-only-pepper-0123456789abcdef0123'], { cwd, env, stdio: 'pipe', detached: true });
  let log = ''; p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    try { if ((await fetch(url + '/v1/health')).ok) break; } catch { /* starting */ }
    if (i > 150) throw new Error('Worker did not start:\n' + log);
    await new Promise((r) => setTimeout(r, 200));
  }
  const rows = (sql) => { const f = fs.readdirSync(dir, { recursive: true }).find((x) => x.endsWith('.sqlite') && !x.includes('metadata')); const db = new DatabaseSync(path.join(dir, f), { readOnly: true }); try { return db.prepare(sql).all(); } finally { db.close(); } };
  return { url, rows, stop: () => { try { process.kill(-p.pid); } catch { /* gone */ } } };
}
