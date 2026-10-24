import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLinks, formatSkyscannerDate } from "../lib/links.js";
import { resolveDestination } from "../lib/destinations.js";
import { shabbatWarning } from "../lib/shabbat.js";
import { seasonTip } from "../lib/season.js";

test("formatSkyscannerDate converts YYYY-MM-DD to YYMMDD", () => {
  assert.equal(formatSkyscannerDate("2026-08-03"), "260803");
});

test("buildLinks builds round-trip URLs for a known destination", () => {
  const destination = resolveDestination("רומא");
  const links = buildLinks({
    destination,
    departDate: "2026-08-03",
    returnDate: "2026-08-10",
  });
  assert.equal(
    links.googleUrl,
    "https://www.google.com/travel/flights?q=Flights%20from%20TLV%20to%20Rome%20on%202026-08-03%20returning%202026-08-10&curr=ILS&gl=IL&hl=he"
  );
  assert.equal(
    links.skyscannerUrl,
    "https://www.skyscanner.co.il/transport/flights/tlv/rome/260803/260810/"
  );
  assert.equal(
    links.kayakUrl,
    "https://il.kayak.com/flights/TLV-ROM/2026-08-03/2026-08-10?sort=price_a"
  );
});

test("buildLinks builds one-way URLs when there is no return date", () => {
  const destination = resolveDestination("larnaca");
  const links = buildLinks({
    destination,
    departDate: "2026-08-03",
    returnDate: null,
  });
  assert.match(links.skyscannerUrl, /\/tlv\/larnaca\/260803\/$/);
  assert.doesNotMatch(links.kayakUrl, /\/2026-08-03\/2026/);
});

test("resolveDestination matches Hebrew and English names case-insensitively", () => {
  assert.equal(resolveDestination("ROME").iata, "ROM");
  assert.equal(resolveDestination("rome").iata, "ROM");
  assert.equal(resolveDestination("רומא").iata, "ROM");
});

test("resolveDestination falls back to a raw 3-letter IATA code", () => {
  const dest = resolveDestination("fco");
  assert.deepEqual(dest, { iata: "FCO", skyscanner: "fco", google: "FCO" });
});

test("resolveDestination returns null for unknown free text", () => {
  assert.equal(resolveDestination("איזה מקום מוזר"), null);
});

test("shabbatWarning flags Friday and Saturday dates", () => {
  assert.match(shabbatWarning("2026-08-07", "test"), /שישי/); // Friday
  assert.match(shabbatWarning("2026-08-08", "test"), /שבת/); // Saturday
  assert.equal(shabbatWarning("2026-08-09", "test"), null); // Sunday
});

test("seasonTip returns a tip for every month", () => {
  for (let m = 1; m <= 12; m++) {
    const dateStr = `2026-${String(m).padStart(2, "0")}-15`;
    assert.ok(seasonTip(dateStr), `expected a tip for month ${m}`);
  }
});
