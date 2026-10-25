// Official public MCP. Standard fares only; no hidden-city or separate-ticket routes.
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {sameItinerary} from './live-search.js';
export function skiplaggedBookingUrl(value,q){try{const u=new URL(value);const path='/flights/TLV/'+q.destination+'/'+q.date+(q.returnDate?'/'+q.returnDate:'');return u.protocol==='https:'&&['skiplagged.com','www.skiplagged.com'].includes(u.hostname)&&!u.username&&!u.password&&!u.port&&u.pathname===path&&Number(u.searchParams.get('adults')??1)===q.passengers&&['children','infants','infantsLap','infantsSeat'].every(k=>!Number(u.searchParams.get(k)??0))&&/^#trip=[a-zA-Z0-9,._-]+$/.test(u.hash)?u.href:null;}catch{return null;}}
export function skiplaggedArguments(q){
 if(q.needsCarryOn||q.needsBag||q.cabin!=='economy'||q.passengersDetail?.some(p=>p.type!=='adult'))return null;
 const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
 return {origin:'TLV',destination:q.destination,departureDate:q.date,...(q.returnDate?{returnDate:q.returnDate}:{}),adults:q.passengers,children:0,infantsLap:0,fareClass:'economy',includeHiddenCity:false,includeVirtualInterlining:false,includeStandard:true,maxStops:(q.directOnly||q.maxStops===0)?'none':q.maxStops===1?'one':'many',sort:'price',limit:15,...(q.departureAfter?{departureTimeEarliest:minutes(q.departureAfter)}:{}),...(q.departureBefore?{departureTimeLatest:minutes(q.departureBefore)}:{})};
}
export function normalizeSkiplagged(result,q,now=new Date()){
 const args=skiplaggedArguments(q);if(!args)return {source:'Skiplagged',status:'unsupported',offers:[]};
 let d=result?.structuredContent;if(!d)for(const c of result?.content??[])if(c.type==='text'){try{d=JSON.parse(c.text);break;}catch{}}
 if(result?.isError||!d||!Array.isArray(d.flights))throw Error('Invalid Skiplagged result');
 const search=new URL(d.searchUrl),path='/flights/TLV/'+q.destination+'/'+q.date+(q.returnDate?'/'+q.returnDate:'');
 if(search.protocol!=='https:'||!['skiplagged.com','www.skiplagged.com'].includes(search.hostname)||search.pathname!==path||Number(search.searchParams.get('adults')??1)!==q.passengers||['children','infants','infantsLap','infantsSeat'].some(k=>Number(search.searchParams.get(k)??0)))throw Error('Skiplagged request mismatch');
 const expiresAt=new Date(now.getTime()+10*60000).toISOString();
 const offers=d.flights.flatMap(o=>{
  const checkoutUrl=skiplaggedBookingUrl(o.deepLink,q),legs=[o,...(o.returnFlight?[o.returnFlight]:[])];
  if(!checkoutUrl||o.price?.currency!=='USD'||typeof o.price.amount!=='number'||!Number.isFinite(o.price.amount)||o.price.amount<=0)return [];
  if(legs.some(l=>!l.attributes?.includes('standard')||l.attributes.some(a=>/hidden|skiplag|virtual|self.transfer/i.test(a))))return [];
  const slices=legs.map(l=>({origin:l.departure?.airport,destination:l.arrival?.airport,departure:l.departure?.dateTime}));if(!sameItinerary({slices},q))return [];
  if(legs.some(l=>!Number.isInteger(l.layovers)||l.layovers<0||l.layovers>(q.directOnly?0:q.maxStops??1)))return [];
  const time=String(o.departure.dateTime).slice(11,16);if((q.departureAfter&&time<q.departureAfter)||(q.departureBefore&&time>q.departureBefore))return [];
  return [{source:'Skiplagged',amount:o.price.amount,totalUsd:o.price.amount,currency:'USD',basis:'total',seller:'Skiplagged',airline:[...new Set(legs.map(l=>l.airlines))].join(' + '),checkoutUrl,bookingUrl:checkoutUrl,expiresAt,stops:o.layovers,returnStops:o.returnFlight?.layovers??null,refundable:null,changeable:null,carryOnBags:null,checkedBags:null,baggage:'לא נמסרו פרטי כבודה — יש לבדוק טרולי ומזוודה אצל המוכר.',legs:legs.map((l,i)=>({origin:slices[i].origin,destination:slices[i].destination,departure:l.departure.dateTime,arrival:l.arrival.dateTime})),flightNumbers:new URL(checkoutUrl).hash.slice(6).split(','),itinerary:legs.map((l,i)=>`${slices[i].origin} → ${slices[i].destination} | ${l.departure.dateTime} → ${l.arrival.dateTime}`).join('\n')}];
 }).sort((a,b)=>a.totalUsd-b.totalUsd);
 return {source:'Skiplagged',status:offers.length?'ok':'no-matches',offers,checkedAt:now.toISOString(),expiresAt};
}
export async function searchSkiplagged(q,{timeoutMs=35000,signal,fetchImpl=fetch}={}){
 const args=skiplaggedArguments(q);if(!args)return {source:'Skiplagged',status:'unsupported',offers:[],checkedAt:new Date().toISOString()};
 const deadline=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]),c=new Client({name:'tlv-flights-bot',version:'4.5.0'});
 try{await c.connect(new StreamableHTTPClientTransport(new URL('https://mcp.skiplagged.com/mcp'),{fetch:(url,init={})=>init.method==='GET'?Promise.resolve(new Response(null,{status:405})):fetchImpl(url,{...init,signal:init.signal?AbortSignal.any([init.signal,deadline]):deadline})}),{timeout:8000});return normalizeSkiplagged(await c.callTool({name:'sk_flights_search',arguments:args},undefined,{timeout:timeoutMs-1000}),q,new Date());}
 finally{await Promise.race([c.close().catch(()=>{}),new Promise(r=>setTimeout(r,200))]);}
}
