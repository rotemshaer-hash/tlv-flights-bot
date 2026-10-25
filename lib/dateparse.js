// Accepts a few common ways an Israeli traveler actually types a date:
// ISO (2026-08-03), Israeli day/month/year (03/08/2026, 3.8.2026), and a
// bare Hebrew weekday name (חמישי -> the next Thursday, today included).
// Returns "YYYY-MM-DD" or null if nothing recognized.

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

export function todayInIsrael() {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
}

function isValidCalendarDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function parseDate(input, now = todayInIsrael()) {
  const text = input.trim();

  if (text === "היום") return now;
  if (text === "מחר") {
    const next = new Date(now + "T12:00:00Z");
    next.setUTCDate(next.getUTCDate() + 1);
    return next.toISOString().slice(0, 10);
  }
  const short = text.match(/^(\d{1,2})[./](\d{1,2})$/);
  if (short) {
    const [, d, m] = short.map(Number);
    let y = Number(now.slice(0, 4));
    if (!isValidCalendarDate(y, m, d)) return null;
    if (`${y}-${pad(m)}-${pad(d)}` < now) y++;
    return isValidCalendarDate(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
  }
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const [, y, m, d] = iso.map(Number);
    return isValidCalendarDate(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
  }

  const ilDate = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (ilDate) {
    const [, d, m, y] = ilDate.map(Number);
    return isValidCalendarDate(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
  }

  const weekdayName = text.replace(/^יום\s+/, "");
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
