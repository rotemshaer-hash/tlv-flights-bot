// Builds the pre-filled, click-ready search URLs for Google Flights,
// Skyscanner, and KAYAK from TLV, per the verified URL patterns in the
// israeli-flight-finder skill. Never guesses filter query params.

export function formatSkyscannerDate(dateStr) {
  const [y, m, d] = dateStr.split("-");
  return `${y.slice(2)}${m}${d}`;
}

export function buildLinks({ destination, departDate, returnDate }) {
  const { iata, skyscanner, google } = destination;
  const oneWay = !returnDate;

  const googleQuery = oneWay
    ? `Flights from TLV to ${google} on ${departDate}`
    : `Flights from TLV to ${google} on ${departDate} returning ${returnDate}`;
  const googleUrl = `https://www.google.com/travel/flights?q=${encodeURIComponent(
    googleQuery
  )}&curr=ILS&gl=IL&hl=he`;

  const skyOut = formatSkyscannerDate(departDate);
  const skyscannerUrl = oneWay
    ? `https://www.skyscanner.co.il/transport/flights/tlv/${skyscanner}/${skyOut}/`
    : `https://www.skyscanner.co.il/transport/flights/tlv/${skyscanner}/${skyOut}/${formatSkyscannerDate(
        returnDate
      )}/`;

  const kayakUrl = oneWay
    ? `https://il.kayak.com/flights/TLV-${iata}/${departDate}?sort=price_a`
    : `https://il.kayak.com/flights/TLV-${iata}/${departDate}/${returnDate}?sort=price_a`;

  return { googleUrl, skyscannerUrl, kayakUrl };
}

// Route/date links only. Passenger, cabin and baggage settings must be
// verified on each external site; these URLs are not price observations.
export function buildComparisonLinks(query) {
  const code = String(query.destination ?? '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return [];
  const links = buildLinks({destination: {iata:code,skyscanner:code.toLowerCase(),google:code},departDate:query.date,returnDate:query.returnDate});
  return [
    {name:'Google Flights',url:links.googleUrl},
    {name:'Skyscanner',url:links.skyscannerUrl},
    {name:'KAYAK',url:links.kayakUrl},
  ];
}
