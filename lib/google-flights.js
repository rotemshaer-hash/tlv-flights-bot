import {sameItinerary} from './live-search.js';
import {envValue} from './env.js';
import {getGoogleRepository,googleHash} from './google-db.js';
export function googleArguments(q){
 const detail=q.passengersDetail??Array.from({length:q.passengers},()=>({type:'adult'})),adults=detail.filter(p=>p.type==='adult'||p.type==='child'&&p.age>=12).length,children=detail.filter(p=>p.type==='child'&&p.age>=2&&p.age<12).length,infants=detail.filter(p=>p.type==='infant_without_seat').length;
 if(!adults||adults+children+infants!==q.passengers)throw Error('Unsupported passengers');
 return {engine:'google_flights',hl:'en',gl:'il',departure_id:'TLV',arrival_id:q.destination,type:q.returnDate?1:2,outbound_date:q.date,...(q.returnDate?{return_date:q.returnDate}:{}),adults,children,infants_on_lap:infants,currency:'USD',travel_class:{economy:1,premium_economy:2,business:3,first:4}[q.cabin??'economy'],stops:(q.directOnly?0:q.maxStops??1)+1,bags:q.needsCarryOn?adults+children:0,sort_by:2,...(q.departureAfter||q.departureBefore?{outbound_times:(Number((q.departureAfter??'00:00').slice(0,2)))+','+Number((q.departureBefore??'23:59').slice(0,2))}:{})};
}
export function validGoogleRequest(value){
 if(!value||typeof value.post_data!=='string'||!value.post_data.length||value.post_data.length>80000)return null;
 try{const u=new URL(value.url);if(u.href!=='https://www.google.com/travel/clk/f')return null;const fields=[...new URLSearchParams(value.post_data)];if(!fields.length||fields.length>20||fields.some(([k,v])=>!/^\w{1,60}$/.test(k)||v.length>70000))return null;return {url:u.href,fields};}catch{return null;}
}
function groupLeg(group,q){
 const flights=group?.flights;if(!flights?.length||flights.length>3)return null;
 if(flights.some(f=>String(f.travel_class??'').toLowerCase()!==({economy:'economy',premium_economy:'premium economy',business:'business',first:'first'})[q.cabin??'economy']))return null;
 if(flights.length-1>(q.directOnly?0:q.maxStops??1))return null;
 const first=flights[0],last=flights.at(-1),time=v=>/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v??'')?v.replace(' ','T'):null;
 const departure=time(first.departure_airport?.time),arrival=time(last.arrival_airport?.time);if(!departure||!arrival||flights.some((f,i)=>i&&flights[i-1].arrival_airport?.id!==f.departure_airport?.id))return null;
 return {origin:first.departure_airport.id,destination:last.arrival_airport.id,departure,arrival};
}
export function normalizeGoogleBooking(d,q,expected){
 const args=googleArguments(q),p=d?.search_parameters;
 if(!p||Object.entries(args).some(([k,v])=>String(p[k]??(v===0?0:''))!==String(v)))throw Error('Google search parameters mismatch');
 const groups=d.selected_flights;if(!Array.isArray(groups)||groups.length!==(q.returnDate?2:1))throw Error('Google did not return both selected legs');
 const legs=groups.map(g=>groupLeg(g,q));if(legs.some(l=>!l)||!sameItinerary({slices:legs},q))throw Error('Google itinerary mismatch');
 const numbers=groups.flatMap(g=>g.flights.map(f=>f.flight_number)),signature=g=>JSON.stringify(g.map(x=>x.flights.map(f=>[String(f.flight_number??'').replace(/[^a-z0-9]/gi,'').toUpperCase(),f.departure_airport?.time,f.arrival_airport?.time])));
 if(expected&&signature(groups)!==signature(expected))throw Error('Google selected different flights');
 const dep=legs[0].departure.slice(11,16);if(q.departureAfter&&dep<q.departureAfter||q.departureBefore&&dep>q.departureBefore)return [];
 const airline=[...new Set(groups.flatMap(g=>g.flights.map(f=>f.airline)))].join(' + '),globalBags=d.baggage_prices?.together??[];
 return (d.booking_options??[]).flatMap(o=>{
  const x=o.together,request=validGoogleRequest(x?.booking_request);if(!x||!request||typeof x.price!=='number'||!Number.isFinite(x.price)||x.price<=0||!x.book_with)return [];
  // A seller-specific allowance is required. Airline offers may inherit the selected flight's allowance.
  const bags=Array.isArray(x.baggage_prices)?x.baggage_prices:x.airline===true?globalBags:[];
  const carry=bags.some(t=>/\b[1-9]\d* free carry-on\b/i.test(t)),checked=bags.some(t=>/1st checked bag.*\bfree\b/i.test(t));
  if(q.needsCarryOn&&!carry||q.needsBag&&!checked)return [];
  return [{source:'Google Flights',observedAt:d.fetchedAt??null,totalUsd:x.price,amount:x.price,seller:String(x.book_with).slice(0,120),directSeller:x.airline===true,airline,flightNumbers:numbers,legs,stops:groups[0].flights.length-1,returnStops:q.returnDate?groups[1].flights.length-1:null,baggage:bags.join('; ')||'לא נמסר',carryOnBags:carry?1:null,checkedBags:checked?1:null,fareBrand:x.option_title??null,refundable:null,changeable:null,request}];
 }).sort((a,b)=>a.totalUsd-b.totalUsd).slice(0,20);
}
export function createGoogleApi({apiKey,repo,fetchImpl=fetch,signal,timeoutMs=18000}){
 const account=googleHash(apiKey);
 return async params=>{
  const key=googleHash(account+JSON.stringify(Object.entries(params).sort(([a],[b])=>a.localeCompare(b)))),cached=await repo.cached(key);if(cached)return cached;
  if(signal?.aborted)throw Error('cancelled');if(!await repo.reserve(account))throw Error('quota-exhausted');
  const url=new URL('https://serpapi.com/search.json');for(const[k,v]of Object.entries({...params,no_cache:true,api_key:apiKey}))url.searchParams.set(k,String(v));
  let r,d;try{r=await fetchImpl(url,{signal:AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]),redirect:'error'});d=await r.json();}catch{throw Error('unavailable');}
  if(r.status===401||r.status===403)throw Error('key-invalid');if(r.status===429)throw Error('quota-exhausted');
  if(d.error&&/hasn.t returned any results/i.test(d.error)){d={search_parameters:params,best_flights:[]};}else if(!r.ok||d.error)throw Error('unavailable');
  // Never persist key-bearing transport metadata, headers or request URLs.
  const safe={fetchedAt:new Date().toISOString(),search_parameters:Object.fromEntries(Object.keys(params).filter(k=>d.search_parameters?.[k]!==undefined).map(k=>[k,d.search_parameters[k]])),best_flights:d.best_flights,other_flights:d.other_flights,selected_flights:d.selected_flights,booking_options:d.booking_options,baggage_prices:d.baggage_prices};
  await repo.cache(key,safe);return safe;
 };
}
export async function searchGoogleFlights(q,{ownerId,apiKey=envValue('SERPAPI_API_KEY'),repo,fetchImpl=fetch,signal}={}){
 const empty=status=>({source:'Google Flights',status,offers:[],checkedAt:new Date().toISOString()});if(!apiKey)return empty('not-configured');if(!ownerId)return empty('unavailable');repo??=getGoogleRepository();
 const api=createGoogleApi({apiKey,repo,fetchImpl,signal}),args=googleArguments(q),choices=d=>[...(d.best_flights??[]),...(d.other_flights??[])].filter(f=>typeof f.price==='number'&&Number.isFinite(f.price)&&f.price>0).sort((a,b)=>a.price-b.price);
 let requests=0,partial=false,failure=null;
 const call=async p=>{requests++;return api(p);};
 try{
  const first=await call(args),outbound=choices(first).filter(f=>groupLeg(f,q)).slice(0,3);let pairs=[];
  if(q.returnDate){
   const results=await Promise.allSettled(outbound.filter(o=>o.departure_token).map(async out=>{const d=await call({...args,departure_token:out.departure_token});return choices(d).filter(f=>f.booking_token&&groupLeg(f,q)).slice(0,3).map(back=>({groups:[out,back],token:back.booking_token,price:back.price}));}));
   for(const r of results)if(r.status==='fulfilled')pairs.push(...r.value);else{partial=true;failure=r.reason?.message;}
  }else pairs=outbound.filter(o=>o.booking_token).map(out=>({groups:[out],token:out.booking_token,price:out.price}));
  pairs.sort((a,b)=>a.price-b.price);const offers=[];
  const results=await Promise.allSettled(pairs.slice(0,3).map(async pair=>{const d=await call({...args,booking_token:pair.token});return normalizeGoogleBooking(d,q,pair.groups);}));
  for(const r of results)if(r.status==='fulfilled')offers.push(...r.value);else{partial=true;failure=r.reason?.message;}
  const now=new Date(),observed=offers.map(o=>Date.parse(o.observedAt)).filter(Number.isFinite),checkedAt=observed.length?new Date(Math.min(...observed)).toISOString():now.toISOString(),expiresAt=new Date(Math.min(+now+10*60000,Date.parse(checkedAt)+15*60000)).toISOString(),clean=[];
  for(const o of offers.sort((a,b)=>a.totalUsd-b.totalUsd).slice(0,30)){if(signal?.aborted)throw Error('cancelled');const {request,...offer}=o;const checkoutUrl=await repo.checkout(ownerId,{...request,seller:offer.seller,totalUsd:offer.totalUsd,passengers:q.passengers},now);clean.push({...offer,checkoutUrl,expiresAt});}
  return {source:'Google Flights',status:clean.length?'ok':partial?(['quota-exhausted','key-invalid'].includes(failure)?failure:'unavailable'):'no-matches',offers:clean,checkedAt,expiresAt,partial,coverage:'בדיקת עד 3 אפשרויות הלוך ועד 3 צמדי טיסות. מוצגים מוכרים עם קישור ותנאי כבודה מתאימים; אין כיסוי מובטח לכל התוצאות בגוגל.',requests};
 }catch(e){return empty(['quota-exhausted','key-invalid'].includes(e.message)?e.message:'unavailable');}
}

// A targeted comparison costs one request and does not depend on the initial top-three scan.
export function googleSelection(q,selection){
 const legs=selection?.legs,numbers=selection?.flightNumbers;
 if(!Array.isArray(legs)||legs.length!==(q.returnDate?2:1)||!Array.isArray(numbers)||numbers.length!==legs.length)throw Error('Invalid flight selection');
 const normalized=numbers.map(n=>typeof n==='string'?n.replace(/\s/g,'').toUpperCase():'');
 if(normalized.some(n=>!/[A-Z]/.test(n)||!/^[A-Z0-9]{2}\d{1,4}$/.test(n)))throw Error('Invalid flight number');
 if(legs.some(l=>!l||!['origin','destination'].every(k=>/^[A-Z]{3}$/.test(l[k]??''))||!['departure','arrival'].every(k=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(l[k]??'')))||!sameItinerary({slices:legs},q))throw Error('Invalid itinerary');
 const pinnedQuery={...q,destination:legs[0].destination},segment=(l,i)=>({flight_number:normalized[i],departure_id:l.origin,arrival_id:l.destination,date:l.departure.slice(0,10)});
 const selected={outbound:[segment(legs[0],0)],...(q.returnDate?{return:[segment(legs[1],1)]}:{})};
 const expected=legs.map((l,i)=>({flights:[{flight_number:normalized[i],departure_airport:{time:l.departure.replace('T',' ').slice(0,16)},arrival_airport:{time:l.arrival.replace('T',' ').slice(0,16)}}]}));
 return {pinnedQuery,expected,params:{...googleArguments(pinnedQuery),deep_search:true,selected_flights_json:JSON.stringify(selected)}};
}
export async function searchPinnedGoogleFlight(q,selection,{ownerId,apiKey=envValue('SERPAPI_API_KEY'),repo,fetchImpl=fetch,signal}={}){
 const pinned=googleSelection(q,selection),empty=status=>({source:'Google Flights',status,offers:[],checkedAt:new Date().toISOString()});
 if(!apiKey)return empty('not-configured');if(!ownerId)return empty('unavailable');repo??=getGoogleRepository();
 try{const api=createGoogleApi({apiKey,repo,fetchImpl,signal,timeoutMs:35000}),d=await api(pinned.params),offers=normalizeGoogleBooking(d,pinned.pinnedQuery,pinned.expected),now=new Date(),checkedAt=d.fetchedAt??now.toISOString(),expiresAt=new Date(Math.min(+now+10*60000,Date.parse(checkedAt)+15*60000)).toISOString(),clean=[];
  for(const o of offers){if(signal?.aborted)throw Error('cancelled');const {request,...offer}=o;const checkoutUrl=await repo.checkout(ownerId,{...request,seller:offer.seller,totalUsd:offer.totalUsd,passengers:q.passengers},now);clean.push({...offer,checkoutUrl,expiresAt});}
  return {source:'Google Flights',status:clean.length?'ok':'no-matches',offers:clean,checkedAt,expiresAt,coverage:'בדיקה ממוקדת של מספרי הטיסות שנבחרו, עם חיפוש מעמיק בגוגל. אינה כוללת את כל מוכרי סקייסקנר.',requests:1};
 }catch(e){return empty(['quota-exhausted','key-invalid'].includes(e.message)?e.message:'unavailable');}
}
