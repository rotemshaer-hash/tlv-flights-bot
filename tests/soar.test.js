import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSoarOffer } from "../lib/soar.js";

test("normalizeSoarOffer reads price, airline, and stops", () => {
  const n = normalizeSoarOffer({
    airline: "El Al",
    total_amount: 574,
    currency: "USD",
    stops: 0,
  });
  assert.equal(n.airline, "El Al");
  assert.equal(n.totalAmount, 574);
  assert.equal(n.currency, "USD");
  assert.equal(n.stops, 0);
  assert.equal(n.source, "soar");
});

test("normalizeSoarOffer falls back across price field name variants", () => {
  assert.equal(normalizeSoarOffer({ price: 100 }).totalAmount, 100);
  assert.equal(normalizeSoarOffer({ amount: 200 }).totalAmount, 200);
  assert.equal(normalizeSoarOffer({ total_price: 300 }).totalAmount, 300);
});

test("normalizeSoarOffer defaults currency to USD and airline to unknown", () => {
  const n = normalizeSoarOffer({ total_amount: 100 });
  assert.equal(n.currency, "USD");
  assert.equal(n.airline, "לא ידוע");
});

test("normalizeSoarOffer reads baggage from an array shape", () => {
  const n = normalizeSoarOffer({
    total_amount: 100,
    baggage: [
      { type: "checked", quantity: 1 },
      { type: "carry_on", quantity: 0 },
    ],
  });
  assert.equal(n.hasCheckedBag, true);
  assert.equal(n.hasCarryOn, false);
});

test("normalizeSoarOffer reads baggage from a keyed-object shape", () => {
  const n = normalizeSoarOffer({ total_amount: 100, baggage: { checked: 2, carry_on: 0 } });
  assert.equal(n.hasCheckedBag, true);
  assert.equal(n.hasCarryOn, false);
});

test("normalizeSoarOffer extracts leg times from a legs array", () => {
  const n = normalizeSoarOffer({
    total_amount: 100,
    legs: [
      { departure_time: "10:50", arrival_time: "14:15" },
      { departure_time: "05:00", arrival_time: "09:55" },
    ],
  });
  assert.deepEqual(n.times, [
    { depart: "10:50", arrive: "14:15" },
    { depart: "05:00", arrive: "09:55" },
  ]);
});
