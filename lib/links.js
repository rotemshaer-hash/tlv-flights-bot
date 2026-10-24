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
