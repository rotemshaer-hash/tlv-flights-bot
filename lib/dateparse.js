// Accepts a few common ways an Israeli traveler actually types a date:
// ISO (2026-08-03), Israeli day/month/year (03/08/2026, 3.8.2026), and a
// bare Hebrew weekday name (חמישי -> the next Thursday, today included).
// Returns "YYYY-MM-DD" or null if nothing recognized.
//
// Dates are found anywhere in the text, not just when the whole message
// is a bare date - a real user pasted "28.10.2026 עד 1.11.2026 למילאנו"
// as one sentence rather than one field per message.

const WEEKDAYS = {
  "ראשון": 0,
  "שני": 1,
  "שלישי": 2,
  "רביעי": 3,
  "חמישי": 4,
  "שישי": 5,
  "שבת": 6,
};

function pad(n) {
  return String(n).padStart(2, "0");
}

function todayInIsrael() {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
}

function isValidCalendarDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function findAllDates(text) {
  const found = [];
  const isoRe = /(\d{4})-(\d{2})-(\d{2})/g;
  const ilRe = /(\d{1,2})[./](\d{1,2})[./](\d{4})/g;

  for (const m of text.matchAll(isoRe)) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (isValidCalendarDate(y, mo, d)) {
      found.push({ index: m.index, date: `${y}-${pad(mo)}-${pad(d)}` });
    }
  }
  for (const m of text.matchAll(ilRe)) {
    const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (isValidCalendarDate(y, mo, d)) {
      found.push({ index: m.index, date: `${y}-${pad(mo)}-${pad(d)}` });
    }
  }
  return found.sort((a, b) => a.index - b.index).map((f) => f.date);
}

// `after`: when given, prefers the first date strictly later than it
// (used for the return-date step, so re-pasting the same sentence that
// already gave the departure date still finds the later one). Falls back
// to the first date found if none qualify.
export function parseDate(input, { now = todayInIsrael(), after } = {}) {
  const text = input.trim();

  const dates = findAllDates(text);
  if (dates.length) {
    if (after) {
      const later = dates.find((d) => d > after);
      if (later) return later;
    }
    return dates[0];
  }

  const weekdayName = text
    .replace(/^יום\s+/, "")
    .replace(/\s+(הקרוב|הקרובה|הבא|הבאה)$/, "");
  if (WEEKDAYS[weekdayName] !== undefined) {
    const target = WEEKDAYS[weekdayName];
    const [ny, nm, nd] = now.split("-").map(Number);
    const base = new Date(Date.UTC(ny, nm - 1, nd));
    const diff = (target - base.getUTCDay() + 7) % 7;
    base.setUTCDate(base.getUTCDate() + diff);
    return `${base.getUTCFullYear()}-${pad(base.getUTCMonth() + 1)}-${pad(base.getUTCDate())}`;
  }

  return null;
}
