// Live flight offers from the Soar flight-search MCP server. Soar has
// already completed its own live/verified access to Duffel's inventory,
// so we get real prices through them without going through any KYC or
// identity-verification process ourselves - we only ever search and
// display, never book (see the israeli-flight-finder skill's "Never
// Invent a Price" principle and Soar's own gotchas: never call a
// booking tool, and treat this as one source, not the whole market).
//
// No API key, USD only, 5/min & 30/hr per-IP rate limit. The exact
// shape of a Soar offer isn't pinned down by public docs, so
// normalizeSoarOffer() reads several plausible field name variants
// defensively and leaves a field "?"/unknown rather than guessing -
// adjust the field names here once real output confirms what they are.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const SOAR_URL = "https://mcp.flysoar.ai/mcp";

export async function searchFlights({ origin, destination, departDate, returnDate, passengers }) {
  const { offers } = await searchFlightsRaw({ origin, destination, departDate, returnDate, passengers });
  return offers.map(normalizeSoarOffer);
}

// TEMPORARY (remove once the real Soar offer shape is confirmed): also
// hands back the raw pre-normalization offers so the caller can show one
// of them verbatim for a single live round-trip of field-name debugging,
// since this session has no network path to mcp.flysoar.ai to inspect it
// directly.
export async function searchFlightsRaw({ origin, destination, departDate, returnDate, passengers }) {
  const transport = new StreamableHTTPClientTransport(new URL(SOAR_URL));
  const client = new Client({ name: "tlv-flights-bot", version: "1.0.0" });
  await client.connect(transport);
  let result;
  try {
    result = await client.callTool({
      name: "soar_search_flights",
      arguments: {
        origin,
        destination,
        date: departDate,
        return_date: returnDate || undefined,
        passengers,
        currency: "USD",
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
  if (Array.isArray(content?.offers)) return content.offers;
  if (Array.isArray(content?.results)) return content.results;
  return [];
}

function clockTime(value) {
  if (!value) return null;
  const match = String(value).match(/(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : null;
}

function legTimes(leg) {
  if (!leg) return null;
  const depart = clockTime(leg.departure_time ?? leg.depart_time ?? leg.departing_at ?? leg.depart);
  const arrive = clockTime(leg.arrival_time ?? leg.arrive_time ?? leg.arriving_at ?? leg.arrive);
  if (!depart && !arrive) return null;
  return { depart: depart || "?", arrive: arrive || "?" };
}

function hasBaggage(offer, kind) {
  const bags = offer.baggage ?? offer.baggages ?? offer.bags;
  if (!bags) return false;
  if (Array.isArray(bags)) {
    return bags.some((b) => (b.type === kind || b.kind === kind) && (b.quantity ?? b.count ?? 1) > 0);
  }
  if (typeof bags === "object") {
    const count = bags[kind] ?? bags[`${kind}_bags`];
    return Number(count) > 0;
  }
  return false;
}

export function normalizeSoarOffer(offer) {
  const legs = offer.legs ?? offer.slices ?? [offer.outbound, offer.inbound].filter(Boolean);
  const times = (Array.isArray(legs) ? legs : [legs]).map(legTimes);
  const amount = offer.total_amount ?? offer.price ?? offer.amount ?? offer.total_price;

  return {
    source: "soar",
    ticketType: "single_ticket",
    airline: offer.airline || offer.carrier || offer.airline_name || "לא ידוע",
    totalAmount: amount != null ? Number(amount) : null,
    currency: offer.currency || "USD",
    stops: offer.stops ?? offer.stop_count ?? 0,
    hasCheckedBag: hasBaggage(offer, "checked"),
    hasCarryOn: hasBaggage(offer, "carry_on"),
    times,
  };
}
