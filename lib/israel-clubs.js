// Israeli clubs go by several names in headlines: Sport 5's table writes
// "הפועל תל אביב", the IPFL "הפועל ת"א", a headline "לסכנין" or "בית"ר".
// Names come from Sport 5's fixture table, so a new season needs no list.
const GENERIC = new Set(['מכבי', 'הפועל', 'בני', 'עירוני', 'מ.ס.', 'ספורטינג']);
const ABBREVIATIONS = [['תל אביב', 'ת"א'], ['באר שבע', 'ב"ש'], ['פתח תקוה', 'פ"ת'], ['רמת גן', 'ר"ג'],
  ['קרית שמונה', 'ק"ש'], ['ירושלים', 'י-ם'], ['כפר סבא', 'כפ"ס'], ['ראשון לציון', 'ראשל"צ']];
const H = 3600000;

export const plainHe = s => String(s || '').replace(/''/g, '"').replace(/[״“”]/g, '"').replace(/[’‘`׳]/g, "'")
  .replace(/קריית/g, 'קרית').replace(/תקווה/g, 'תקוה').replace(/\s+/g, ' ').trim();
const phrase = v => new RegExp(`(^|[^\\p{L}])[והבלמשכ]?${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'u');

function variants(name, all) {
  const n = plainHe(name), out = new Set([n]);
  const abbreviate = s => { for (const [full, short] of ABBREVIATIONS) if (s.includes(full)) out.add(s.replace(full, short)); };
  abbreviate(n);
  // Sport 1 shortens Hapoel: "הפ' חיפה".
  if (n.startsWith('הפועל ')) for (const v of [...out]) out.add(v.replace(/^הפועל /, "הפ' "));
  const words = n.split(' ');
  if (words.length > 1 && GENERIC.has(words[0])) {
    // "בני סכנין" → "סכנין", unless another club shares it ("חיפה").
    const rest = words.slice(1).join(' ');
    if (all.filter(o => o === rest || o.endsWith(' ' + rest)).length === 1) { out.add(rest); abbreviate(rest); }
  } else if (words.length > 1 && all.filter(o => o.startsWith(words[0] + ' ')).length === 1) {
    out.add(words[0]); // "בית"ר"
  }
  return [...out];
}

// Which of the fixture table's clubs a text names, in the table's spelling.
export function israeliTeams(names) {
  const all = [...new Set(names.map(plainHe))];
  const table = all.flatMap(club => variants(club, all).map(v => ({club, v, re: phrase(v)})))
    .sort((a, b) => b.v.length - a.v.length);
  return text => {
    let t = plainHe(text);
    const found = new Set();
    for (const {club, v, re} of table) if (re.test(t)) { found.add(club); t = t.replace(re, (m, pre) => pre + ' '.repeat(m.length - pre.length)); }
    return [...found];
  };
}

const dayStart = day => Date.parse(`${day}T00:00:00+02:00`);
// The game a recap is about: both clubs named, and seen during the game's
// round (a finished game in Sport 5's table has a date but no time).
export function gameOf(title, fixtures, teamsOf, now = Date.now()) {
  const named = teamsOf(title);
  return fixtures.find(f => named.includes(plainHe(f.home)) && named.includes(plainHe(f.away)) && (f.kickoff
    ? now >= Date.parse(f.kickoff) - H && now <= Date.parse(f.kickoff) + 54 * H
    : now >= dayStart(f.day) && now <= dayStart(f.day) + 78 * H)) || null;
}
export const gameKey = (league, f) => `il:${league}:${plainHe(f.home)}|${plainHe(f.away)}|${(f.kickoff || f.day).slice(0, 10)}`;
