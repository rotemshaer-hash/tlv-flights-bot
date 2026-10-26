import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeOffer } from "../lib/duffel.js";

function makeOffer(overrides = {}) {
  return {
    owner: { name: "El Al", iata_code: "LY" },
    total_amount: "1234.50",
    total_currency: "ILS",
    expires_at: "2026-08-01T00:00:00Z",
    slices: [
      {
        segments: [
          {
            passengers: [
              { baggages: [{ type: "checked", quantity: 1 }, { type: "carry_on", quantity: 1 }] },
            ],
          },
        ],
      },
    ],
    ...overrides,
  };
}

test("normalizeOffer extracts price, airline, and baggage", () => {
  const n = normalizeOffer(makeOffer(), "single_ticket");
  assert.equal(n.airline, "El Al");
  assert.equal(n.totalAmount, 1234.5);
  assert.equal(n.currency, "ILS");
  assert.equal(n.stops, 0);
  assert.equal(n.hasCheckedBag, true);
  assert.equal(n.ticketType, "single_ticket");
});

test("normalizeOffer counts stops from segment count", () => {
  const offer = makeOffer({
    slices: [{ segments: [{ passengers: [] }, { passengers: [] }, { passengers: [] }] }],
  });
  const n = normalizeOffer(offer, "single_ticket");
  assert.equal(n.stops, 2);
});

test("normalizeOffer reports no checked bag when none is present", () => {
  const offer = makeOffer({
    slices: [
      { segments: [{ passengers: [{ baggages: [{ type: "carry_on", quantity: 1 }] }] }] },
    ],
  });
  const n = normalizeOffer(offer, "single_ticket");
  assert.equal(n.hasCheckedBag, false);
});

test("normalizeOffer falls back to IATA code when the airline has no name", () => {
  const offer = makeOffer({ owner: { iata_code: "W6" } });
  const n = normalizeOffer(offer, "single_ticket");
  assert.equal(n.airline, "W6");
});

test("normalizeOffer reports hasCarryOn separately from hasCheckedBag", () => {
  const offer = makeOffer({
    slices: [
      { segments: [{ passengers: [{ baggages: [{ type: "carry_on", quantity: 1 }] }] }] },
    ],
  });
  const n = normalizeOffer(offer, "single_ticket");
  assert.equal(n.hasCarryOn, true);
  assert.equal(n.hasCheckedBag, false);
});

test("normalizeOffer falls back to the first segment's marketing carrier when owner is missing", () => {
  const offer = makeOffer({
    owner: undefined,
    slices: [
      {
        segments: [
          {
            marketing_carrier: { name: "Wizz Air", iata_code: "W6" },
            passengers: [{ baggages: [] }],
          },
        ],
      },
    ],
  });
  const n = normalizeOffer(offer, "single_ticket");
  assert.equal(n.airline, "Wizz Air");
});
