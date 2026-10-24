import { getSession, setSession, clearSession } from "./session.js";
import { sendMessage } from "./telegram.js";
import { resolveDestination } from "./destinations.js";
import { buildLinks } from "./links.js";
import { shabbatWarning } from "./shabbat.js";
import { seasonTip } from "./season.js";
import { BAGGAGE_SUMMARY } from "./baggage.js";
import { getUsdToIls } from "./fx.js";
import { searchFlights } from "./soar.js";
import { parseDate } from "./dateparse.js";

export async function handleUpdate(update, env) {
  const msg = update.message;
  if (!msg || !msg.text) return;

  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const token = env.TELEGRAM_BOT_TOKEN;

  if (text === "/start") {
    await clearSession(chatId);
    await setSession(chatId, { step: "destination", data: {} });
    await sendMessage(
      token,
      chatId,
      '✈️ היי! אני אעזור לך למצוא טיסה זולה מנתב"ג.\n\nלאן אתה רוצה לטוס? (שם עיר בעברית/אנגלית, או קוד שדה תעופה בן 3 אותיות אם אני לא מכיר את העיר)'
    );
    return;
  }

  if (text === "/cancel" || text === "/ביטול") {
    await clearSession(chatId);
    await sendMessage(token, chatId, "בוטל. שלח /start כדי להתחיל חיפוש חדש.");
    return;
  }

  const session = await getSession(chatId);

  switch (session.step) {
    case "destination": {
      const destination = resolveDestination(text);
      if (!destination) {
        await sendMessage(
          token,
          chatId,
          "לא הכרתי את היעד הזה. נסה שם עיר באנגלית (למשל Rome), או קוד שדה תעופה בן 3 אותיות (למשל FCO)."
        );
        return;
      }
      session.data.destination = destination;
      session.step = "departDate";
      await setSession(chatId, session);
      await sendMessage(
        token,
        chatId,
        "מתי תרצה לצאת? אפשר לכתוב תאריך (03/08/2026 או 2026-08-03) או יום בשבוע (למשל חמישי - אני אבין שזה היום הקרוב)"
      );
      return;
    }

    case "departDate": {
      const parsed = parseDate(text);
      if (!parsed) {
        await sendMessage(
          token,
          chatId,
          "לא זיהיתי את זה. שלח תאריך (03/08/2026 או 2026-08-03) או שם יום בשבוע (חמישי, שישי, שבת וכו')."
        );
        return;
      }
      session.data.departDate = parsed;
      session.step = "returnDate";
      await setSession(chatId, session);
      await sendMessage(
        token,
        chatId,
        "ומתי תרצה לחזור? (אותו פורמט), או שלח 0 אם זו טיסה בכיוון אחד בלבד"
      );
      return;
    }

    case "returnDate": {
      const parsed = text === "0" ? null : parseDate(text);
      if (text !== "0" && !parsed) {
        await sendMessage(
          token,
          chatId,
          "לא זיהיתי את זה. שלח תאריך (03/08/2026 או 2026-08-03), שם יום בשבוע, או 0 לכיוון אחד בלבד."
        );
        return;
      }
      session.data.returnDate = parsed;
      session.step = "passengers";
      await setSession(chatId, session);
      await sendMessage(token, chatId, "כמה נוסעים?");
      return;
    }

    case "passengers": {
      const n = Number(text);
      if (!Number.isInteger(n) || n < 1 || n > 9) {
        await sendMessage(token, chatId, "שלח מספר נוסעים (1 עד 9).");
        return;
      }
      session.data.passengers = n;
      session.step = "bag";
      await setSession(chatId, session);
      await sendMessage(token, chatId, "צריך מזוודה רשומה? (כן / לא)");
      return;
    }

    case "bag": {
      const yes = /^(כן|yes|y)$/i.test(text);
      const no = /^(לא|no|n)$/i.test(text);
      if (!yes && !no) {
        await sendMessage(token, chatId, "תענה כן או לא.");
        return;
      }
      session.data.needsBag = yes;
      await setSession(chatId, session);
      await sendMessage(token, chatId, "מחפש מחירים... ⏳");
      await finishSearch(token, chatId, session.data);
      await clearSession(chatId);
      return;
    }

    default: {
      await sendMessage(token, chatId, 'שלח /start כדי לחפש טיסה מנתב"ג.');
      return;
    }
  }
}

async function finishSearch(token, chatId, data) {
  const { destination, departDate, returnDate, passengers, needsBag } = data;
  const links = buildLinks({ destination, departDate, returnDate });

  let liveBlock;
  try {
    const rate = await getUsdToIls();
    const offers = await searchFlights({
      destination: destination.iata,
      date: departDate,
      returnDate: returnDate || undefined,
      passengers,
    });
    liveBlock = formatOffers(offers, rate);
  } catch (err) {
    console.error("live price lookup failed", err);
    liveBlock =
      "⚠️ לא הצלחתי להביא מחיר חי כרגע (שירות המחירים לא הגיב). תשתמש בקישורים למטה כדי לראות מחיר עדכני בעצמך - אף פעם לא מומלץ לנחש מחיר.";
  }

  const warnings = [];
  const outWarning = shabbatWarning(departDate, "ההמראה");
  if (outWarning) warnings.push(outWarning);
  if (returnDate) {
    const backWarning = shabbatWarning(returnDate, "החזרה");
    if (backWarning) warnings.push(backWarning);
  }
  const season = seasonTip(departDate);

  const lines = [
    liveBlock,
    "",
    "🔗 קישורים חיים להשוואה:",
    `Google Flights: ${links.googleUrl}`,
    `Skyscanner: ${links.skyscannerUrl}`,
    `KAYAK: ${links.kayakUrl}`,
    "",
    needsBag ? BAGGAGE_SUMMARY : "",
    warnings.length ? warnings.join("\n") : "",
    season ? `📅 ${season}` : "",
    "",
    "שלח /start לחיפוש נוסף.",
  ].filter((line) => line !== "");

  await sendMessage(token, chatId, lines.join("\n"));
}

function formatOffers(result, rate) {
  const offers = extractOffers(result);
  if (!offers.length) {
    return 'לא קיבלתי הצעות ממקור המחירים החי (Soar) לקו הזה. תשתמש בקישורים למטה כדי לבדוק ישירות.';
  }
  const feeMultiplier = 1.03; // ~3% Israeli card foreign-currency fee
  const rows = offers.slice(0, 3).map((offer, i) => {
    const usd = offer.total_amount ?? offer.price ?? offer.amount ?? null;
    const nis = usd ? Math.round(Number(usd) * rate * feeMultiplier) : null;
    const airline = offer.airline || offer.carrier || "לא ידוע";
    const stops = offer.stops ?? offer.stop_count ?? "?";
    const priceText = usd ? `$${usd} (~₪${nis})` : "מחיר לא זמין בתשובה";
    return `${i + 1}. ${airline} - ${priceText} - ${stops} עצירות`;
  });
  return [
    '💰 מחיר חי ממקור יחיד (Soar/Duffel, בדולר, כולל עמלת מט"ח של כ-3%):',
    `שער דולר-שקל שנקרא עכשיו: ${rate.toFixed(3)}`,
    ...rows,
    "⚠️ זה מקור אחד, לא כל השוק - תמיד תצליב עם הקישורים למטה.",
  ].join("\n");
}

function extractOffers(result) {
  if (!result) return [];
  const content = result.structuredContent ?? result.content ?? result;
  if (Array.isArray(content)) return content;
  if (Array.isArray(content?.offers)) return content.offers;
  return [];
}
