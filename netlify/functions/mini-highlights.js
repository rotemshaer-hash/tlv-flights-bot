import { LEAGUES, leagueLabel } from '../../lib/leagues.js';
import { fetchLeagueHighlights } from '../../lib/match-sources.js';
import { cardData } from '../../lib/match-card.js';
import { json } from '../../lib/security.js';

export default async request => {
  if (request.method !== 'GET') return json({error:'method_not_allowed'},405);
  const key = new URL(request.url).searchParams.get('league');
  if (!key) return json({leagues:LEAGUES.map(league=>({key:league.key,label:leagueLabel(league)}))});
  const league = LEAGUES.find(league=>league.key===key);
  if (!league) return json({error:'unknown_league'},404);
  try {
    const result = await fetchLeagueHighlights(league,league.key==='uefa-national'?50:15);
    const highlights = result.highlights.map(video=>({...cardData(league,video),
      availabilityUnverified:!!video.availabilityUnverified}));
    const diagnostic=new URL(request.url).searchParams.get('source_check')==='1';
    return Response.json({highlights,...(diagnostic?{sourceHealth:result.sourceHealth}: {})},{headers:{'cache-control':'public, max-age=60','netlify-cdn-cache-control':'public, s-maxage=120, stale-while-revalidate=300','netlify-vary':'query=league|source_check'}});
  } catch {
    return json({error:'source_unavailable'},502);
  }
};
