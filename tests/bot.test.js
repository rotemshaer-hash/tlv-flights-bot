import { test } from "node:test";
import assert from "node:assert/strict";
import { timeSignature, pickDiverseOffers, feeAdjustedUsd } from "../lib/bot.js";

function offer(price, depart, arrive) {
  return { price, times: [{ depart, arrive }] };
}

test("timeSignature is stable for the same departure/arrival pair", () => {
  const a = offer(100, "10:00", "14:00");
  const b = offer(150, "10:00", "14:00");
  assert.equal(timeSignature(a), timeSignature(b));
});

test("pickDiverseOffers collapses offers that share a time to the cheapest one", () => {
  const offers = [offer(1549, "20:54", "00:00"), offer(1505, "20:54", "00:00"), offer(1551, "20:54", "00:00")];
  const picked = pickDiverseOffers(offers, 3);
  assert.equal(picked.length, 1);
  assert.equal(picked[0].price, 1505);
});

test("pickDiverseOffers returns up to `count` genuinely different-time offers, cheapest first", () => {
  const offers = [
    offer(1200, "06:00", "10:00"),
    offer(900, "14:00", "18:00"),
    offer(1500, "22:00", "02:00"),
    offer(2000, "06:00", "10:00"), // same time as the first, more expensive - dropped
  ];
  const picked = pickDiverseOffers(offers, 3);
  assert.deepEqual(
    picked.map((o) => o.price),
    [900, 1200, 1500]
  );
});

test("pickDiverseOffers caps at `count` even with more unique times available", () => {
  const offers = [
    offer(100, "06:00", "10:00"),
    offer(200, "08:00", "12:00"),
    offer(300, "10:00", "14:00"),
    offer(400, "12:00", "16:00"),
  ];
  const picked = pickDiverseOffers(offers, 3);
  assert.equal(picked.length, 3);
});

test("feeAdjustedUsd adds the ~3% card fee for a USD offer", () => {
  const result = feeAdjustedUsd({ totalAmount: 100, currency: "USD" });
  assert.ok(Math.abs(result - 103) < 0.001);
});

test("feeAdjustedUsd returns null for a non-USD offer rather than mixing currencies", () => {
  assert.equal(feeAdjustedUsd({ totalAmount: 100, currency: "EUR" }), null);
});

test("feeAdjustedUsd rejects a zero, missing, or negative amount instead of showing a fake $0 fare", () => {
  assert.equal(feeAdjustedUsd({ totalAmount: 0, currency: "USD" }), null);
  assert.equal(feeAdjustedUsd({ totalAmount: null, currency: "USD" }), null);
  assert.equal(feeAdjustedUsd({ currency: "USD" }), null);
  assert.equal(feeAdjustedUsd({ totalAmount: -50, currency: "USD" }), null);
});
