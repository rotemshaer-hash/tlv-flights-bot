// One collection run on GitHub Actions: load the bot's database (PGlite,
// stored in the Worker's KV between runs), check every source, post to the
// channel, then hand the Worker the lists and pages it serves.
// Env: TELEGRAM_BOT_TOKEN, WORKER_URL, YOUTUBE_API_KEY, SITE_URL.
import { readFile, readdir } from 'node:fs/promises';
import { createHash, createHmac } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { runChannel, CHANNEL } from '../lib/channel-run.js';
import { snapshotEntries, changedEntries, rememberEntries } from '../lib/snapshot.js';
import { nextWebhookSecret } from '../lib/next-bot.js';

const {TELEGRAM_BOT_TOKEN: token, WORKER_URL} = process.env;
if (!token || !WORKER_URL) throw Error('missing TELEGRAM_BOT_TOKEN or WORKER_URL');
// Both secrets come from the bot token, so GitHub needs no others. The
// webhook's is the one Telegram has been sending since the Netlify days.
const INGEST_SECRET = createHmac('sha256', token).update('rs-football-ingest-v1').digest('hex');
const sha256 = s => createHash('sha256').update(s).digest('hex');
const worker = (path, init = {}) => fetch(new URL(path, WORKER_URL), {...init,
  headers: {authorization: `Bearer ${INGEST_SECRET}`, ...(init.headers || {})}, signal: AbortSignal.timeout(60000)});

async function loadDatabase() {
  let res = await worker('/internal/state');
  if (res.status === 403 && (await res.clone().json()).error === 'unclaimed') {
    const claim = await worker('/internal/claim', {method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({ingest: sha256(INGEST_SECRET), webhook: sha256(nextWebhookSecret(token))})});
    if (!claim.ok) throw Error(`claim_http_${claim.status}`);
    res = await worker('/internal/state');
  }
  if (res.status === 404) return {db: new PGlite(), fresh: true};
  if (!res.ok) throw Error(`state_http_${res.status}`);
  return {db: new PGlite({loadDataDir: new Blob([await res.arrayBuffer()])}), fresh: false};
}

async function migrate(db) {
  await db.exec('CREATE TABLE IF NOT EXISTS football_applied_migrations (name TEXT PRIMARY KEY)');
  const done = new Set((await db.query('SELECT name FROM football_applied_migrations')).rows.map(r => r.name));
  const dir = new URL('../netlify/database/migrations/', import.meta.url);
  for (const name of (await readdir(dir)).filter(n => n.endsWith('.sql')).sort()) {
    if (done.has(name)) continue;
    await db.exec(await readFile(new URL(name, dir), 'utf8'));
    await db.query('INSERT INTO football_applied_migrations (name) VALUES ($1)', [name]);
  }
}

const started = Date.now();
const {db, fresh} = await loadDatabase();
await db.waitReady;
await migrate(db);
const pool = {query: (sql, params) => db.query(sql, params), connect: async () => ({query: (sql, params) => db.query(sql, params), release() {}})};
if (fresh) {
  // A new database must not post and pin a second "Choose a league" message:
  // the channel already has one pinned.
  await db.query('INSERT INTO football_channel_navigation (channel, pinned) VALUES ($1, TRUE) ON CONFLICT DO NOTHING', [CHANNEL]);
}

const {report, sources} = await runChannel({pool, token, site: WORKER_URL});
const entries = await changedEntries(pool, await snapshotEntries(pool, sources));
for (let i = 0; i < entries.length; i += 40) {
  const batch = entries.slice(i, i + 40);
  const res = await worker('/internal/kv', {method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({puts: batch.map(({key, value}) => ({key, value}))})});
  if (!res.ok) throw Error(`kv_http_${res.status}: ${await res.text()}`);
  await rememberEntries(pool, batch);
}
const state = await db.dumpDataDir('gzip');
const saved = await worker('/internal/state', {method: 'PUT', body: await state.arrayBuffer()});
if (!saved.ok) throw Error(`state_save_http_${saved.status}`);
console.log('collect', JSON.stringify({...report, fresh, kvWritten: entries.length, stateBytes: state.size, seconds: Math.round((Date.now() - started) / 1000)}));
await db.close();
