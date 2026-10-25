// No invented fallback rate. FX failure must not hide USD flight results.
export async function getUsdToIls(fetchImpl = fetch) {
  const res = await fetchImpl('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`FX fetch failed: ${res.status}`);
  const data = await res.json();
  const rate = Number(data?.rates?.ILS);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('FX response missing valid ILS rate');
  return rate;
}
