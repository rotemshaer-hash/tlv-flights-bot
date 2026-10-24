// Live flight offers from the Soar flight-search MCP server (Duffel
// inventory, no API key, USD only, 5/min & 30/hr per-IP rate limit).
// Search only - never call a booking tool from here (see the
// israeli-flight-finder skill's "Never Invent a Price" / Soar gotchas).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const SOAR_URL = "https://mcp.flysoar.ai/mcp";

export async function searchFlights({ destination, date, returnDate, passengers }) {
  const transport = new StreamableHTTPClientTransport(new URL(SOAR_URL));
  const client = new Client({ name: "tlv-flights-bot", version: "1.0.0" });
  await client.connect(transport);
  try {
    const result = await client.callTool({
      name: "soar_search_flights",
      arguments: {
        origin: "TLV",
        destination,
        date,
        return_date: returnDate,
        passengers,
        currency: "USD",
      },
    });
    return result;
  } finally {
    await client.close();
  }
}
