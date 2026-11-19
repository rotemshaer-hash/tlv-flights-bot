import { YOUTUBE_LEAGUES } from '../../lib/leagues.js';
import { fetchHighlights } from '../../lib/youtube.js';
export default async req=>{
 if(req.method!=='GET')return new Response('Method not allowed',{status:405});
 const report=Object.fromEntries(await Promise.all(YOUTUBE_LEAGUES.map(async league=>{
  try {const data=await fetchHighlights(league.channelId,15,fetch,league.roundPlaylist?{roundPlaylist:league.roundPlaylist}:{});return [league.key,{ok:true,total:data.total,highlights:data.highlights.length}];}
  catch {return [league.key,{ok:false}];}
 })));
 return Response.json(report,{headers:{'cache-control':'public, max-age=60','x-content-type-options':'nosniff'}});
};
export const config={rateLimit:{action:'rate_limit',aggregateBy:'ip',windowSize:60,windowLimit:10}};
