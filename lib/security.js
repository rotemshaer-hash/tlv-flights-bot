import { timingSafeEqual } from 'node:crypto';
export function sameSecret(value, expected) {
  if (!value || !expected) return false;
  const a = Buffer.from(value), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const json = (data, status = 200) => Response.json(data, { status, headers: {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
}});
export async function limitedJson(req, limit = 16384) {
  const reader = req.body?.getReader();
  if (!reader) throw new Error('invalid_body');
  const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new Error('body_too_large'); }
    chunks.push(Buffer.from(value));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function privateMessage(update) {
  const m = update?.message;
  return Number.isSafeInteger(update?.update_id) && update.update_id >= 0 &&
    m?.chat?.type === 'private' && Number.isSafeInteger(m.chat.id) && m.chat.id > 0 &&
    m.from?.id === m.chat.id && !m.from?.is_bot && typeof m.text === 'string' && m.text.length <= 4096;
}
export function deliveryEnabled(env) {
  return env.CONTEXT === 'production' && env.BOT_DELIVERY_ENABLED === 'true';
}
