import { test } from "node:test";
import assert from "node:assert/strict";
import { timeSignature, pickDiverseOffers } from "../lib/bot.js";

function offer(ils, depart, arrive) {
  return { ils, times: [{ depart, arrive }] };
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
  assert.equal(picked[0].ils, 1505);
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
    picked.map((o) => o.ils),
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
