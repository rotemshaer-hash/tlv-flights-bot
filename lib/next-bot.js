import { createHmac } from 'node:crypto';

export const NEXT_BOT_USERNAME = 'rsfootballhighlights_bot';
export const nextWebhookSecret = token => createHmac('sha256', token)
  .update('rs-football-telegram-webhook-v1').digest('hex');

export function activeBotEnv(env) {
  const token = env.TELEGRAM_BOT_TOKEN_NEXT;
  if (!token) return env;
  return {...env, TELEGRAM_BOT_TOKEN:token, WEBHOOK_SECRET:nextWebhookSecret(token), NEXT_BOT_ACTIVE:true};
}
