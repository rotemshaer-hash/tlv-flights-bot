#!/usr/bin/env node
// Drive the football-highlights Telegram bot without Telegram.
//
//   chat <msg> [<msg> ...] [--live] [--bad-secret]
//       Runs the REAL webhook handler (netlify/functions/telegram-webhook.js)
//       in-process, one Telegram update per <msg>, and prints what the bot
//       would have sent back. Outbound Telegram calls are captured, never
//       sent. YouTube feeds come from ./fixtures (real titles, fake video
//       ids) unless --live, which fetches the real feeds - only works where
//       youtube.com is reachable (not in the Claude Code sandbox).
//   remote-status
//       GETs the DEPLOYED feeds-status endpoint: real YouTube data, as the
//       production server sees it.
//   remote-webhook <msg>
//       POSTs one update to the DEPLOYED webhook (needs WEBHOOK_SECRET env).
//       Only proves the handler accepted it (HTTP 200) - the reply goes to a
//       fake chat id, so Telegram drops it and nothing is visible here.
//
// Env: BOT_URL (default https://tlv-flights-bot.netlify.app).
// Exit code: 0 ok, 1 something failed (non-200, no reply, feed not ok).

import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const UNIT = path.resolve(HERE, "../../..");
const BOT_URL = (process.env.BOT_URL || "https://tlv-flights-bot.netlify.app").replace(/\/$/, "");
const FAKE_CHAT_ID = 424242;

const [cmd, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith("--")));
const args = rest.filter((a) => !a.startsWith("--"));

function update(text) {
  return { update_id: Date.now(), message: { message_id: 1, chat: { id: FAKE_CHAT_ID, type: "private" }, text } };
}

function printBotMessage(body) {
  const preview = body.disable_web_page_preview === false ? "  [link preview ON]" : "";
  console.log(`🤖 ${String(body.text).replace(/\n/g, "\n   ")}${preview}`);
  const kb = body.reply_markup?.keyboard;
  if (kb) console.log(`   [keyboard: ${kb.map((row) => row.map((b) => b.text).join(" | ")).join(" / ")}]`);
}

async function chat() {
  if (!args.length) throw new Error('usage: driver.mjs chat "/start" "איטליה" [--live] [--bad-secret]');
  const live = flags.has("--live");
  process.env.TELEGRAM_BOT_TOKEN = "driver-token";
  process.env.WEBHOOK_SECRET = "driver-secret";

  const { LEAGUES } = await import(pathToFileURL(path.join(UNIT, "lib/leagues.js")));
  const realFetch = globalThis.fetch;
  let sent = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.startsWith("https://api.telegram.org/")) {
      sent.push({ method: url.split("/").pop(), body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
    }
    if (url.startsWith("https://www.youtube.com/feeds/")) {
      if (live) return realFetch(input, init);
      const league = LEAGUES.find((l) => l.channelId === new URL(url).searchParams.get("channel_id"));
      if (!league) return new Response("unknown channel", { status: 404 });
      return new Response(readFileSync(path.join(HERE, "fixtures", `${league.key}.xml`), "utf8"), { status: 200 });
    }
    throw new Error(`driver: unexpected outbound fetch ${url}`);
  };

  const { default: webhook } = await import(pathToFileURL(path.join(UNIT, "netlify/functions/telegram-webhook.js")));
  let failed = false;
  for (const text of args) {
    sent = [];
    const req = new Request("http://local/.netlify/functions/telegram-webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": flags.has("--bad-secret") ? "wrong" : "driver-secret",
      },
      body: JSON.stringify(update(text)),
    });
    const res = await webhook(req);
    console.log(`\n👤 > ${text}    (webhook HTTP ${res.status}, feeds: ${live ? "live" : "fixtures"})`);
    for (const m of sent) printBotMessage(m.body);
    // --bad-secret expects the handler to refuse (403) and send nothing.
    const ok = flags.has("--bad-secret") ? res.status === 403 && sent.length === 0 : res.status === 200 && sent.length > 0;
    if (!ok) failed = true;
  }
  return failed ? 1 : 0;
}

async function remoteStatus() {
  const res = await fetch(`${BOT_URL}/.netlify/functions/feeds-status`);
  const report = await res.json();
  let failed = res.status !== 200;
  for (const [key, r] of Object.entries(report)) {
    if (!r.ok) {
      failed = true;
      console.log(`✗ ${key}: ${JSON.stringify(r)}`);
      continue;
    }
    console.log(`✓ ${key}: ${r.highlights}/${r.total} uploads pass the highlight filter`);
    for (const t of r.titles) console.log(`    ${t}`);
  }
  return failed ? 1 : 0;
}

async function remoteWebhook() {
  if (!process.env.WEBHOOK_SECRET) throw new Error("remote-webhook needs WEBHOOK_SECRET in the env (same value as in Netlify)");
  const res = await fetch(`${BOT_URL}/.netlify/functions/telegram-webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": process.env.WEBHOOK_SECRET },
    body: JSON.stringify(update(args[0] || "/start")),
  });
  console.log(`deployed webhook -> HTTP ${res.status} ${await res.text()}`);
  return res.status === 200 ? 0 : 1;
}

const commands = { chat, "remote-status": remoteStatus, "remote-webhook": remoteWebhook };
if (!commands[cmd]) {
  console.error("usage: driver.mjs chat <msg...> [--live] [--bad-secret] | remote-status | remote-webhook <msg>");
  process.exit(2);
}
commands[cmd]()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`driver error: ${err.message}`);
    process.exit(1);
  });
