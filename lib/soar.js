// Live flight offers from the Soar flight-search MCP server. Soar has
// already completed its own live/verified access to Duffel's inventory,
// so we get real prices through them without going through any KYC or
// identity-verification process ourselves - we only ever search and
// display, never book (see the israeli-flight-finder skill's "Never
// Invent a Price" principle and Soar's own gotchas: never call a
// booking tool, and treat this as one source, not the whole market).
//
// No API key, USD only, 5/min & 30/hr per-IP rate limit. Confirmed shape
// of one real offer (26.10.2026, TLV-MXP):
//   { id, total_amount, total_currency, bookable,
//     slices: [{ origin, destination, departure, arrival, stops,
//                 duration, cabin_class, fare_brand,
//                 segments: [{ origin, destination, departure, arrival,
//                              duration, carrier_iata, flight_number,
//                              cabin_class, baggage_carry_on,
//                              baggage_checked }] }] }
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const SOAR_URL = "https://mcp.flysoar.ai/mcp";

// Common carriers on TLV routes - falls back to the raw IATA code (still
// useful on its own) when a code isn't in this list.
const CARRIER_NAMES = {
  LY: "אל על",
  "6H": "ישראייר",
  IZ: "ארקיע",
  W6: "Wizz Air",
  W4: "Wizz Air Malta",
  FZ: "flydubai",
  TK: "Turkish Airlines",
  LH: "Lufthansa",
  LX: "SWISS",
  OS: "Austrian",
  SN: "Brussels Airlines",
  A3: "Aegean",
  AF: "Air France",
  EY: "Etihad",
  BA: "British Airways",
  IB: "Iberia",
  EK: "Emirates",
  AZ: "ITA Airways",
};

export async function searchFlights({ origin, destination, departDate, returnDate, passengers }) {
  const { offers } = await searchFlightsRaw({ origin, destination, departDate, returnDate, passengers });
  return offers.map(normalizeSoarOffer);
}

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

function clockTime(isoDatetime) {
  const match = isoDatetime?.match(/T(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : null;
}

function sliceTimes(slice) {
  if (!slice?.departure || !slice?.arrival) return null;
  return { depart: clockTime(slice.departure) || "?", arrive: clockTime(slice.arrival) || "?" };
}

export function normalizeSoarOffer(offer) {
  const slices = offer.slices || [];
  const stops = Math.max(0, ...slices.map((s) => s.stops ?? (s.segments?.length || 1) - 1), 0);

  const firstCarrierCode = slices[0]?.segments?.[0]?.carrier_iata;
  const airline = (firstCarrierCode && CARRIER_NAMES[firstCarrierCode]) || firstCarrierCode || "לא ידוע";

  const allSegments = slices.flatMap((s) => s.segments || []);
  const hasCheckedBag = allSegments.some((seg) => Number(seg.baggage_checked) > 0);
  const hasCarryOn = allSegments.some((seg) => Number(seg.baggage_carry_on) > 0);

  return {
    source: "soar",
    ticketType: "single_ticket",
    airline,
    totalAmount: offer.total_amount != null ? Number(offer.total_amount) : null,
    currency: offer.total_currency || "USD",
    stops,
    hasCheckedBag,
    hasCarryOn,
    times: slices.map(sliceTimes),
  };
}
