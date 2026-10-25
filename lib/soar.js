// Read-only Soar MCP adapter; schema checked against the provider on 2026-10-24.
// Provider quotas may change. A 14-second search deadline bounds webhook work.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const SOAR_URL = "https://mcp.flysoar.ai/mcp";

export async function searchFlights({ destination, date, returnDate, passengers, directOnly = false, maxStops, needsBag = false, cabin = "economy", passengersDetail, departureAfter, departureBefore, background = false, timeoutMs, signal }) {
  const duration = timeoutMs ?? (background ? 45000 : 14000);
  const deadline = AbortSignal.any([AbortSignal.timeout(duration), ...(signal ? [signal] : [])]);
  const transport = new StreamableHTTPClientTransport(new URL(SOAR_URL), {
    fetch: (url, init = {}) => fetch(url, { ...init,
      signal: init.signal ? AbortSignal.any([init.signal, deadline]) : deadline }),
  });
  const client = new Client({ name: "tlv-flights-bot", version: "4.0.0" });
  try {
    await client.connect(transport, { timeout: 8000 });
    const result = await client.callTool({
      name: "soar_search_flights",
      arguments: {
        origin: "TLV",
        destination,
        date,
        return_date: returnDate,
        ...(passengersDetail ? {} : { passengers }),
        currency: "USD",
        sort: "price",
        cabin,
        ...(passengersDetail ? { passengers_detail: passengersDetail } : {}),
        ...(needsBag ? { min_checked_bags: 1 } : {}),
        ...(maxStops !== undefined ? { max_stops: maxStops } : {}),
        ...(departureAfter ? { departure_after: departureAfter, time_mode: "strict" } : {}),
        ...(departureBefore ? { departure_before: departureBefore, time_mode: "strict" } : {}),
        limit: background ? 15 : 5,
        ...(directOnly ? { max_stops: 0, max_connections: 0 } : {}),
      },
    }, undefined, { timeout: Math.min(duration - 1000, background ? 40000 : 12000) });
    return { ...result, searchRequest: { passengers } };
  } finally {
    await Promise.race([client.close().catch(() => {}), new Promise(resolve => setTimeout(resolve, 200))]);
  }
}
