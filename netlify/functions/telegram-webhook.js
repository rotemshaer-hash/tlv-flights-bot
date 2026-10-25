import { authorizeBotUpdate } from '../../lib/private-bot.js';
import { handleUpdate } from '../../lib/bot.js';
import { envValue } from '../../lib/env.js';
export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const token = envValue('TELEGRAM_BOT_TOKEN');
  const secret = envValue('WEBHOOK_SECRET');
  if (!token || !secret) return new Response('Service not configured', { status: 503 });
  if (req.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('Forbidden', { status: 403 });
  let update;
  try { update = await req.json(); } catch { return new Response('Invalid JSON', { status: 400 }); }
  if (!update || !Number.isSafeInteger(update.update_id)) return new Response('Invalid update', { status: 400 });
  try {
    const msg=update.callback_query?.message ?? update.message;
    if (!msg) return new Response('OK');
    if (await authorizeBotUpdate(update, token)) await handleUpdate(update, { TELEGRAM_BOT_TOKEN: token });
  }
  catch { console.error('Telegram update processing failed', { updateId: update.update_id }); return new Response('Temporary failure', { status: 500 }); }
  return new Response('OK');
};
