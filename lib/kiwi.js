// Live flight offers from Kiwi.com's official MCP server
// (https://mcp.kiwi.com, no auth, Streamable HTTP, listed as an
// Anthropic partner connector). Kiwi aggregates many budget carriers
// and OTA-style consolidator fares that Duffel/Soar's NDC-based
// inventory misses - this is specifically to close that gap, not to
// replace Soar. Search only, never books.
//
// The exact tool/response schema isn't in Kiwi's own public docs as of
// this writing - best-effort field names below, same situation as Soar
// was before a live test confirmed its real shape. Expect one more
// round of field-name fixes after the first live run.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const KIWI_URL = "https://mcp.kiwi.com";

export async function searchFlights({ origin, destination, departDate, returnDate, passengers }) {
  const { offers } = await searchFlightsRaw({ origin, destination, departDate, returnDate, passengers });
  return offers.map(normalizeKiwiOffer);
}

export async function searchFlightsRaw({ origin, destination, departDate, returnDate, passengers }) {
  const transport = new StreamableHTTPClientTransport(new URL(KIWI_URL));
  const client = new Client({ name: "tlv-flights-bot", version: "1.0.0" });
  await client.connect(transport);
  let result;
  try {
    result = await client.callTool({
      name: "search-flight",
      arguments: {
        origin,
        destination,
        departure_date: departDate,
        return_date: returnDate || undefined,
        passengers,
        adults: passengers,
      },
    });
  } finally {
    await client.close();
  }
  return { offers: extractOffers(result), raw: result };
}

function extractOffers(result) {
  if (!result) return [];
  const content = result.structuredContent ?? result.content ?? result;
  if (Array.isArray(content)) return content;
  if (Array.isArray(content?.data)) return content.data;
  if (Array.isArray(content?.offers)) return content.offers;
  if (Array.isArray(content?.flights)) return content.flights;
  if (Array.isArray(content?.results)) return content.results;
  return [];
}

function clockTime(value) {
  if (!value) return null;
  // Accepts an ISO datetime or a Unix timestamp (Kiwi's classic API used
  // utc/local timestamps), tried in that order.
  const iso = String(value).match(/T(\d{2}):(\d{2})/);
  if (iso) return `${iso[1]}:${iso[2]}`;
  const n = Number(value);
  if (Number.isFinite(n) && n > 0) {
    const d = new Date(n < 1e12 ? n * 1000 : n);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  }
  return null;
}

function legTimes(leg) {
  if (!leg) return null;
  const depart = clockTime(
    leg.local_departure ?? leg.dTime ?? leg.departure ?? leg.departure_time ?? leg.depart_time
  );
  const arrive = clockTime(
    leg.local_arrival ?? leg.aTime ?? leg.arrival ?? leg.arrival_time ?? leg.arrive_time
  );
  if (!depart && !arrive) return null;
  return { depart: depart || "?", arrive: arrive || "?" };
}

function hasBaggage(offer, kind) {
  const bags = offer.baggage ?? offer.bags_price ?? offer[`${kind}_baggage`];
  if (bags == null) return false;
  if (typeof bags === "number") return bags > 0;
  if (Array.isArray(bags)) {
    return bags.some((b) => (b.type === kind || b.kind === kind) && (b.quantity ?? b.count ?? 1) > 0);
  }
  if (typeof bags === "object") {
    const count = bags[kind] ?? bags[`${kind}_bags`];
    return Number(count) > 0;
  }
  return false;
}

export function normalizeKiwiOffer(offer) {
  const legs = offer.route ?? offer.legs ?? offer.slices ?? [];
  const outbound = Array.isArray(legs) ? legs.filter((l) => !l.return) : [];
  const inbound = Array.isArray(legs) ? legs.filter((l) => l.return) : [];
  const slices =
    outbound.length || inbound.length
      ? [outbound[0], inbound[0]].filter(Boolean)
      : Array.isArray(legs)
        ? legs
        : [legs];

  const amount = offer.price ?? offer.total_amount ?? offer.amount ?? offer.conversion?.USD;
  const stops = Math.max(0, (Array.isArray(legs) ? legs.length : 1) - (offer.return ? 2 : 1));
  const carrier = offer.airlines?.[0] ?? offer.airline ?? offer.carrier ?? legs?.[0]?.airline;

  return {
    source: "kiwi",
    ticketType: "single_ticket",
    airline: carrier || "לא ידוע",
    totalAmount: amount != null ? Number(amount) : null,
    currency: offer.currency || "USD",
    stops,
    hasCheckedBag: hasBaggage(offer, "checked"),
    hasCarryOn: hasBaggage(offer, "hold") || hasBaggage(offer, "carry_on"),
    times: slices.map(legTimes),
    bookingUrl: offer.deep_link ?? offer.booking_token ?? offer.link ?? null,
  };
}
