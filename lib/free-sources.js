// Public read-only sources, verified 2026-10-25. No credentials or paid fallback.
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {cityNameForCode} from './destinations.js';
export function octotripArguments(q){
 if(q.needsCarryOn||!['economy','business'].includes(q.cabin))return null;
 const detail=q.passengersDetail??Array.from({length:q.passengers},()=>({type:'adult'}));
 // This source accepts child counts rather than exact ages. Keep teens as adults.
 const adults=detail.filter(p=>p.type==='adult'||(p.type==='child'&&p.age>=12)).length;
 const children=detail.filter(p=>p.type==='child'&&p.age>=2&&p.age<12).length;
 const infants=detail.filter(p=>p.type==='infant_without_seat').length;
 if(adults<1||adults+children+infants!==q.passengers)return null;
 return {origin:'TLV',destination:q.destination,departure_date:q.date,...(q.returnDate?{return_date:q.returnDate}:{}),adults,children,infants,trip_class:q.cabin==='business'?'C':'Y',currency:'USD',locale:'en'};
}
function decode(result){
 if(result?.isError)throw Error('Provider error');
 if(typeof result?.structuredContent?.result==='string')return JSON.parse(result.structuredContent.result);
 for(const c of result?.content??[])if(c.type==='text'){try{return JSON.parse(c.text);}catch{}}
 throw Error('Invalid provider payload');
}
export function normalizeOctotrip(result,q,now=new Date()){
 const d=decode(result),args=octotripArguments(q);
 if(!args)return {status:'unsupported',offers:[]};
 if(d.error==='no_results')return {status:'no-matches',offers:[]};
 if(d.error||!Array.isArray(d.results))throw Error('Invalid provider search');
 // Require the provider to echo the complete requested itinerary and headcounts.
 for(const key of ['origin','destination','departure_date','adults','children','infants','trip_class','currency'])if(d.query?.[key]!==args[key])throw Error('Provider query mismatch');
 if((d.query.return_date??null)!==(args.return_date??null))throw Error('Provider return mismatch');
 const offers=d.results.filter(o=>{
  if(o.currency!=='USD'||typeof o.price!=='number'||!Number.isFinite(o.price)||o.price<=0)return false;
  if(o.outbound?.departure!=='TLV'||o.outbound?.arrival!==q.destination||o.outbound?.departure_date!==q.date)return false;
  const legs=[o.outbound];
  if(q.returnDate){if(o.return?.departure!==q.destination||o.return?.arrival!=='TLV'||o.return?.departure_date!==q.returnDate)return false;legs.push(o.return);}else if(o.return)return false;
  const max=q.directOnly?0:q.maxStops??2;
  if(legs.some(l=>!Number.isInteger(l.stops)||l.stops>max||l.stops<0))return false;
  const time=o.outbound.departure_time;
  if((q.departureAfter||q.departureBefore)&&(!/^\d{2}:\d{2}$/.test(time??'')||(q.departureAfter&&time<q.departureAfter)||(q.departureBefore&&time>q.departureBefore)))return false;
  // Baggage is free text, with no per-passenger guarantee; never claim that it
  // satisfies a required checked-bag filter.
  if(q.needsBag)return false;
  return true;
 }).sort((a,b)=>a.price-b.price).slice(0,15).map(o=>{
  let bookingUrl=null;try{const u=new URL(o.booking_url);if(u.protocol==='https:'&&u.hostname==='mcp.octotrip.app'&&u.pathname.startsWith('/flights/r/'))bookingUrl=u.href;}catch{}
  return {price:o.price,currency:'USD',priceBasis:'unspecified',airline:String(o.airline??'').slice(0,100),seller:String(o.gate??'').slice(0,100),baggage:String(o.baggage??'לא צוין').slice(0,250),outboundTime:o.outbound.departure_time,outboundArrival:o.outbound.arrival_time??null,returnTime:o.return?.departure_time??null,returnArrival:o.return?.arrival_time??null,flightNumbers:Array.isArray(o.flight_numbers)?o.flight_numbers.map(String).slice(0,12):[],legs:[o.outbound,...(o.return?[o.return]:[])].map(l=>({origin:l.departure,destination:l.arrival,departure:l.departure_date+'T'+l.departure_time,arrival:l.arrival_date&&l.arrival_time?l.arrival_date+'T'+l.arrival_time:null})),stops:o.outbound.stops,returnStops:o.return?.stops??null,bookingUrl};
 });
 return {source:'OctoTrip',status:offers.length?'ok':'no-matches',offers,requested:args,checkedAt:now.toISOString(),expiresAt:new Date(now.getTime()+15*60000).toISOString(),note:'מחיר כפי שהמקור החזיר לבקשה. המקור אינו מציין במפורש אם המחיר לאדם או לכל ההרכב; יש לאמת אצל המוכר. גילי ילדים מדויקים וכבודה דורשים אימות. ההצעות עשויות להיות לטיסות שונות. קישורי ההזמנה כוללים שיוך שותפים של המקור.'};
}
export async function searchOctotrip(q,{fetchImpl=fetch,now=new Date(),timeoutMs=60000,signal}={}){
 const args=octotripArguments(q);if(!args||q.needsBag)return {source:'OctoTrip',status:'unsupported',offers:[],note:'המקור אינו תומך באימות המחלקה או הכבודה שנבחרו.'};
 const deadline=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]);
 const transport=new StreamableHTTPClientTransport(new URL('https://mcp.octotrip.app/flights/mcp'),{fetch:(url,init={})=>init.method==='GET'?Promise.resolve(new Response(null,{status:405})):fetchImpl(url,{...init,signal:init.signal?AbortSignal.any([init.signal,deadline]):deadline})});
 const c=new Client({name:'tlv-flights-bot',version:'4.1.0'});
 try{await c.connect(transport,{timeout:8000});const r=await c.callTool({name:'search',arguments:args},undefined,{timeout:Math.min(50000,timeoutMs-1000)});return normalizeOctotrip(r,q,new Date());}
 finally{await Promise.race([c.close().catch(()=>{}),new Promise(r=>setTimeout(r,200))]);}
}
export async function getRouteContext(destination,{fetchImpl=fetch}={}){
 const city=cityNameForCode(destination);
 // City context is only meaningful when we have an actual city name.
 if(!city||/^[A-Z]{3}$/.test(city))return {status:'unsupported'};
 const url=new URL('https://piratefly.com/v1/analisi');url.searchParams.set('origine','Tel Aviv');url.searchParams.set('destinazione',city);
 const r=await fetchImpl(url,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Route context unavailable');
 const d=await r.json(),v=d.verdetto;
 if(d.origine!=='Tel Aviv'||d.destinazione!==city||d.valuta!=='EUR'||!v||!Number.isFinite(v.medianaCent)||v.medianaCent<=0||!Number.isInteger(d.osservazioni)||d.osservazioni<1||!Number.isFinite(Date.parse(d.aggiornatoIl)))throw Error('Invalid route context');
 return {source:'Piratefly',status:'ok',currency:'EUR',median:v.medianaCent/100,observations:d.osservazioni,updatedAt:d.aggiornatoIl,note:'היסטוריית מסלול כללית של Piratefly, ללא התאמה לתאריכים, להרכב, לטיסה ישירה או לכבודה. אינה הצעת מחיר ואינה בסיס להתראת מחיר חריג. מקור הנתונים: Piratefly, CC BY 4.0.'};
}
export async function collectFreeSources(repo,task,{search=searchOctotrip,context=getRouteContext,now=new Date()}={}){
 await Promise.allSettled([
  (async()=>{let payload;try{payload=await search(task.query);}catch{payload={source:'OctoTrip',status:'unavailable',offers:[]};}await repo.saveComparison(task.id,payload,new Date());})(),
  (async()=>{if(!await repo.claimRouteContext(task.query.destination,now))return;let payload;try{payload=await context(task.query.destination);}catch{payload={source:'Piratefly',status:'unavailable'};}await repo.saveRouteContext(task.query.destination,payload);})(),
 ]);
}
