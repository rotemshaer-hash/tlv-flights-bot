// Conservative adapter: never infer fare basis, currency, baggage or availability.
export function extractOffers(result) {
  if (!result || result.isError || result.structuredContent?.mode === 'test') return [];
  function unpack(value) {
    if (value?.mode === 'test' || value?.error) return [];
    if (!value) return [];
    if (Array.isArray(value)) {
      const blocks = value.filter(v => v?.type === 'text');
      if (blocks.length) return blocks.flatMap(v => { try { return unpack(JSON.parse(v.text)); } catch { return []; } });
      return value.filter(v => v && typeof v === 'object');
    }
    for (const key of ['offers', 'flights', 'results', 'data']) {
      if (value[key]) return unpack(value[key]);
    }
    if (value.total_amount !== undefined || value.price !== undefined) return [value];
    return [];
  }
  const structured = unpack(result.structuredContent);
  return structured.length ? structured : unpack(result.content ?? result);
}

export function normalizeOffer(raw, requestedPassengers, requestPassengers = null) {
  const price = raw.total_amount ?? raw.total_price ?? raw.price ?? raw.amount;
  const candidate = typeof price === 'object' && price !== null ? price.amount ?? price.total : price;
  const amount = candidate === null || candidate === '' ? NaN : Number(candidate);
  const currency = String(raw.total_currency ?? raw.currency ?? price?.currency ?? '').toUpperCase();
  const slices = Array.isArray(raw.slices) ? raw.slices : [];
  const segments = slices.flatMap(s => s.segments ?? []);
  const counts = slices.map(s => Array.isArray(s.segments) && s.segments.length ? s.segments.length - 1 : null);
  const explicitStops = raw.stops ?? raw.stop_count;
  const stops = counts.length && counts.every(n => n !== null) ? Math.max(...counts)
    : Number.isInteger(explicitStops) && explicitStops >= 0 ? explicitStops : null;
  const airline = raw.owner?.name ?? raw.airline?.name ?? raw.airline ?? raw.carrier?.name ?? raw.carrier
    ?? segments[0]?.marketing_carrier?.name ?? segments[0]?.carrier_iata;
  // The adapter retains the count it sent to the provider. A contradictory
  // explicit response count wins; unknown third-party prices stay unclassified.
  const passengerCount = Array.isArray(raw.passengers) ? raw.passengers.length : raw.passenger_count ?? requestPassengers;
  const groupTotal = (raw.total_amount !== undefined || raw.total_price !== undefined || raw.price_basis === 'total')
    && passengerCount === requestedPassengers;
  const perPerson = raw.price_basis === 'per_person';
  const valid = Number.isFinite(amount) && amount > 0 && currency === 'USD';
  return {
    amount: valid ? amount : null, currency,
    totalUsd: valid ? groupTotal ? amount : perPerson ? amount * requestedPassengers : null : null,
    basis: groupTotal ? 'total' : perPerson ? 'per_person' : 'unknown',
    airline: typeof airline === 'string' ? airline.slice(0, 100) : 'חברת תעופה לא צוינה',
    seller: riftCheckout(raw.checkout_url) ? 'Rift' : null,
    refundable: typeof raw.conditions?.refundable === 'boolean' ? raw.conditions.refundable : null,
    changeable: typeof raw.conditions?.changeable === 'boolean' ? raw.conditions.changeable : null,
    fareBrand: slices.map(s=>s.fare_brand ?? s.cabin_class).filter(v=>typeof v==='string').join(' / ').slice(0,100) || null,
    flightNumbers: segments.map(s=>{const code=s.marketing_carrier?.iata_code ?? s.carrier_iata ?? '';const n=String(s.flight_number ?? '');return n ? (n.startsWith(code)?n:code+n) : null;}).filter(Boolean),
    stops, expiresAt: raw.expires_at ?? null,
    bookable: raw.bookable !== false,
    checkoutUrl: safeCheckout(raw.checkout_url),
    itinerary: slices.map(s => `${s.origin?.iata_code ?? s.origin ?? '?'} → ${s.destination?.iata_code ?? s.destination ?? '?'} | ${s.departure ?? s.segments?.[0]?.departing_at ?? '?'} → ${s.arrival ?? s.segments?.at(-1)?.arriving_at ?? '?'}`).join('\n').slice(0, 600),
    checkedBags: Number.isInteger(raw.baggage_checked) ? raw.baggage_checked : null,
    carryOnBags: Number.isInteger(raw.baggage_carry_on) ? raw.baggage_carry_on : null,
    legs: slices.map(s => ({origin:s.origin?.iata_code ?? s.origin, destination:s.destination?.iata_code ?? s.destination, departure:s.departure ?? s.segments?.[0]?.departing_at ?? s.segments?.[0]?.departure ?? null, arrival:s.arrival ?? s.segments?.at(-1)?.arriving_at ?? s.segments?.at(-1)?.arrival ?? null, duration:s.duration ?? null})),
  };
}

export function selectOffers(result, data, rate, now = Date.now()) {
  const offers = extractOffers(result).map(o => normalizeOffer(o, data.passengers, result.searchRequest?.passengers))
    .filter(o => o.bookable)
    .filter(o => !o.expiresAt || (Number.isFinite(Date.parse(o.expiresAt)) && Date.parse(o.expiresAt) > now))
    .filter(o => !data.directOnly || o.stops === 0)
    .filter(o => data.maxStops === undefined || (o.stops !== null && o.stops <= data.maxStops))
    .filter(o => !data.strictBag || (o.checkedBags !== null && o.checkedBags >= 1))
    .filter(o => !data.budget || (rate && o.totalUsd !== null && o.totalUsd * rate <= data.budget));
  return offers.sort((a, b) => (a.totalUsd ?? Infinity) - (b.totalUsd ?? Infinity));
}

export function formatOffers(result, data, rate) {
  if (result?.isError) return '⚠️ מקור המחירים החזיר שגיאה. אפשר לבדוק בקישורי ההשוואה.';
  const offers = selectOffers(result, data, rate).slice(0, 3);
  if (!offers.length) return 'לא נמצאו הצעות מאומתות שעומדות בסינון בתשובה שהתקבלה. אין בכך הוכחה שאין טיסות מתאימות. נסה להרחיב את החיפוש או לבדוק בקישורים.';
  return ['💰 הצעות ממקור Soar — המחיר עשוי להשתנות:', ...offers.map((o, i) => {
    const price = o.amount === null ? 'מחיר/מטבע לא אומתו' : `$${o.amount.toFixed(2)}` + (rate ? ` ≈ ₪${Math.round(o.amount * rate)}` : ' (המרה לשקל לא זמינה)');
    const basis = o.basis === 'total' ? `מחיר כולל לפי בקשת ${data.passengers} נוסעים` : o.basis === 'per_person' ? 'לאדם' : 'בסיס המחיר ומספר הנוסעים לא אומתו — אין לחשב מכאן מחיר לקבוצה';
    const total = o.totalUsd !== null ? `\nסה״כ להרכב: $${o.totalUsd.toFixed(2)}${rate ? ` ≈ ₪${Math.round(o.totalUsd * rate)}` : ''}` : '';
    return `${i + 1}. ${o.airline}\n${price} — ${basis}${total}\n${o.stops === null ? 'מספר עצירות לא ידוע' : o.stops === 0 ? 'ישיר בכל כיוון' : `עד ${o.stops} עצירות לכיוון`}\n${o.itinerary}\nמזוודות רשומות לפי הספק: ${o.checkedBags ?? 'לא ידוע'}. תנאי הכבודה והשינוי דורשים בדיקה בהזמנה.`;
  }), rate ? `שער המרה שדווח משירות המט״ח: ${rate.toFixed(3)}. הסכום בשקלים להמחשה, ללא עמלת כרטיס.` : '',
  'כפתורי ההצעה מגיעים מהספק. יש לאמת מחיר, נוסעים וכבודה לפני תשלום. קישורי ההשוואה פותחים חיפוש חדש.'].filter(Boolean).join('\n\n');
}

function safeCheckout(value) {
  // Temporarily disabled after an owner-reported TLS certificate name mismatch.
  // Never rewrite the hostname or bypass browser certificate checks.
  return null;
}
function riftCheckout(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && ['rift.co', 'www.rift.co'].includes(u.hostname) && !u.username && !u.password ? u.href : null; }
  catch { return null; }
}
export function offerButtons(result, data, rate) {
  return selectOffers(result, data, rate).slice(0, 3).flatMap((o, i) => o.checkoutUrl
    ? [[{ text: `פתיחת הצעה ${i + 1} אצל הספק`, url: o.checkoutUrl }]] : []);
}

export function providerPayload(result) {
 if (result?.structuredContent) return result.structuredContent;
 for (const block of result?.content ?? []) {
   if (block.type === 'text') { try { return JSON.parse(block.text); } catch {} }
 }
 return result?.offers ? result : null;
}
