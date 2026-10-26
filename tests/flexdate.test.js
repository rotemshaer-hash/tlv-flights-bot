import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDateShifts } from "../lib/flexdate.js";

test("buildDateShifts shifts both dates by the same amount, keeping trip length", () => {
  const shifts = buildDateShifts("2026-08-10", "2026-08-17", "2026-01-01");
  const byDays = Object.fromEntries(shifts.map((s) => [s.days, s]));
  assert.equal(byDays[-1].departDate, "2026-08-09");
  assert.equal(byDays[-1].returnDate, "2026-08-16");
  assert.equal(byDays[0].departDate, "2026-08-10");
  assert.equal(byDays[0].returnDate, "2026-08-17");
  assert.equal(byDays[1].departDate, "2026-08-11");
  assert.equal(byDays[1].returnDate, "2026-08-18");
});

test("buildDateShifts handles a one-way trip (null return)", () => {
  const shifts = buildDateShifts("2026-08-10", null, "2026-01-01");
  for (const s of shifts) {
    assert.equal(s.returnDate, null);
  }
});

test("buildDateShifts crosses a month boundary correctly", () => {
  const shifts = buildDateShifts("2026-08-01", null, "2026-01-01");
  const minusOne = shifts.find((s) => s.days === -1);
  assert.equal(minusOne.departDate, "2026-07-31");
});

test("buildDateShifts drops shifts that land in the past", () => {
  const today = new Date().toISOString().slice(0, 10);
  const shifts = buildDateShifts(today, null);
  assert.ok(shifts.every((s) => s.departDate >= today));
});
