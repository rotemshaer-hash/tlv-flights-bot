import { sendMessage as defaultSendMessage } from "./telegram.js";
import { YOUTUBE_LEAGUES, LINK_LEAGUES, ALL_LEAGUES_LABEL, matchLeague } from "./leagues.js";
import { fetchLeagueHighlights } from "./match-sources.js";
import { matchMessage } from "./match-card.js";

const PER_LEAGUE = 5;
const PER_LEAGUE_WHEN_ALL = 3;

const KEYBOARD = {
  reply_markup: {
    keyboard: [
      ...[...YOUTUBE_LEAGUES, ...LINK_LEAGUES].reduce((rows, l, i) => {
        if (i % 3 === 0) rows.push([]);
        rows.at(-1).push({ text: l.country });
        return rows;
      }, []),
      [{ text: ALL_LEAGUES_LABEL }],
    ],
    resize_keyboard: true,
    is_persistent: true,
  },
};

async function sendLeague(token, chatId, league, limit, sendMessage, getHighlights) {
  try {
    const result = await getHighlights(league, limit);
    if (!result.highlights.length) {
      await sendMessage(token, chatId, `לא נמצא כרגע קישור ישיר לתקציר משחק של ${league.league}. נסה שוב מאוחר יותר.`);
      return;
    }
    for (const video of result.highlights) {
      const {text,...extra}=matchMessage(league,video);
      await sendMessage(token,chatId,text,extra);
    }
  } catch {
    await sendMessage(token,chatId,`המקור של ${league.league} אינו זמין כרגע. נסה שוב מאוחר יותר.`);
  }
}

export async function handleUpdate(update, env, deps = {}) {
  const sendMessage = deps.sendMessage || defaultSendMessage;
  const getHighlights = deps.fetchLeagueHighlights || (deps.fetchHighlights ? ((league,limit)=>deps.fetchHighlights(league.channelId,limit)) : fetchLeagueHighlights);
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
      await sendLeague(token, chatId, league, PER_LEAGUE_WHEN_ALL, sendMessage, getHighlights);
    }
    return;
  }

  const league = matchLeague(text);
  if (league) {
    await sendLeague(token, chatId, league, PER_LEAGUE, sendMessage, getHighlights);
    return;
  }

  await sendMessage(token, chatId, "תבחר ליגה מהכפתורים למטה.", KEYBOARD);
}

