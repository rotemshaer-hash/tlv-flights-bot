// Common destinations from Ben Gurion (TLV). Keys are matched case-insensitively
// (Hebrew is unaffected by lowercasing). Unknown destinations fall back to a
// raw 3-letter IATA code typed by the traveler (see resolveDestination).
const DESTINATIONS = {
  "רומא": { iata: "ROM", skyscanner: "rome", google: "Rome" },
  "rome": { iata: "ROM", skyscanner: "rome", google: "Rome" },
  "מילאנו": { iata: "MIL", skyscanner: "milan", google: "Milan" },
  "milan": { iata: "MIL", skyscanner: "milan", google: "Milan" },
  "פריז": { iata: "PAR", skyscanner: "paris", google: "Paris" },
  "paris": { iata: "PAR", skyscanner: "paris", google: "Paris" },
  "לונדון": { iata: "LON", skyscanner: "london", google: "London" },
  "london": { iata: "LON", skyscanner: "london", google: "London" },
  "אתונה": { iata: "ATH", skyscanner: "athens", google: "Athens" },
  "athens": { iata: "ATH", skyscanner: "athens", google: "Athens" },
  "לרנקה": { iata: "LCA", skyscanner: "larnaca", google: "Larnaca" },
  "larnaca": { iata: "LCA", skyscanner: "larnaca", google: "Larnaca" },
  "ברצלונה": { iata: "BCN", skyscanner: "barcelona", google: "Barcelona" },
  "barcelona": { iata: "BCN", skyscanner: "barcelona", google: "Barcelona" },
  "מדריד": { iata: "MAD", skyscanner: "madrid", google: "Madrid" },
  "madrid": { iata: "MAD", skyscanner: "madrid", google: "Madrid" },
  "ברלין": { iata: "BER", skyscanner: "berlin", google: "Berlin" },
  "berlin": { iata: "BER", skyscanner: "berlin", google: "Berlin" },
  "מינכן": { iata: "MUC", skyscanner: "munich", google: "Munich" },
  "מיונכן": { iata: "MUC", skyscanner: "munich", google: "Munich" },
  "munich": { iata: "MUC", skyscanner: "munich", google: "Munich" },
  "אמסטרדם": { iata: "AMS", skyscanner: "amsterdam", google: "Amsterdam" },
  "amsterdam": { iata: "AMS", skyscanner: "amsterdam", google: "Amsterdam" },
  "וינה": { iata: "VIE", skyscanner: "vienna", google: "Vienna" },
  "vienna": { iata: "VIE", skyscanner: "vienna", google: "Vienna" },
  "בודפשט": { iata: "BUD", skyscanner: "budapest", google: "Budapest" },
  "budapest": { iata: "BUD", skyscanner: "budapest", google: "Budapest" },
  "פראג": { iata: "PRG", skyscanner: "prague", google: "Prague" },
  "prague": { iata: "PRG", skyscanner: "prague", google: "Prague" },
  "וארשה": { iata: "WAW", skyscanner: "warsaw", google: "Warsaw" },
  "warsaw": { iata: "WAW", skyscanner: "warsaw", google: "Warsaw" },
  "בנגקוק": { iata: "BKK", skyscanner: "bangkok", google: "Bangkok" },
  "bangkok": { iata: "BKK", skyscanner: "bangkok", google: "Bangkok" },
  "ניויורק": { iata: "NYC", skyscanner: "new-york", google: "New York" },
  "ניו יורק": { iata: "NYC", skyscanner: "new-york", google: "New York" },
  "new york": { iata: "NYC", skyscanner: "new-york", google: "New York" },
  "דובאי": { iata: "DXB", skyscanner: "dubai", google: "Dubai" },
  "dubai": { iata: "DXB", skyscanner: "dubai", google: "Dubai" },
  "טביליסי": { iata: "TBS", skyscanner: "tbilisi", google: "Tbilisi" },
  "tbilisi": { iata: "TBS", skyscanner: "tbilisi", google: "Tbilisi" },
  "בטומי": { iata: "BUS", skyscanner: "batumi", google: "Batumi" },
  "batumi": { iata: "BUS", skyscanner: "batumi", google: "Batumi" },
  "ירוואן": { iata: "EVN", skyscanner: "yerevan", google: "Yerevan" },
  "yerevan": { iata: "EVN", skyscanner: "yerevan", google: "Yerevan" },
  "אנטליה": { iata: "AYT", skyscanner: "antalya", google: "Antalya" },
  "antalya": { iata: "AYT", skyscanner: "antalya", google: "Antalya" },
  "בורגס": { iata: "BOJ", skyscanner: "burgas", google: "Burgas" },
  "burgas": { iata: "BOJ", skyscanner: "burgas", google: "Burgas" },
  "סופיה": { iata: "SOF", skyscanner: "sofia", google: "Sofia" },
  "sofia": { iata: "SOF", skyscanner: "sofia", google: "Sofia" },
  "בוקרשט": { iata: "OTP", skyscanner: "bucharest", google: "Bucharest" },
  "bucharest": { iata: "OTP", skyscanner: "bucharest", google: "Bucharest" },
  "זאגרב": { iata: "ZAG", skyscanner: "zagreb", google: "Zagreb" },
  "zagreb": { iata: "ZAG", skyscanner: "zagreb", google: "Zagreb" },
  "דוברובניק": { iata: "DBV", skyscanner: "dubrovnik", google: "Dubrovnik" },
  "dubrovnik": { iata: "DBV", skyscanner: "dubrovnik", google: "Dubrovnik" },
  "סנטוריני": { iata: "JTR", skyscanner: "santorini", google: "Santorini" },
  "santorini": { iata: "JTR", skyscanner: "santorini", google: "Santorini" },
  "מיקונוס": { iata: "JMK", skyscanner: "mykonos", google: "Mykonos" },
  "mykonos": { iata: "JMK", skyscanner: "mykonos", google: "Mykonos" },
  "כרתים": { iata: "HER", skyscanner: "heraklion", google: "Heraklion" },
  "heraklion": { iata: "HER", skyscanner: "heraklion", google: "Heraklion" },
  "רודוס": { iata: "RHO", skyscanner: "rhodes", google: "Rhodes" },
  "rhodes": { iata: "RHO", skyscanner: "rhodes", google: "Rhodes" },
  "ניס": { iata: "NCE", skyscanner: "nice", google: "Nice" },
  "nice": { iata: "NCE", skyscanner: "nice", google: "Nice" },
  "ליסבון": { iata: "LIS", skyscanner: "lisbon", google: "Lisbon" },
  "lisbon": { iata: "LIS", skyscanner: "lisbon", google: "Lisbon" },
  "פורטו": { iata: "OPO", skyscanner: "porto", google: "Porto" },
  "porto": { iata: "OPO", skyscanner: "porto", google: "Porto" },
  "ציריך": { iata: "ZRH", skyscanner: "zurich", google: "Zurich" },
  "zurich": { iata: "ZRH", skyscanner: "zurich", google: "Zurich" },
  "ג'נבה": { iata: "GVA", skyscanner: "geneva", google: "Geneva" },
  "geneva": { iata: "GVA", skyscanner: "geneva", google: "Geneva" },
  "קופנהגן": { iata: "CPH", skyscanner: "copenhagen", google: "Copenhagen" },
  "copenhagen": { iata: "CPH", skyscanner: "copenhagen", google: "Copenhagen" },
  "שטוקהולם": { iata: "STO", skyscanner: "stockholm", google: "Stockholm" },
  "stockholm": { iata: "STO", skyscanner: "stockholm", google: "Stockholm" },
  "דבלין": { iata: "DUB", skyscanner: "dublin", google: "Dublin" },
  "dublin": { iata: "DUB", skyscanner: "dublin", google: "Dublin" },
  "בריסל": { iata: "BRU", skyscanner: "brussels", google: "Brussels" },
  "brussels": { iata: "BRU", skyscanner: "brussels", google: "Brussels" },
};

// Additional city names and common spelling variants. Countries are not cities.
const EXTRA_CITIES = [
  ['פרנקפורט', 'Frankfurt', 'FRA'], ['שטוטגרט', 'Stuttgart', 'STR'],
  ['המבורג', 'Hamburg', 'HAM'], ['דיסלדורף', 'Dusseldorf', 'DUS'],
  ['קלן', 'Cologne', 'CGN'], ['נירנברג', 'Nuremberg', 'NUE'],
  ['זלצבורג', 'Salzburg', 'SZG'], ['אינסברוק', 'Innsbruck', 'INN'],
  ['גראץ', 'Graz', 'GRZ'], ['מנילה', 'Manila', 'MNL'],
  ['סבו', 'Cebu', 'CEB'], ['פוקט', 'Phuket', 'HKT'],
  ['אבו דאבי', 'Abu Dhabi', 'AUH'], ['ורונה', 'Verona', 'VRN'],
  ['ונציה', 'Venice', 'VCE'], ['נאפולי', 'Naples', 'NAP'],
  ['בולוניה', 'Bologna', 'BLQ'], ['מנצסטר', 'Manchester', 'MAN'],
  ['אדינבורו', 'Edinburgh', 'EDI'], ['אוסלו', 'Oslo', 'OSL'],
  ['הלסינקי', 'Helsinki', 'HEL'], ['קרקוב', 'Krakow', 'KRK'],
  ['לוס אנגלס', 'Los Angeles', 'LAX'], ['מיאמי', 'Miami', 'MIA'],
  ['טורונטו', 'Toronto', 'YYZ'], ['סינגפור', 'Singapore', 'SIN'],
  ['הונג קונג', 'Hong Kong', 'HKG'], ['סיאול', 'Seoul', 'ICN'],
];
for (const [he, en, iata] of EXTRA_CITIES) {
  const entry = { iata, skyscanner: en.toLowerCase().replaceAll(' ', '-'), google: en };
  DESTINATIONS[he] = entry;
  DESTINATIONS[en.toLowerCase()] = entry;
}
function normalizeName(input) {
  return String(input ?? '').normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '')
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[׳’‘`]/g, "'").replace(/[-־]/g, ' ').trim().replace(/\s+/g, ' ').toLowerCase();
}
const ALIASES = {'מינכן':'munich','מונכן':'munich','münchen':'munich','munchen':'munich',
  'ווינה':'vienna','wien':'vienna','ורשה':'warsaw','פאריז':'paris','מילן':'milan',
  'ג׳נבה':'geneva','זנבה':'geneva','דוסלדורף':'dusseldorf','düsseldorf':'dusseldorf',
  "מנצ'סטר":'manchester','קראקוב':'krakow'};
const NORMALIZED = new Map(Object.entries(DESTINATIONS).map(([name, value]) => [normalizeName(name), value]));
for (const [name, target] of Object.entries(ALIASES)) NORMALIZED.set(normalizeName(name), DESTINATIONS[target]);
export function cityNameForCode(code){return Object.values(DESTINATIONS).find(d=>d.iata===code)?.google??null;}
export const destinationNames = Object.keys(DESTINATIONS).filter(name => /[א-ת]/.test(name));

export function resolveDestination(input) {
  const key = normalizeName(input);
  if (NORMALIZED.has(key)) return NORMALIZED.get(key);
  const code = key.toUpperCase();
  if (/^[A-Z]{3}$/.test(code)) {
    return { iata: code, skyscanner: code.toLowerCase(), google: code };
  }
  return null;
}

export function destinationLabel(code){return Object.entries(DESTINATIONS).find(([name,d])=>d.iata===code&&/[א-ת]/.test(name))?.[0]??code;}
