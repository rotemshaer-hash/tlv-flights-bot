// Live exchange rates, read fresh every call - never hardcode or guess them.
// open.er-api.com is a free, keyless, no-signup public rate API, rates
// relative to USD.

export async function getRates(fetchImpl = fetch) {
  const res = await fetchImpl("https://open.er-api.com/v6/latest/USD");
  if (!res.ok) {
    throw new Error(`FX fetch failed: ${res.status}`);
  }
  const data = await res.json();
  if (!data?.rates?.ILS) {
    throw new Error("FX response missing ILS rate");
  }
  return data.rates;
}

export function convertToIls(amount, currency, rates) {
  if (currency === "ILS") return amount;
  const usd = currency === "USD" ? amount : amount / rates[currency];
  return usd * rates.ILS;
}

export async function getUsdToIls(fetchImpl = fetch) {
  const rates = await getRates(fetchImpl);
  return rates.ILS;
}
