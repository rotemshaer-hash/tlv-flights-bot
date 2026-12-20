// Points the Telegram bot's webhook at the Cloudflare Worker. Run once, by
// hand (the switch-webhook workflow), after the owner approves the move.
// Env: TELEGRAM_BOT_TOKEN, WORKER_URL. The webhook secret is derived from the
// token, as on Netlify, and the Worker already knows its hash.
import { nextWebhookSecret } from '../lib/next-bot.js';
const {TELEGRAM_BOT_TOKEN: token, WORKER_URL} = process.env;
if (!token || !WORKER_URL) throw Error('missing TELEGRAM_BOT_TOKEN or WORKER_URL');
const WEBHOOK_SECRET = nextWebhookSecret(token);
const call = async (method, body = {}) => {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
  const data = await r.json();
  if (!data.ok) throw Error(`${method}: ${data.description}`);
  return data.result;
};
const url = new URL('/.netlify/functions/telegram-webhook', WORKER_URL).href;
const before = await call('getWebhookInfo');
await call('setWebhook', {url, secret_token: WEBHOOK_SECRET, allowed_updates: ['message', 'inline_query'], max_connections: 10});
const after = await call('getWebhookInfo');
console.log(JSON.stringify({before: new URL(before.url || 'https://none.invalid').host, after: new URL(after.url).host, pending: after.pending_update_count}));
