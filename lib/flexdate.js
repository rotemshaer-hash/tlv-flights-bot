// Shifts a departure/return date pair by a number of days while keeping
// the trip length fixed, so a flexible-date search still returns a
// comparable itinerary (not a different number of nights).

function shiftDate(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate()
  ).padStart(2, "0")}`;
}

const SHIFTS = [-1, 0, 1];

export function buildDateShifts(departDate, returnDate, today = new Date().toISOString().slice(0, 10)) {
  return SHIFTS.map((days) => ({
    days,
    departDate: shiftDate(departDate, days),
    returnDate: returnDate ? shiftDate(returnDate, days) : null,
  })).filter((shift) => shift.departDate >= today);
}
