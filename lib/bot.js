import { sendMessage } from "./telegram.js";
import { YOUTUBE_LEAGUES, LINK_LEAGUES, ALL_LEAGUES_LABEL, matchLeague } from "./leagues.js";
import { fetchHighlights } from "./youtube.js";

const PER_LEAGUE = 5;
const PER_LEAGUE_WHEN_ALL = 3;

const KEYBOARD = {
  reply_markup: {
    keyboard: [
      YOUTUBE_LEAGUES.map((l) => ({ text: l.country })),
      LINK_LEAGUES.map((l) => ({ text: l.country })),
      [{ text: ALL_LEAGUES_LABEL }],
    ],
    resize_keyboard: true,
    is_persistent: true,
  },
};

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function sendLinkLeague(token, chatId, league) {
  await sendMessage(
    token,
    chatId,
    `⚽ ${league.league} (${league.country})\nהתקצירים בישראל אצל ${league.source}, בעלי הזכויות. לחץ לצפייה:\n${league.url}`,
    { disable_web_page_preview: false }
  );
}

async function sendLeague(token, chatId, league, limit) {
  if (league.url) return sendLinkLeague(token, chatId, league);
  let result;
  try {
    result = await fetchHighlights(league.channelId, limit);
  } catch (err) {
    console.error(`highlights fetch failed for ${league.key}`, err);
    await sendMessage(token, chatId, `⚠️ לא הצלחתי להביא תקצירים של ${league.league} כרגע. נסה שוב עוד מעט.`);
    return;
  }

  if (!result.highlights.length) {
    await sendMessage(token, chatId, `אין תקצירים חדשים של ${league.league} בימים האחרונים.`);
    return;
  }

  await sendMessage(token, chatId, `⚽ ${league.league} (${league.country}) - תקצירים אחרונים:`);
  // One message per video: Telegram only previews the first link in a
  // message, and the preview is what makes the clip playable in the chat.
  for (const video of result.highlights) {
    const date = formatDate(video.published);
    await sendMessage(
      token,
      chatId,
      `${video.title}${date ? `\n📅 ${date}` : ""}\nhttps://youtu.be/${video.videoId}`,
      { disable_web_page_preview: false }
    );
  }
}

export async function handleUpdate(update, env) {
  const msg = update.message;
  if (!msg || !msg.text) return;

  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const normalized = text.replace(/^\//, "").toLowerCase();
  const token = env.TELEGRAM_BOT_TOKEN;

  if (normalized === "start" || normalized === "התחל") {
    await sendMessage(
      token,
      chatId,
      "⚽ היי! אני שולח תקצירי משחקים ממקורות רשמיים בלבד.\n\nתבחר ליגה מהכפתורים למטה.",
      KEYBOARD
    );
    return;
  }

  if (text === ALL_LEAGUES_LABEL) {
    for (const league of [...YOUTUBE_LEAGUES, ...LINK_LEAGUES]) {
      await sendLeague(token, chatId, league, PER_LEAGUE_WHEN_ALL);
    }
    return;
  }

  const league = matchLeague(text);
  if (league) {
    await sendLeague(token, chatId, league, PER_LEAGUE);
    return;
  }

  await sendMessage(token, chatId, "תבחר ליגה מהכפתורים למטה.", KEYBOARD);
}
