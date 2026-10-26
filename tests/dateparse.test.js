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
  assert.equal(parseDate("חמישי", { now: "2026-08-03" }), "2026-08-06"); // Thursday
  assert.equal(parseDate("שני", { now: "2026-08-03" }), "2026-08-03"); // same day counts
  assert.equal(parseDate("יום שישי", { now: "2026-08-03" }), "2026-08-07");
});

test("parseDate accepts a weekday name with a trailing 'הקרוב'/'הבא'", () => {
  assert.equal(parseDate("רביעי הקרוב", { now: "2026-08-03" }), "2026-08-05");
  assert.equal(parseDate("חמישי הבא", { now: "2026-08-03" }), "2026-08-06");
});

test("parseDate returns null for unrecognized free text", () => {
  assert.equal(parseDate("מתישהו בקיץ"), null);
});

test("parseDate finds a date embedded in a full sentence", () => {
  assert.equal(parseDate("28.10.2026 עד 1.11.2026 למילאנו"), "2026-10-28");
});

test("parseDate with 'after' prefers the first date later than it", () => {
  const text = "28.10.2026 עד 1.11.2026 למילאנו";
  assert.equal(parseDate(text, { after: "2026-10-28" }), "2026-11-01");
});

test("parseDate with 'after' falls back to the first date when nothing qualifies", () => {
  assert.equal(parseDate("28.10.2026", { after: "2026-12-01" }), "2026-10-28");
});
