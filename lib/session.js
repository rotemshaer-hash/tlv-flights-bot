// Per-chat conversation state, stored in Netlify Blobs so it survives
// between serverless invocations of the webhook function.
import { getStore } from "@netlify/blobs";

const STORE_NAME = "sessions";

export async function getSession(chatId) {
  const store = getStore(STORE_NAME);
  const raw = await store.get(String(chatId), { type: "json" });
  return raw || { step: "idle", data: {} };
}

export async function setSession(chatId, session) {
  const store = getStore(STORE_NAME);
  await store.setJSON(String(chatId), session);
}

export async function clearSession(chatId) {
  const store = getStore(STORE_NAME);
  await store.delete(String(chatId));
}
