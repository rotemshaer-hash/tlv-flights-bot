// Per-chat conversation state, stored in Netlify Blobs so it survives
// between serverless invocations of the webhook function.
//
// "strong" consistency is required here, not optional: the default
// (eventual) caused a real, reproducible bug where a session written by
// one message (e.g. destination -> departDate) wasn't yet visible to the
// very next message's read a few seconds later, making the bot respond
// as if still on the previous step.
import { getStore } from "@netlify/blobs";

function store() {
  return getStore({ name: "sessions", consistency: "strong" });
}

export async function getSession(chatId) {
  const raw = await store().get(String(chatId), { type: "json" });
  return raw || { step: "idle", data: {} };
}

export async function setSession(chatId, session) {
  await store().setJSON(String(chatId), session);
}

export async function clearSession(chatId) {
  await store().delete(String(chatId));
}
