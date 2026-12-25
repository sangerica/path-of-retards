# Account server

A Cloudflare Worker with a D1 database. It keeps one saved copy of each player's build and settings so they can sign in on another PC.

The app turns the password into a slow hash (scrypt) before anything is sent. The server hashes that again with a secret only it knows, and stores the result. Session tokens and recovery codes are stored as hashes too. No email address is collected.

## Put it online

You need a free Cloudflare account.

```bash
npm install
```
```bash
npx wrangler login
```
```bash
npx wrangler d1 create path-of-retards
```

Copy the `database_id` it prints into `wrangler.jsonc`, then set the server's secret. Use at least 32 random characters, and never change it afterwards, because every password depends on it.

```bash
openssl rand -hex 32 | npx wrangler secret put PEPPER
```
```bash
npm run deploy
```

Put the address it prints into `accountServer` in the app's `package.json` and release a new version.

## Test

```bash
npm test
```

This runs the real Worker in Cloudflare's local runtime with a throwaway database.
