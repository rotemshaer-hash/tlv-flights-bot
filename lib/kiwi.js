// Official public Kiwi MCP, schema and real booking handoff checked 2026-10-25.
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {sameItinerary} from './live-search.js';
export function kiwiBookingUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&['kiwi.com','www.kiwi.com'].includes(u.hostname)&&!u.username&&!u.password&&!u.port&&/^\/u\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname)?u.href:null;}catch{return null;}}
export function kiwiArguments(q){
 const detail=q.passengersDetail??Array.from({length:q.passengers},()=>({type:'adult'}));
 const adults=detail.filter(p=>p.type==='adult'||p.type==='child'&&p.age>=12).length,children=detail.filter(p=>p.type==='child'&&p.age>=2&&p.age<12).length,infants=detail.filter(p=>p.type==='infant_without_seat').length;
 if(adults<1||adults+children+infants!==q.passengers)throw Error('Unsupported passengers');
 const date=s=>s.split('-').reverse().join('/');
 return {flyFrom:'TLV',flyTo:q.destination,departureDate:date(q.date),...(q.returnDate?{returnDate:date(q.returnDate)}:{}),adults,children,infants,cabinClass:{economy:'M',premium_economy:'W',business:'C',first:'F'}[q.cabin]??'M',currency:'USD',locale:'en',departureDateFlexDays:0,returnDateFlexDays:0,max_sector_stopovers:q.directOnly?0:q.maxStops??1,sort:'price',allow_self_transfer:false,allow_diff_airport_connection:false,...(q.needsCarryOn?{adults_hand_bags:Array(adults).fill(1),children_hand_bags:Array(children).fill(1)}:{}),...(q.needsBag?{adults_hold_bags:Array(adults).fill(1),children_hold_bags:Array(children).fill(1)}:{})};
}
export function normalizeKiwi(result,q,now=new Date()){
 let d=result?.structuredContent;if(!d)for(const block of result?.content??[])if(block.type==='text'){try{d=JSON.parse(block.text);break;}catch{}}
 if(result?.isError||!d||d.error||!Array.isArray(d.itineraries)||d.currency!=='USD')throw Error('Kiwi did not return valid USD fares');
 const args=kiwiArguments(q);for(const key of ['adults','children','infants'])if(d.passengers?.[key]!==args[key])throw Error('Kiwi passenger mismatch');
 const expiresAt=new Date(now.getTime()+15*60000).toISOString();
 const offers=d.itineraries.flatMap(o=>{
  const checkoutUrl=kiwiBookingUrl(o.bookingUrl),legs=[o.outbound,...(o.inbound?[o.inbound]:[])];
  if(!checkoutUrl||typeof o.price!=='number'||!Number.isFinite(o.price)||o.price<=0)return [];
  const slices=legs.map(l=>({origin:l?.from??l?.route?.[0],destination:l?.to??l?.route?.at(-1),departure:l?.departureTime}));
  if(!sameItinerary({slices},q))return [];
  if(legs.some(l=>!Number.isInteger(l.stops)||l.stops<0||l.stops>args.max_sector_stopovers||!Array.isArray(l.segments)||l.segments.length!==l.stops+1))return [];
  const cabins={M:'economy',W:'premium economy',C:'business',F:'first'};
  if(legs.some(l=>String(l.cabinClass??'').toLowerCase()!==cabins[args.cabinClass]))return [];
  const time=String(o.outbound.departureTime).slice(11,16);if((q.departureAfter&&time<q.departureAfter)||(q.departureBefore&&time>q.departureBefore))return [];
  const bagCount=key=>Number.isInteger(o.baggage?.[key])&&o.baggage[key]>=0?o.baggage[key]:null;
  if(q.needsCarryOn&&(bagCount('cabinBag')===null||bagCount('cabinBag')<args.adults+args.children))return [];
  if(q.needsBag&&(bagCount('checkedBag')===null||bagCount('checkedBag')<args.adults+args.children))return [];
  const segments=legs.flatMap(l=>l.segments),airlines=[...new Set(segments.map(s=>s.carrierName||s.carrier).filter(Boolean))];
  return [{source:'Kiwi',amount:o.price,totalUsd:o.price,currency:'USD',basis:'total',seller:'Kiwi.com',airline:airlines.join(' + ').slice(0,160)||'לא נמסר',checkoutUrl,bookingUrl:checkoutUrl,expiresAt,stops:o.outbound.stops,returnStops:o.inbound?.stops??null,refundable:null,changeable:null,checkedBags:null,carryOnBags:null,baggageTotals:{carry:bagCount('cabinBag'),checked:bagCount('checkedBag')},baggage:`לכל ההרכב יחד — טרולי: ${bagCount('cabinBag')??'לא נמסר'}; מזוודות: ${bagCount('checkedBag')??'לא נמסר'}. הקצאה, מידות ומשקל לאימות אצל המוכר.`,legs:legs.map((l,i)=>({origin:slices[i].origin,destination:slices[i].destination,departure:l.departureTime,arrival:l.arrivalTime,durationSeconds:l.durationSeconds})),flightNumbers:segments.map(s=>s.flightNumber).filter(Boolean),itinerary:legs.map((l,i)=>`${slices[i].origin} → ${slices[i].destination} | ${l.departureTime} → ${l.arrivalTime}`).join('\n')}];
 }).sort((a,b)=>a.totalUsd-b.totalUsd).slice(0,15);
 return {source:'Kiwi',status:offers.length?'ok':'no-matches',offers,checkedAt:now.toISOString(),expiresAt,requested:args};
}
export async function searchKiwi(q,{timeoutMs=40000,signal,fetchImpl=fetch}={}){
 const args=kiwiArguments(q),deadline=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]);
 const c=new Client({name:'tlv-flights-bot',version:'4.5.0'});
 const transport=new StreamableHTTPClientTransport(new URL('https://mcp.kiwi.com'),{fetch:(url,init={})=>init.method==='GET'?Promise.resolve(new Response(null,{status:405})):fetchImpl(url,{...init,signal:init.signal?AbortSignal.any([init.signal,deadline]):deadline})});
 try{await c.connect(transport,{timeout:8000});const result=await c.callTool({name:'search-flight',arguments:args},undefined,{timeout:Math.max(1000,timeoutMs-1000)});return normalizeKiwi(result,q,new Date());}
 finally{await Promise.race([c.close().catch(()=>{}),new Promise(r=>setTimeout(r,200))]);}
}
