// Live USD->ILS rate, read fresh every call - never hardcode or guess it.
// open.er-api.com is a free, keyless, no-signup public rate API.

export async function getUsdToIls(fetchImpl = fetch) {
  const res = await fetchImpl("https://open.er-api.com/v6/latest/USD");
  if (!res.ok) {
    throw new Error(`FX fetch failed: ${res.status}`);
  }
  const data = await res.json();
  const rate = data?.rates?.ILS;
  if (!rate) {
    throw new Error("FX response missing ILS rate");
  }
  return rate;
}
