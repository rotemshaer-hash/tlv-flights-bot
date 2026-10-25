import { getMonitorRepository } from './monitor-db.js';
import { getSession, setSession, clearSession, saveSearch, listSearches, deleteSearches } from './session.js';
import { sendMessage, answerCallback } from './telegram.js';
import { resolveDestination } from './destinations.js';
import { buildLinks } from './links.js';
import { shabbatWarning } from './shabbat.js';
import { BAGGAGE_SUMMARY } from './baggage.js';
import { getUsdToIls } from './fx.js';
import { searchFlights } from './soar.js';
import { parseDate, todayInIsrael } from './dateparse.js';
import { formatOffers, offerButtons } from './offers.js';

export const MENU = { reply_markup: { keyboard: [
  [{ text: '🧭 טופס חיפוש מלא', web_app: { url: 'https://tlv-flights-bot.netlify.app/' } }],
  ['🔎 חיפוש חדש', '🌍 השוואת יעדים'],
  ['🔔 ההתראות שלי', '📅 חיפוש שנה קדימה'], ['❤️ חיפושים שמורים', '🔄 חיפוש אחרון'], ['❓ עזרה', '🗑 מחיקת הנתונים שלי'],
], resize_keyboard: true } };
const choices = (values) => ({ reply_markup: { keyboard: values.map(v => [v]), resize_keyboard: true, one_time_keyboard: true } });
const defaults = { getSession, setSession, clearSession, saveSearch, listSearches, deleteSearches, sendMessage, answerCallback, getUsdToIls, searchFlights, today: todayInIsrael, getMonitorRepository };

// Dependencies are injectable for offline end-to-end conversation tests.
export function createBot(overrides = {}) {
  const io = { ...defaults, ...overrides };
  return async function handleUpdate(update, env) {
    const callback = update.callback_query;
    const msg = callback?.message ?? update.message;
    if (!msg?.chat || msg.chat.type !== 'private') return;
    const chatId = msg.chat.id;
    const text = String(callback?.data ?? msg.text ?? '').trim();
    if (!text) return;
    const token = env.TELEGRAM_BOT_TOKEN;
    const say = (value, extra = {}) => io.sendMessage(token, chatId, value, extra);
    if (callback) await io.answerCallback(token, callback.id);
    const session = await io.getSession(chatId);
    if (session.version !== 2) {
      session.version = 2;
      session.step = 'idle';
      session.data = {};
    }
    if (update.update_id !== undefined && session.lastUpdateId !== undefined && update.update_id <= session.lastUpdateId) return;
    const persist = () => { session.lastUpdateId = update.update_id; return io.setSession(chatId, session); };
    const next = async (step, prompt, extra) => { session.step = step; await persist(); await say(prompt, extra); };
    const begin = async () => { session.data = {}; await next('destination', '✈️ לאן טסים מנתב״ג?\nאפשר יעד אחד או עד 3 יעדים מופרדים בפסיק.\nלמשל: רומא, אתונה, לרנקה', MENU); };
    const run = async () => {
      const data = session.data;
      if (data.departDate < io.today() || (data.returnDate && data.returnDate < data.departDate)) {
        await say('התאריכים בחיפוש כבר אינם תקינים. נתחיל בחיפוש חדש.');
        return begin();
      }
      session.step = 'confirm';
      await persist();
      await say('⏳ בודק את היעדים. המחירים נבדקים למספר המבוגרים שבחרת.');
      let rate = null;
      try { rate = await io.getUsdToIls(); } catch { /* USD remains useful. */ }
      for (const destination of data.destinations) {
        let block;
        let bookingButtons = [];
        try {
          const result = await io.searchFlights({ destination: destination.iata, date: data.departDate, returnDate: data.returnDate || undefined, passengers: data.passengers, directOnly: data.directOnly });
          block = formatOffers(result, data, rate);
          bookingButtons = offerButtons(result, data, rate);
        } catch { block = '⚠️ מקור המחירים לא השיב לחיפוש הזה. נסה מאוחר יותר או השתמש בקישורי ההשוואה.'; }
        const links = buildLinks({ destination, ...data });
        const warnings = [shabbatWarning(data.departDate, 'היציאה'), data.returnDate && shabbatWarning(data.returnDate, 'החזרה')].filter(Boolean);
        const header = `✈️ TLV → ${destination.google}\n${data.departDate} → ${data.returnDate || 'כיוון אחד'} | ${data.passengers} מבוגרים\nתקציב לכל ההרכב: ${data.budget ? `₪${data.budget}` : 'ללא הגבלה'} | ${data.directOnly ? 'ישיר בלבד' : 'כולל עצירות'}\nנבדק: ${new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })}`;
        const baggage = data.needsBag ? '\n🧳 ביקשת מזוודה. מחירי התוצאות אינם מבטיחים שהיא כלולה.\n' + BAGGAGE_SUMMARY : '\n🎒 גם תיק קטן או טרולי אינם מובטחים ללא מידע מפורש מהספק.';
        await say([header, block, baggage, ...warnings, 'בקישורי ההשוואה יש לבדוק מחדש נוסעים, כבודה וסינון.'].join('\n\n'), {
          reply_markup: { inline_keyboard: [
            ...bookingButtons,
            [{ text: 'Google Flights', url: links.googleUrl }], [{ text: 'Skyscanner', url: links.skyscannerUrl }, { text: 'KAYAK', url: links.kayakUrl }],
          ] },
        });
      }
      session.lastSearch = structuredClone(data);
      session.step = 'done';
      await persist();
      await say('החיפוש הושלם. אפשר לשמור את ההגדרות או לחפש שוב. חיפוש שמור אינו התראה אוטומטית.', { reply_markup: { inline_keyboard: [[{ text: '❤️ שמירת החיפוש', callback_data: 'save' }, { text: '🔎 חיפוש חדש', callback_data: 'new' }]] } });
    };
    const templateButtons = { reply_markup: { inline_keyboard: [[{ text: '🧭 פתיחת תבנית החיפוש וההתראות', web_app: { url: 'https://tlv-flights-bot.netlify.app/' } }]] } };
    if (['/start', '/menu'].includes(text)) {
      session.step = 'idle'; await persist();
      return say('✈️ רדאר הטיסות שלך\n\n🧭 טופס חיפוש מלא — יעדים, טווח תאריכים או שנה קדימה, נוסעים, כבודה, שעות ותקציב.\n🔔 התראות — התאמות, ירידות מחיר ומחירים חריגים לפי היסטוריה שנצברה.\n📅 סריקה שנתית — כל תאריכי היציאה שבחרת, בהדרגה; אפשר לראות כמה נסרקו.\n\nלחץ על ״טופס חיפוש מלא״ בתפריט. לחיפוש קצר בצ׳אט בחר ״חיפוש חדש״.', MENU);
    }
    if (['📅 חיפוש שנה קדימה', '🧭 טופס חיפוש מלא', '/template'].includes(text)) return say('בחר ״שנה קדימה״ בטופס. אפשר להגדיר עד שלושה יעדים, שלושה אורכי חופשה, ימי יציאה, נוסעים, כבודה ותקציב, ואז להפעיל התראות או סריקה חד־פעמית. הסריקה מדורגת ואינה מבטיחה זמינות לשנה שלמה.', templateButtons);
    if (['🔔 ההתראות שלי', '/alerts'].includes(text)) {
      try {
        const watches = await io.getMonitorRepository().listWatches(chatId);
        const lines = watches.map(w => `${w.active ? '🟢' : '⏸'} ${w.criteria.destinations.map(d => d.google).join(', ')} · ${w.scanned}/${w.total} נסרקו בהצלחה`);
        return say(lines.length ? 'המעקבים שלך:\n' + lines.join('\n') + '\n\nלניהול, השהיה או מחיקה פתח את הטופס.' : 'אין עדיין מעקבים. פתח את הטופס כדי להגדיר חיפוש והתראות.', templateButtons);
      } catch { return say('מערכת ההתראות טרם זמינה. יש להשלים את פריסת מסד הנתונים ב־Netlify.', templateButtons); }
    }
    if (['/search', 'new', '🔎 חיפוש חדש', '🌍 השוואת יעדים'].includes(text)) return begin();
    if (['/cancel', '/ביטול'].includes(text)) {
      session.step = 'idle'; session.data = {}; await persist(); return say('החיפוש בוטל.', MENU);
    }
    if (['/help', '❓ עזרה'].includes(text)) return say('מחפשים טיסות מנתב״ג ל־1–9 מבוגרים, ליעד אחד או עד שלושה יעדים.\nאפשר להזין היום, מחר, יום בשבוע, 3/12 או תאריך מלא.\nהמחיר מגיע ממקור אחד, לא מכל השוק. סינון תקציב חל רק כשהמטבע, שער ההמרה ובסיס המחיר להרכב אומתו.\nכבודה, ילדים ותינוקות אינם מתומחרים בנפרד בגרסה זו.\n/start — חיפוש חדש\n/cancel — ביטול\n/saved — חיפושים שמורים\n/delete — מחיקת נתונים\nשמירה בצ׳אט אינה מפעילה התראות; להפעלת מעקב פתח את טופס החיפוש המלא. ילדים ותינוקות זמינים בטופס המלא.', MENU);
    if (['/delete', '🗑 מחיקת הנתונים שלי'].includes(text)) return say('למחוק את השיחה השמורה ואת כל החיפושים שלך?', { reply_markup: { inline_keyboard: [[{ text: 'מחק הכל', callback_data: 'delete:yes' }, { text: 'ביטול', callback_data: 'delete:no' }]] } });
    if (text === 'delete:yes') { let monitorsDeleted = true; try { await io.getMonitorRepository().deleteUser(chatId); } catch { monitorsDeleted = false; } await io.deleteSearches(chatId); await io.clearSession(chatId); return say(monitorsDeleted ? 'החיפושים והמעקבים נמחקו.' : 'השיחה והחיפושים הישנים נמחקו. לא ניתן היה לוודא מחיקת מעקבי ההתראות; יש לבדוק את חיבור מסד הנתונים.', MENU); }
    if (text === 'delete:no') return say('לא נמחק דבר.', MENU);
    if (text === 'save') {
      if (!session.lastSearch) return say('אין חיפוש לשמירה. שלח /start.', MENU);
      await io.saveSearch(chatId, session.lastSearch);
      return say('❤️ הגדרות החיפוש נשמרו. כדי לפתוח אותן בחר ״חיפושים שמורים״.', MENU);
    }
    if (['/saved', '❤️ חיפושים שמורים'].includes(text)) {
      const saved = await io.listSearches(chatId);
      if (!saved.length) return say('אין עדיין חיפושים שמורים.', MENU);
      return say('בחר חיפוש שמור כדי לבדוק ולאשר אותו מחדש:', { reply_markup: { inline_keyboard: saved.map(s => [{ text: `${s.data.destinations.map(d => d.google).join(', ')} · ${s.data.departDate}`, callback_data: `load:${s.id}` }]) } });
    }
    if (text.startsWith('load:') || text === '🔄 חיפוש אחרון') {
      const saved = text.startsWith('load:') ? (await io.listSearches(chatId)).find(s => s.id === text.slice(5))?.data : session.lastSearch;
      if (!saved) return say('לא נמצא חיפוש. שלח /start.', MENU);
      session.data = structuredClone(saved);
      return next('confirm', summary(session.data), confirmButtons());
    }
    switch (session.step) {
      case 'destination': {
        const names = text.split(/[,،\n]/).map(s => s.trim()).filter(Boolean);
        const destinations = names.map(resolveDestination);
        if (!names.length || names.length > 3 || destinations.some(d => !d || d.iata === 'TLV')) return say('בחר 1–3 יעדים שונים מנתב״ג, מופרדים בפסיק. אפשר שם עיר או קוד שדה תעופה.');
        session.data.destinations = [...new Map(destinations.map(d => [d.iata, d])).values()];
        return next('departDate', 'מתי יוצאים? למשל מחר, חמישי, 3/12 או 03/12/2026.');
      }
      case 'departDate': {
        const date = parseDate(text, io.today());
        if (!date || date < io.today()) return say('בחר תאריך תקין מהיום והלאה.');
        session.data.departDate = date;
        return next('returnDate', 'מתי חוזרים? תאריך או יום בשבוע. לכיוון אחד בחר 0.', choices(['0']));
      }
      case 'returnDate': {
        const date = text === '0' ? null : parseDate(text, session.data.departDate);
        if (text !== '0' && (!date || date < session.data.departDate)) return say('תאריך החזרה חייב להיות ביום היציאה או אחריו. אפשר לשלוח 0 לכיוון אחד.');
        session.data.returnDate = date;
        return next('passengers', 'כמה מבוגרים טסים? (1–9)\nלתמחור ילדים ותינוקות השתמש באתר ההזמנה.', choices(['1', '2', '3', '4']));
      }
      case 'passengers': {
        const count = Number(text);
        if (!Number.isInteger(count) || count < 1 || count > 9) return say('שלח מספר מבוגרים שלם בין 1 ל־9.');
        session.data.passengers = count;
        return next('budget', 'מה התקציב המרבי בשקלים לכל ההרכב יחד, לכל הטיסות בחיפוש?\nללא הגבלה: 0. הסינון יתאפשר רק אם המחיר הכולל להרכב אומת.');
      }
      case 'budget': {
        const amount = /^\d+(?:,\d{3})*$/.test(text) ? Number(text.replaceAll(',', '')) : NaN;
        if (!Number.isSafeInteger(amount) || amount < 0 || amount > 1000000) return say('שלח תקציב בשקלים במספר שלם, או 0 ללא הגבלה.');
        session.data.budget = amount;
        return next('direct', 'רק טיסות ישירות?', choices(['כן', 'לא']));
      }
      case 'direct':
      case 'bag': {
        if (!['כן', 'לא'].includes(text)) return say('בחר כן או לא.', choices(['כן', 'לא']));
        if (session.step === 'direct') { session.data.directOnly = text === 'כן'; return next('bag', 'צריך מזוודה רשומה? (הבקשה אינה מבטיחה שהיא כלולה במחיר)', choices(['כן', 'לא'])); }
        session.data.needsBag = text === 'כן';
        return next('confirm', summary(session.data), confirmButtons());
      }
      case 'confirm':
        if (text === 'search:go' || text === 'חפש') return run();
        return say('בדוק את פרטי החיפוש ולחץ ״חפש״, או התחל מחדש.', confirmButtons());
      default: return say('בחר חיפוש חדש כדי להתחיל.', MENU);
    }
  };
}
function confirmButtons() { return { reply_markup: { inline_keyboard: [[{ text: '🔎 חפש', callback_data: 'search:go' }, { text: 'שינוי הפרטים', callback_data: 'new' }]] } }; }
function summary(d) { return `אישור חיפוש:\nמנתב״ג אל ${d.destinations.map(x => x.google).join(', ')}\nיציאה: ${d.departDate}\nחזרה: ${d.returnDate || 'כיוון אחד'}\n${d.passengers} מבוגרים\nתקציב כולל להרכב: ${d.budget ? `₪${d.budget}` : 'ללא הגבלה'}\n${d.directOnly ? 'ישיר בלבד' : 'כולל עצירות'}\nמזוודה: ${d.needsBag ? 'נדרשת, הכללתה במחיר אינה מובטחת' : 'לא נדרשת'}`; }
export const handleUpdate = createBot();
