import { createHmac } from 'node:crypto';

export const NEXT_BOT_USERNAME = 'rsfootballhighlights_bot';
export const nextWebhookSecret = token => createHmac('sha256', token)
  .update('rs-football-telegram-webhook-v1').digest('hex');
