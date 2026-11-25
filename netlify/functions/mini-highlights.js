import { LEAGUES, leagueLabel } from '../../lib/leagues.js';
import { fetchLeagueHighlights, recapTeams } from '../../lib/match-sources.js';
import { cardData } from '../../lib/match-card.js';
import { json } from '../../lib/security.js';

const TEAM_LEAGUES = new Set(['israel','israel-national']);
const DAY = 24*60*60*1000;

// The edge answers straight away with its saved copy and refreshes it behind
// the scenes. A league with nothing new for three days (a break, or no
// national-team window) is refreshed every 30 minutes instead of every 2.
export function cdnCache(highlights, now = Date.now()) {
  const dates = highlights.map(v=>Date.parse(v.published)||Date.parse(v.firstSeen)||0).filter(Boolean);
  // Undated lists can't be judged, so they keep the short refresh.
  const quiet = !highlights.length || (dates.length===highlights.length && Math.max(...dates) < now - 3*DAY);
  return `public, s-maxage=${quiet?1800:120}, stale-while-revalidate=${quiet?86400:3600}`;
}

export default async request => {
  if (request.method !== 'GET') return json({error:'method_not_allowed'},405);
  const key = new URL(request.url).searchParams.get('league');
  if (!key) return json({leagues:LEAGUES.map(league=>({key:league.key,label:leagueLabel(league)}))});
  const league = LEAGUES.find(league=>league.key===key);
  if (!league) return json({error:'unknown_league'},404);
  const params = new URL(request.url).searchParams;
  const team = TEAM_LEAGUES.has(league.key) ? (params.get('team')||'').slice(0,60) : '';
  try {
    // A single club's view reaches further back than the league's two newest rounds.
    const result = await fetchLeagueHighlights(league,league.key==='uefa-national'||team?50:15,fetch,team?{rounds:6}:{});
    const teams = TEAM_LEAGUES.has(league.key)
      ? [...new Set(result.highlights.flatMap(video=>recapTeams(video.title)))].sort((a,b)=>a.localeCompare(b,'he')) : undefined;
    const highlights = result.highlights.filter(video=>!team||recapTeams(video.title).includes(team)).map(video=>({...cardData(league,video),
      availabilityUnverified:!!video.availabilityUnverified}));
    const diagnostic=new URL(request.url).searchParams.get('source_check')==='1';
    return Response.json({highlights,...(teams?{teams}:{}),...(diagnostic?{sourceHealth:result.sourceHealth}: {})},{headers:{'cache-control':'public, max-age=60','netlify-cdn-cache-control':cdnCache(result.highlights),'netlify-vary':'query=league|source_check|team'}});
  } catch {
    return json({error:'source_unavailable'},502);
  }
};
