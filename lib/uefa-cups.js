import { clubIndexesNamed } from './sport5-recaps.js';

// The Conference League was dropped on 27.11.2026: no legal source posts its recaps.
export const UEFA_CUPS = new Set(['europa']);
const H = 3600000;
const names = fixtures => [...new Set(fixtures.flatMap(f => [f.home, f.away]))];

// Israeli clubs go by abbreviations in headlines ("בשיקטאש - ב"ש 0:1").
const ALIASES = {
  'הפועל באר שבע': ['ב"ש', 'הפועל ב"ש'], 'מכבי תל אביב': ['מכבי ת"א'], 'הפועל תל אביב': ['הפועל ת"א'],
  'בית"ר ירושלים': ['בית"ר'], 'מכבי חיפה': ['מכבי חיפה']
};
const plain = s => String(s || '').replace(/[״“”]/g, '"').replace(/[’‘`׳]/g, "'");
const named = alias => new RegExp(`(^|[^\\p{L}])[והבלמשכ]?${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'u');

// Club names, in the cup's own spelling, that a text mentions.
export function cupTeams(fixtures) {
  const teams = names(fixtures).map(plain);
  return text => {
    const t = plain(text), found = new Set([...clubIndexesNamed(t, teams)].map(i => teams[i]));
    for (const team of teams) if ((ALIASES[team] || []).some(a => named(a).test(t))) found.add(team);
    return [...found];
  };
}

// A recap counts for the cup only when it fits one of the cup's games from an
// hour before to 30 hours after kick-off. A dated live-blog clip may name one
// club ("שער! בשיקטאש עלתה ל-1:0"); an undated VOD item must name both, since
// the page's VOD list also carries older rounds ("פרנצווארוש הביסה 0:4 את
// טרבזונספור" sat there while Ferencváros played Celje).
export function cupRecaps(videos, fixtures, now = Date.now()) {
  const teamsOf = cupTeams(fixtures);
  return videos.filter(v => {
    const dated = Date.parse(v.published), t = dated || Date.parse(v.firstSeen) || now;
    const found = teamsOf(v.title);
    return fixtures.some(f => {
      const hits = [plain(f.home), plain(f.away)].filter(team => found.includes(team)).length;
      return hits >= (dated ? 1 : 2) && t >= Date.parse(f.kickoff) - H && t <= Date.parse(f.kickoff) + 30 * H;
    });
  });
}
