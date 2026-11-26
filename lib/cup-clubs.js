import { feedUrl, parseFeed } from './youtube.js';
import { israelAvailableVideos } from './national-youtube-api.js';
import { cupTeams } from './uefa-cups.js';

const H = 3600000;
// Club channels checked on 26.11.2026 (they post match highlights). `he` is
// the club's name as Sport 5's fixture table writes it.
export const CUP_CLUBS = {
  europa: [
    {id: 'UCKcx1uK38H4AOkmfv4ywlrg', name: 'AC Milan', he: 'מילאן'},
    {id: 'UCLzKhsxrExAC6yAdtZ-BOWw', name: 'Juventus', he: 'יובנטוס'},
    {id: 'UC_DjAsoxu-gvjAahj0yiZJw', name: 'Bayer 04 Leverkusen', he: 'לברקוזן'},
    {id: 'UCBN-bb-hE7jYlcp4exwXRsQ', name: 'Celtic FC', he: 'סלטיק'},
    {id: 'UCWB9N0012fG6bGyj486Qxmg', name: 'Crystal Palace', he: 'קריסטל פאלאס'},
    {id: 'UCeOCuVSSweaEj6oVtJZEKQw', name: 'AFC Bournemouth', he: "בורנמות'"},
    {id: 'UCrw-7k6yJc0EMJdf-0BAkoQ', name: 'Sunderland AFC', he: 'סנדרלנד'},
    {id: 'UCkNMta6lLRCaOuXl3t9iG-w', name: 'Real Sociedad', he: 'ריאל סוסיאדד'},
    {id: 'UCCJLVZYqRb_85b2Flpg04cg', name: 'RC Celta', he: 'סלטה ויגו'},
    {id: 'UCLJVUlpsxZcIMECVDcZaM2g', name: 'Beşiktaş JK', he: 'בשיקטאש'},
  ],
  conference: [
    {id: 'UCGpf7WX7R1one-NwOvg_PbQ', name: 'AFC Ajax', he: 'אייאקס'},
    {id: 'UCf-cpC9WAdOsas19JHipukA', name: 'Brighton & Hove Albion', he: 'ברייטון'},
    {id: 'UCHy548EHHX9f-ETJlm18Jiw', name: 'AS Monaco', he: 'מונאקו'},
    {id: 'UC0R-isVeRhMDe3vFTWP5Spg', name: 'Atalanta', he: 'אטאלנטה'},
    {id: 'UC_atVJpGbIdjIa9OC6E3yJA', name: 'SC Freiburg', he: 'פרייבורג'},
    {id: 'UCywIk9gmEzBbjE7cGT0FG8Q', name: 'FC Twente', he: 'טוונטה'},
    {id: 'UCnZoe1ncVK7ApLBPfpZ_LEA', name: 'Trabzonspor', he: 'טרבזונספור'},
    {id: 'UCp2R9JyHO-MFFR1ARzrLkMA', name: 'SC Braga', he: 'בראגה'},
    {id: 'UCgJOiX4YYaOtZAiArRPixxw', name: 'F.C. København', he: 'קופנהאגן'},
  ]
};

// Match highlights of the first team only.
export function isClubMatchHighlight(title) {
  return /highlight|özet|samenvatting|resumen|resumo|sintesi|zusammenfassung|résumé|skrót|στιγμιότυπα/i.test(title)
    && !/youth|women|femen|frauen|wsl|lionesses|\bu-?\d\d\b|jong |academy|primavera|throwback|player cam|behind|inside|preview|press|warm|re-?live|\blive\b|reaction|#shorts|goal of the|best of|top \d|compilation/i.test(title);
}

// A club's highlight counts for the cup when it went up within 30 hours after
// that club's cup game (the competition is often not in the title, and the
// club plays league games on other days). One video per game.
export async function fetchClubCupHighlights(cup, fixtures, key, fetchImpl = fetch, now = Date.now(), health = {}) {
  const clubs = CUP_CLUBS[cup] || [];
  if (!key || !clubs.length || !fixtures.length) return [];
  const teamsOf = cupTeams(fixtures);
  const gameOf = club => { const name = teamsOf(club.he)[0]; return name && fixtures.find(f => teamsOf(f.home).includes(name) || teamsOf(f.away).includes(name)); };
  const playing = clubs.map(club => ({club, game: gameOf(club)})).filter(x => x.game);
  health.clubsPlaying = playing.length;
  const feeds = await Promise.allSettled(playing.map(async ({club, game}) => {
    const res = await fetchImpl(feedUrl(club.id), {signal: AbortSignal.timeout(5000), headers: {accept: 'application/atom+xml, application/xml'}});
    if (!res.ok) return [];
    const k = Date.parse(game.kickoff);
    return parseFeed(await res.text()).filter(e => {
      const t = Date.parse(e.published);
      return /^[\w-]{11}$/.test(e.videoId) && t >= k && t <= Math.min(now, k + 30 * H) && isClubMatchHighlight(e.title);
    }).map(e => ({...e, club, game}));
  }));
  const candidates = feeds.flatMap(f => f.status === 'fulfilled' ? f.value : []);
  health.feedsFailed = feeds.filter(f => f.status !== 'fulfilled').length;
  health.candidates = candidates.length;
  if (!candidates.length) return [];
  const allowed = new Set((await israelAvailableVideos(candidates.map(c => c.videoId), key, fetchImpl)).map(v => v.id));
  health.israelAllowed = allowed.size;
  const games = new Set();
  return candidates.sort((a, b) => Date.parse(a.published) - Date.parse(b.published)).filter(v => {
    const game = `${v.game.home}|${v.game.away}`;
    if (!allowed.has(v.videoId) || games.has(game)) return false;
    games.add(game);
    return true;
  }).map(v => ({id: v.videoId, videoId: v.videoId, url: `https://youtu.be/${v.videoId}`, title: v.title,
    published: new Date(v.published).toISOString(), source: `${v.club.name} · YouTube`, requiresRegistration: false}));
}
