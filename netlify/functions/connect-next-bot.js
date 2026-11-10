import { createHash } from 'node:crypto';
import { runtimeEnv } from '../../lib/runtime-env.js';
import { sameSecret, json } from '../../lib/security.js';
import { NEXT_BOT_USERNAME, nextWebhookSecret } from '../../lib/next-bot.js';

export default async (request, context) => {
  const env = runtimeEnv(context);
  if (request.method !== 'POST' || env.CONTEXT !== 'production') return json({ok:false}, 404);
  const digest = createHash('sha256').update(request.headers.get('x-connect-key') || '').digest('hex');
  if (!sameSecret(digest, '6fdacb8e3d5d5f82538d748ed9b351c64c9adf19979f02d3474204eb5712990e')) return json({ok:false}, 403);
  const token = env.TELEGRAM_BOT_TOKEN_NEXT;
  if (!/^\d+:[\w-]+$/.test(token || '')) return json({error:'missing_token'}, 503);
  const call = async (method, args = {}) => {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(args),
      signal:AbortSignal.timeout(8000)
    });
    const data = await response.json();
    if (!response.ok || !data.ok) throw Error('telegram_request_failed');
    return data.result;
  };
  try {
    const bot = await call('getMe');
    if (bot.username?.toLowerCase() !== NEXT_BOT_USERNAME) return json({error:'unexpected_bot'}, 409);
    const url = new URL('/.netlify/functions/telegram-webhook', env.URL);
    url.searchParams.set('bot', 'next');
    await call('setWebhook', {url:url.href,secret_token:nextWebhookSecret(token),allowed_updates:['message'],max_connections:10});
    const webhook = await call('getWebhookInfo');
    return json({ok:webhook.url===url.href,username:bot.username,webhookUrl:webhook.url});
  } catch {
    return json({error:'telegram_connection_failed'},502);
  }
};
