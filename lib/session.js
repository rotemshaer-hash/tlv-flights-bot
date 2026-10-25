import { getStore, getDeployStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
// Keep the existing production session store; isolate non-production deploys.
const store = (name) => process.env.CONTEXT && process.env.CONTEXT !== 'production'
  ? getDeployStore({ name, consistency: 'strong' }) : getStore({ name, consistency: 'strong' });
export async function getSession(chatId) {
  return await store('sessions').get(String(chatId), { type: 'json' }) || { step: 'idle', data: {} };
}
export async function setSession(chatId, session) { await store('sessions').setJSON(String(chatId), session); }
export async function clearSession(chatId) { await store('sessions').delete(String(chatId)); }
// Independent query documents, no counters or shared read-modify-write list.
export async function saveSearch(chatId, data) {
  const id = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);
  await store('saved-searches').setJSON(`${chatId}/${id}`, { id, data, savedAt: Date.now() });
}
export async function listSearches(chatId) {
  const s = store('saved-searches');
  const { blobs } = await s.list({ prefix: `${chatId}/` });
  const values = await Promise.all(blobs.map(b => s.get(b.key, { type: 'json' })));
  return values.filter(Boolean).sort((a, b) => b.savedAt - a.savedAt).slice(0, 10);
}
export async function deleteSearches(chatId) {
  const s = store('saved-searches');
  const { blobs } = await s.list({ prefix: `${chatId}/` });
  for (const b of blobs) await s.delete(b.key);
}
