import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSoarOffer } from "../lib/soar.js";

// Shape confirmed against a real Soar response, 26.10.2026 (TLV-MXP).
function makeOffer(overrides = {}) {
  return {
    id: "off_034mksRJqtm1byUcmAqiO0",
    total_amount: "590.23",
    total_currency: "USD",
    bookable: true,
    slices: [
      {
        origin: "TLV",
        destination: "MXP",
        departure: "2026-10-28T10:50:00",
        arrival: "2026-10-28T14:15:00",
        stops: 0,
        segments: [
          {
            origin: "TLV",
            destination: "MXP",
            departure: "2026-10-28T10:50:00",
            arrival: "2026-10-28T14:15:00",
            duration: "PT4H25M",
            carrier_iata: "W4",
            flight_number: "6406",
            cabin_class: "Basic",
            baggage_carry_on: 0,
            baggage_checked: 0,
          },
        ],
        duration: "PT4H25M",
        cabin_class: "Basic",
        fare_brand: "Basic",
      },
      {
        origin: "MXP",
        destination: "TLV",
        departure: "2026-11-01T05:00:00",
        arrival: "2026-11-01T09:55:00",
        stops: 0,
        segments: [
          {
            origin: "MXP",
            destination: "TLV",
            departure: "2026-11-01T05:00:00",
            arrival: "2026-11-01T09:55:00",
            duration: "PT3H55M",
            carrier_iata: "W4",
            flight_number: "6405",
            cabin_class: "Basic",
            baggage_carry_on: 0,
            baggage_checked: 0,
          },
        ],
        duration: "PT3H55M",
      },
    ],
    ...overrides,
  };
}

test("normalizeSoarOffer reads price and currency", () => {
  const n = normalizeSoarOffer(makeOffer());
  assert.equal(n.totalAmount, 590.23);
  assert.equal(n.currency, "USD");
  assert.equal(n.source, "soar");
});

test("normalizeSoarOffer maps a known carrier_iata code to a name", () => {
  const n = normalizeSoarOffer(makeOffer());
  assert.equal(n.airline, "Wizz Air Malta");
});

test("normalizeSoarOffer falls back to the raw IATA code for an unmapped carrier", () => {
  const offer = makeOffer();
  offer.slices[0].segments[0].carrier_iata = "ZZ";
  const n = normalizeSoarOffer(offer);
  assert.equal(n.airline, "ZZ");
});

test("normalizeSoarOffer reads stops directly from each slice", () => {
  const offer = makeOffer();
  offer.slices[0].stops = 1;
  const n = normalizeSoarOffer(offer);
  assert.equal(n.stops, 1);
});

test("normalizeSoarOffer reads checked/carry-on baggage counts per segment", () => {
  const offer = makeOffer();
  offer.slices[0].segments[0].baggage_checked = 1;
  offer.slices[0].segments[0].baggage_carry_on = 1;
  const n = normalizeSoarOffer(offer);
  assert.equal(n.hasCheckedBag, true);
  assert.equal(n.hasCarryOn, true);
});

test("normalizeSoarOffer extracts outbound/return clock times from each slice", () => {
  const n = normalizeSoarOffer(makeOffer());
  assert.deepEqual(n.times, [
    { depart: "10:50", arrive: "14:15" },
    { depart: "05:00", arrive: "09:55" },
  ]);
});
