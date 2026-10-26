// Live flight offers directly from Duffel (an IATA-accredited travel
// platform; Duffel is the merchant of record, not us). We only ever search
// and display - never book - so this stays a pure comparison tool, legally
// no different from Skyscanner or Google Flights showing you a price and a
// link out. Requires DUFFEL_API_KEY (free self-serve signup, no card).
//
// We first try view=itineraries with include_split_ticket: true, which
// also surfaces split-ticket itineraries (outbound from one airline,
// return from another) - these sometimes beat anything a normal
// round-trip search on Skyscanner/Google Flights returns, legitimately,
// with no scraping and no agent license needed. If the Duffel account
// doesn't have that capability enabled, we fall back to a plain offer
// search.
import { Duffel } from "@duffel/api";

function buildSlices({ origin, destination, departDate, returnDate }) {
  const slices = [{ origin, destination, departure_date: departDate }];
  if (returnDate) {
    slices.push({ origin: destination, destination: origin, departure_date: returnDate });
  }
  return slices;
}

function buildPassengers(count) {
  return Array.from({ length: count }, () => ({ type: "adult" }));
}

export async function searchFlights({ origin, destination, departDate, returnDate, passengers }) {
  const duffel = new Duffel({ token: process.env.DUFFEL_API_KEY });
  const slices = buildSlices({ origin, destination, departDate, returnDate });
  const passengerList = buildPassengers(passengers);

  if (returnDate) {
    try {
      const response = await duffel.offerRequests.create({
        slices,
        passengers: passengerList,
        cabin_class: "economy",
        return_offers: true,
        view: "itineraries",
        include_split_ticket: true,
      });
      const offers = flattenItinerariesView(response.data);
      // The account may accept include_split_ticket without actually having
      // the capability enabled, and return 200 with offers whose segments
      // are empty instead of erroring - in which case there is no airline,
      // time, or baggage data to show, so treat it as unusable and fall
      // back to a plain search rather than displaying "unknown" everywhere.
      if (offers.length && offers.some((o) => o.times.some((t) => t))) {
        return offers;
      }
      console.error("duffel itineraries view returned offers with no segment data, falling back");
    } catch (err) {
      console.error("duffel split-ticket search failed, falling back", err);
    }
  }

  const response = await duffel.offerRequests.create({
    slices,
    passengers: passengerList,
    cabin_class: "economy",
    return_offers: true,
  });
  return (response.data.offers || []).map((offer) => normalizeOffer(offer, "single_ticket"));
}

function flattenItinerariesView(data) {
  const offers = [];
  for (const slice of data.slices || []) {
    for (const itinerary of slice.itineraries || []) {
      for (const brand of itinerary.brands || []) {
        for (const offer of brand.offers || []) {
          offers.push(normalizeOffer(offer, offer.type));
        }
      }
    }
  }
  return offers;
}

function hasBaggageType(offer, type) {
  return (offer.slices || []).some((slice) =>
    (slice.segments || []).some((segment) =>
      (segment.passengers || []).some((p) =>
        (p.baggages || []).some((b) => b.type === type && b.quantity > 0)
      )
    )
  );
}

function firstMarketingCarrier(offer) {
  return offer.slices?.[0]?.segments?.[0]?.marketing_carrier;
}

function formatClockTime(isoDatetime) {
  const match = isoDatetime?.match(/T(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : "?";
}

// Duffel's segment datetimes are local to each airport already (no UTC
// conversion needed/wanted - a traveler wants to know "leaves at 10:50
// Tel Aviv time", not a UTC offset).
function sliceTimes(slice) {
  const segments = slice.segments || [];
  if (!segments.length) return null;
  return {
    depart: formatClockTime(segments[0].departing_at),
    arrive: formatClockTime(segments[segments.length - 1].arriving_at),
  };
}

export function normalizeOffer(offer, ticketType) {
  const stops = Math.max(
    0,
    ...(offer.slices || []).map((slice) => Math.max((slice.segments || []).length, 1) - 1)
  );
  const carrier = firstMarketingCarrier(offer);
  const airline =
    offer.owner?.name || offer.owner?.iata_code || carrier?.name || carrier?.iata_code || "לא ידוע";

  return {
    source: "duffel",
    ticketType, // "single_ticket" | "split_ticket"
    airline,
    totalAmount: Number(offer.total_amount),
    currency: offer.total_currency,
    stops,
    hasCheckedBag: hasBaggageType(offer, "checked"),
    hasCarryOn: hasBaggageType(offer, "carry_on"),
    times: (offer.slices || []).map(sliceTimes), // [outbound, inbound?]
    expiresAt: offer.expires_at,
  };
}
