import { handleUpdate } from "../../lib/bot.js";

export default async (req) => {
  if (req.method !== "POST") {
    return new Response("OK", { status: 200 });
  }

  const secret = req.headers.get("x-telegram-bot-api-secret-token");
  if (!process.env.WEBHOOK_SECRET || !process.env.TELEGRAM_BOT_TOKEN || secret !== process.env.WEBHOOK_SECRET) {
    return new Response("forbidden", { status: 403 });
  }

  let update;
  try {
    update = await req.json();
  } catch {
    return new Response("bad request", { status: 400 });
  }

  try {
    await handleUpdate(update, process.env);
  } catch (err) {
    console.error("handleUpdate failed", err);
  }

  return new Response("ok", { status: 200 });
};
