import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDate } from "../lib/dateparse.js";

test("parseDate accepts ISO format", () => {
  assert.equal(parseDate("2026-08-03"), "2026-08-03");
});

test("parseDate accepts Israeli D/M/YYYY format", () => {
  assert.equal(parseDate("03/08/2026"), "2026-08-03");
  assert.equal(parseDate("3/8/2026"), "2026-08-03");
  assert.equal(parseDate("3.8.2026"), "2026-08-03");
});

test("parseDate rejects invalid calendar dates", () => {
  assert.equal(parseDate("2026-02-30"), null);
  assert.equal(parseDate("31/04/2026"), null);
});

test("parseDate resolves a Hebrew weekday name to the next occurrence", () => {
  // 2026-08-03 is a Monday (שני).
  assert.equal(parseDate("חמישי", "2026-08-03"), "2026-08-06"); // Thursday
  assert.equal(parseDate("שני", "2026-08-03"), "2026-08-03"); // same day counts
  assert.equal(parseDate("יום שישי", "2026-08-03"), "2026-08-07");
});

test("parseDate returns null for unrecognized free text", () => {
  assert.equal(parseDate("מתישהו בקיץ"), null);
});

test('relative and short dates use the supplied Israel date', () => {
  assert.equal(parseDate('היום','2026-10-24'),'2026-10-24');
  assert.equal(parseDate('מחר','2026-12-31'),'2027-01-01');
  assert.equal(parseDate('3/12','2026-10-24'),'2026-12-03');
  assert.equal(parseDate('3/1','2026-10-24'),'2027-01-03');
  assert.equal(parseDate('31/2','2026-10-24'),null);
});
