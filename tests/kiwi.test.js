import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeKiwiOffer } from "../lib/kiwi.js";

// Best-effort shape - Kiwi's MCP schema isn't publicly documented, so
// this mirrors the classic Tequila API conventions as a starting guess.
// Expect this to need correcting against a real live response, same as
// normalizeSoarOffer did.
function makeOffer(overrides = {}) {
  return {
    price: 406,
    currency: "USD",
    airlines: ["W6"],
    route: [
      { local_departure: "2026-10-28T10:50:00", local_arrival: "2026-10-28T14:15:00", return: 0 },
      { local_departure: "2026-11-01T05:00:00", local_arrival: "2026-11-01T09:55:00", return: 1 },
    ],
    deep_link: "https://www.kiwi.com/deep?token=abc",
    ...overrides,
  };
}

test("normalizeKiwiOffer reads price, currency, and airline", () => {
  const n = normalizeKiwiOffer(makeOffer());
  assert.equal(n.totalAmount, 406);
  assert.equal(n.currency, "USD");
  assert.equal(n.airline, "W6");
  assert.equal(n.source, "kiwi");
});

test("normalizeKiwiOffer splits route legs into outbound/return times", () => {
  const n = normalizeKiwiOffer(makeOffer());
  assert.deepEqual(n.times, [
    { depart: "10:50", arrive: "14:15" },
    { depart: "05:00", arrive: "09:55" },
  ]);
});

test("normalizeKiwiOffer carries the booking link through", () => {
  const n = normalizeKiwiOffer(makeOffer());
  assert.equal(n.bookingUrl, "https://www.kiwi.com/deep?token=abc");
});

test("normalizeKiwiOffer defaults to unknown airline and null bookingUrl when absent", () => {
  const n = normalizeKiwiOffer({ price: 100 });
  assert.equal(n.airline, "לא ידוע");
  assert.equal(n.bookingUrl, null);
});
