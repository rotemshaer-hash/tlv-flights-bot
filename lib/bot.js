import { getSession, setSession, clearSession } from "./session.js";
import { sendMessage } from "./telegram.js";
import { resolveDestination } from "./destinations.js";
import { buildLinks } from "./links.js";
import { shabbatWarning } from "./shabbat.js";
import { seasonTip } from "./season.js";
import { BAGGAGE_SUMMARY } from "./baggage.js";
import { searchFlights as searchSoar } from "./soar.js";
import { searchFlights as searchKiwi, searchFlightsRaw as searchKiwiRaw } from "./kiwi.js";
import { parseDate } from "./dateparse.js";
import { buildDateShifts } from "./flexdate.js";

// Runs both live sources for one search and merges whatever succeeds -
// Soar (Duffel/NDC-based) and Kiwi (wide OTA/budget-carrier coverage)
// each miss fares the other finds, so combining them gets closer to
// "the cheapest available" than either alone. A source that errors or
// times out just contributes nothing; it never fails the whole search.
async function searchAllSources(params) {
  const [soar, kiwi] = await Promise.allSettled([searchSoar(params), searchKiwi(params)]);
  const offers = [];
  if (soar.status === "fulfilled") offers.push(...soar.value);
  else console.error("soar search failed", soar.reason);
  if (kiwi.status === "fulfilled") offers.push(...kiwi.value);
  else console.error("kiwi search failed", kiwi.reason);
  return offers;
}

function parseYesNo(text) {
  if (/^(כן|yes|y)$/i.test(text)) return true;
  if (/^(לא|no|n)$/i.test(text)) return false;
  return null;
}

export async function handleUpdate(update, env) {
  const msg = update.message;
  if (!msg || !msg.text) return;

  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const normalized = text.replace(/^\//, "").toLowerCase();
  const token = env.TELEGRAM_BOT_TOKEN;

  if (normalized === "start" || normalized === "התחל") {
    await clearSession(chatId);
    await setSession(chatId, { step: "destination", data: {} });
    await sendMessage(
      token,
      chatId,
      '✈️ היי! אני אעזור לך למצוא טיסה זולה מנתב"ג.\n\nלאן אתה רוצה לטוס? (שם עיר בעברית/אנגלית, או קוד שדה תעופה בן 3 אותיות אם אני לא מכיר את העיר)'
    );
    return;
  }

  if (normalized === "cancel" || normalized === "ביטול") {
    await clearSession(chatId);
    await sendMessage(token, chatId, "בוטל. שלח start כדי להתחיל חיפוש חדש.");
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
      const parsed = text === "0" ? null : parseDate(text, { after: session.data.departDate });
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
      const answer = parseYesNo(text);
      if (answer === null) {
        await sendMessage(token, chatId, "תענה כן או לא.");
        return;
      }
      session.data.needsBag = answer;
      session.step = "carryOn";
      await setSession(chatId, session);
      await sendMessage(token, chatId, "צריך גם תיק עלייה/טרולי (מעבר לפריט אישי קטן)? (כן / לא)");
      return;
    }

    case "carryOn": {
      const answer = parseYesNo(text);
      if (answer === null) {
        await sendMessage(token, chatId, "תענה כן או לא.");
        return;
      }
      session.data.needsCarryOn = answer;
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
  const { destination, departDate, returnDate, passengers, needsBag, needsCarryOn } = data;
  const links = buildLinks({ destination, departDate, returnDate });

  let liveBlock;
  try {
    const shifts = buildDateShifts(departDate, returnDate);
    const exactShift = shifts.find((s) => s.days === 0);

    // Soar is rate-limited (5/min, 30/hr); Kiwi has no documented limit.
    // The exact date the user asked for always goes first and alone. The
    // +-1 day bonus check only runs, sequentially (not in parallel across
    // shifts), if the main search actually worked, and any failure there
    // is swallowed silently rather than spending Soar's remaining budget
    // retrying or surfacing a second warning.
    const exactOffers = await searchAllSources({
      origin: "TLV",
      destination: destination.iata,
      departDate: exactShift.departDate,
      returnDate: exactShift.returnDate,
      passengers,
    });

    if (!exactOffers.length) {
      liveBlock =
        "⚠️ לא הצלחתי להביא מחיר חי כרגע (שירות המחירים לא הגיב). תשתמש בקישורים למטה כדי לראות מחיר עדכני בעצמך - אף פעם לא מומלץ לנחש מחיר.";
    } else {
      liveBlock = formatOffers(exactOffers, passengers);

      // TEMPORARY: Kiwi's own schema isn't public and the first live
      // offer came back with no usable price/airline - show its raw
      // shape once so normalizeKiwiOffer can be corrected against it,
      // same approach that fixed Soar earlier. Remove after that's done.
      try {
        const { offers: rawKiwi } = await searchKiwiRaw({
          origin: "TLV",
          destination: destination.iata,
          departDate: exactShift.departDate,
          returnDate: exactShift.returnDate,
          passengers,
        });
        if (rawKiwi[0]) {
          liveBlock += `\n\n🔧 DEBUG Kiwi (זמני, למחוק אחרי שמתקנים):\n${JSON.stringify(rawKiwi[0]).slice(0, 900)}`;
        } else {
          liveBlock += `\n\n🔧 DEBUG Kiwi: 0 הצעות גולמיות חזרו`;
        }
      } catch (err) {
        console.error("kiwi debug fetch failed", err);
        liveBlock += `\n\n🔧 DEBUG Kiwi: שגיאה - ${err.message || err}`;
      }

      const results = [{ shift: exactShift, offers: exactOffers }];
      for (const shift of shifts) {
        if (shift.days === 0) continue;
        try {
          const offers = await searchAllSources({
            origin: "TLV",
            destination: destination.iata,
            departDate: shift.departDate,
            returnDate: shift.returnDate,
            passengers,
          });
          results.push({ shift, offers });
        } catch (err) {
          console.error(`search failed for shift ${shift.days}`, err);
        }
      }
      const flexNote = formatFlexNote(results);
      if (flexNote) liveBlock += "\n\n" + flexNote;
    }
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
    needsBag || needsCarryOn ? BAGGAGE_SUMMARY : "",
    warnings.length ? warnings.join("\n") : "",
    season ? `📅 ${season}` : "",
    "",
    "שלח /start לחיפוש נוסף.",
  ].filter((line) => line !== "");

  await sendMessage(token, chatId, lines.join("\n"));
}

const FEE_MULTIPLIER = 1.03; // ~3% Israeli card foreign-currency fee

// Soar is always queried with currency: "USD", but defend against a route
// where it ignores that and returns something else - such an offer can't
// be compared in the same column as the rest, so it's dropped rather than
// silently mixing currencies into one sorted list. Also rejects a missing
// or non-positive amount (a real response we got back from Kiwi while its
// field names were still unconfirmed) rather than showing it as a "$0"
// flight that then wins every price comparison.
export function feeAdjustedUsd(offer) {
  if (offer.currency !== "USD") return null;
  if (!(offer.totalAmount > 0)) return null;
  return offer.totalAmount * FEE_MULTIPLIER;
}

function cheapestUsd(offers) {
  const prices = offers.map(feeAdjustedUsd).filter((p) => p !== null);
  return prices.length ? Math.min(...prices) : null;
}

function formatFlexNote(results) {
  const exact = results.find((r) => r.shift.days === 0);
  const exactPrice = exact ? cheapestUsd(exact.offers) : null;
  if (exactPrice === null) return null;

  const cheaperShift = results
    .filter((r) => r.shift.days !== 0 && r.offers.length)
    .map((r) => ({ ...r, price: cheapestUsd(r.offers) }))
    .filter((r) => r.price !== null && r.price < exactPrice)
    .sort((a, b) => a.price - b.price)[0];

  if (!cheaperShift) return null;

  const dayWord = cheaperShift.shift.days > 0 ? "יום אחד מאוחר יותר" : "יום אחד מוקדם יותר";
  const saving = Math.round(exactPrice - cheaperShift.price);
  return `💡 בדקתי גם ${dayWord} (${cheaperShift.shift.departDate}): נמצא זול ב-$${saving} יותר. שלח /start אם תרצה לחפש בתאריך הזה.`;
}

function formatTimesLine(times) {
  if (!times || !times.length) return null;
  const labels = ["✈️ הלוך", "🔁 חזור"];
  return times
    .map((t, i) => (t ? `${labels[i] || "✈️"} ${t.depart}-${t.arrive}` : null))
    .filter(Boolean)
    .join(" | ");
}

export function timeSignature(offer) {
  return (offer.times || []).map((t) => (t ? `${t.depart}-${t.arrive}` : "?")).join("|");
}

// Picks up to 3 offers at genuinely different departure/return times
// (cheapest first), instead of 3 near-duplicates of the same flight sold
// by different resellers - a traveler wants real alternatives to choose
// from, not the same flight three times at three markups.
export function pickDiverseOffers(priced, count) {
  const bestPerTime = new Map();
  for (const offer of priced) {
    const sig = timeSignature(offer);
    const existing = bestPerTime.get(sig);
    if (!existing || offer.price < existing.price) bestPerTime.set(sig, offer);
  }
  return [...bestPerTime.values()].sort((a, b) => a.price - b.price).slice(0, count);
}

const SOURCE_NAMES = { soar: "Soar", kiwi: "Kiwi" };

function formatOffers(offers, passengers) {
  if (!offers.length) {
    return "לא קיבלתי הצעות ממקורות המחיר החיים לקו הזה. תשתמש בקישורים למטה כדי לבדוק ישירות.";
  }
  const allPriced = offers
    .map((offer) => ({ ...offer, price: feeAdjustedUsd(offer) }))
    .filter((offer) => offer.price !== null)
    .map((offer) => ({ ...offer, price: Math.round(offer.price) }));

  if (!allPriced.length) {
    return "לא קיבלתי הצעות ממקורות המחיר החיים לקו הזה. תשתמש בקישורים למטה כדי לבדוק ישירות.";
  }

  const priced = pickDiverseOffers(allPriced, 3);
  const sourcesUsed = [...new Set(priced.map((o) => SOURCE_NAMES[o.source] || o.source))].join(" + ");

  const rows = priced.map((offer, i) => {
    const bag = offer.hasCheckedBag ? "✅ מזוודה" : "❌ בלי מזוודה";
    const carryOn = offer.hasCarryOn ? "✅ טרולי" : "❌ בלי טרולי";
    const splitNote = offer.ticketType === "split_ticket" ? " (כרטיס מפוצל, שתי הזמנות נפרדות)" : "";
    const timesLine = formatTimesLine(offer.times);
    const perPersonLine = passengers > 1 ? `\n   לנוסע: $${Math.round(offer.price / passengers)}` : "";
    const sourceLine = `\n   מקור: ${SOURCE_NAMES[offer.source] || offer.source}`;
    const bookingLine = offer.bookingUrl ? `\n   הזמנה: ${offer.bookingUrl}` : "";
    return (
      `${i + 1}. ${offer.airline} - $${offer.price} לכולם - ${offer.stops} עצירות - ${bag} - ${carryOn}${splitNote}` +
      perPersonLine +
      (timesLine ? `\n   ${timesLine}` : "") +
      sourceLine +
      bookingLine
    );
  });

  return [
    `💰 מחיר חי מ-${sourcesUsed} (בדולר, כולל עמלת מט"ח של כ-3%, ל-${passengers} נוסעים):`,
    ...rows,
    "⚠️ אלה לא כל השוק - תמיד תצליב עם הקישורים למטה (שם לרוב מציגים מחיר לנוסע בודד כמספר הגדול - תשים לב איזה מהם זה). כרטיס מפוצל דורש שתי הזמנות נפרדות, לא אחת.",
  ].join("\n");
}
