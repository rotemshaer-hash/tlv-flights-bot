import {destinationLabel} from '../../lib/destinations.js';
import {envValue} from '../../lib/env.js';
import {authorizeOwner} from '../../lib/private-auth.js';
import {getPrivateRepository} from '../../lib/private-db.js';
import {livePlan,sameItinerary} from '../../lib/live-search.js';
import {todayInIsrael} from '../../lib/dateparse.js';
import {searchFlights} from '../../lib/soar.js';
import {searchSkiplagged} from '../../lib/skiplagged.js';
import {searchGoogleFlights,searchPinnedGoogleFlight,googleSelection} from '../../lib/google-flights.js';
import {searchKiwi} from '../../lib/kiwi.js';
import {searchOctotrip} from '../../lib/free-sources.js';
import {getUsdToIls} from '../../lib/fx.js';
import {providerPayload,selectOffers} from '../../lib/offers.js';
import {buildComparisonLinks} from '../../lib/links.js';
export function createLiveSearch({getOwnerRepo=getPrivateRepository,env=envValue,soar=searchFlights,octo=searchOctotrip,kiwi=searchKiwi,skiplagged=searchSkiplagged,google=searchGoogleFlights,compareGoogle=searchPinnedGoogleFlight,fx=getUsdToIls,today=todayInIsrael}={}){return async req=>{
 const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 let ownerId;try{ownerId=authorizeOwner(req,await getOwnerRepo().getOwner(),{secret:env('WEBHOOK_SECRET'),token:env('TELEGRAM_BOT_TOKEN'),siteUrl:env('URL')}).id;}catch{return json({error:'נדרשת כניסה לאתר הפרטי.'},401);}
 if(env('CONTEXT')!=='production')return json({error:'החיפוש זמין בכתובת האתר הקבועה.'},403);
 let body,plan;
 try{const raw=await req.text();if(raw.length>20000)return json({error:'בקשה גדולה מדי.'},413);body=JSON.parse(raw);plan=livePlan(body.criteria,today());}catch(e){return json({error:e instanceof SyntaxError?'בקשה לא תקינה.':e.message},400);}
 const {criteria,tasks,reference}=plan;
 if(body.index===undefined)return json({count:tasks.length,reference,googleConfigured:!!env('SERPAPI_API_KEY'),queries:tasks.map(t=>({...t.query,destinationLabel:destinationLabel(t.query.destination),links:buildComparisonLinks(t.query)}))});
 if(!Number.isInteger(body.index)||body.index<0||body.index>=tasks.length)return json({error:'בחירת חיפוש לא תקינה.'},400);
 const q={...tasks[body.index].query,destinationLabel:destinationLabel(tasks[body.index].query.destination)};
 const abort=new AbortController(),signal=AbortSignal.any([abort.signal,req.signal,AbortSignal.timeout(50000)]);
 const bounded=promise=>new Promise((resolve,reject)=>{
  const cancelled=()=>reject(new Error('Search interrupted'));if(signal.aborted){cancelled();return;}
  signal.addEventListener('abort',cancelled,{once:true});promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancelled));
 });
 if(body.compareFlight!==undefined){
  try{googleSelection(q,body.compareFlight);}catch{return json({error:'אפשר להשוות טיסה ישירה עם מספרי טיסות, מסלול ותאריכים תואמים בלבד.'},400);}
  try{const [result,rate]=await bounded(Promise.all([compareGoogle(q,body.compareFlight,{signal,ownerId,apiKey:env('SERPAPI_API_KEY')}),fx().catch(()=>null)]));const offers=result.offers.filter(o=>!criteria.budget||rate&&o.totalUsd*rate<=criteria.budget);return json({type:'source',source:'Google Flights',query:q,...result,offers,status:offers.length?'ok':!['ok','no-matches'].includes(result.status)?result.status:criteria.budget&&!rate?'fx-unavailable':'no-matches',rate,links:buildComparisonLinks(q)});}catch{return json({error:'בדיקת המוכרים לא הושלמה. אפשר לנסות שוב מאוחר יותר.'},502);}
 }
 if(body.refreshSource!==undefined){
  if(!['Kiwi','Skiplagged','Google Flights'].includes(body.refreshSource))return json({error:'מקור עדכון לא נתמך.'},400);
  try{const [result,rate]=await bounded(Promise.all([(body.refreshSource==='Google Flights'?google:body.refreshSource==='Kiwi'?kiwi:skiplagged)(q,{timeoutMs:40000,signal,ownerId,apiKey:env('SERPAPI_API_KEY')}),fx().catch(()=>null)]));const offers=result.offers.filter(o=>!criteria.budget||rate&&o.totalUsd*rate<=criteria.budget);return json({type:'source',source:body.refreshSource,query:q,...result,offers,status:offers.length?'ok':!['ok','no-matches'].includes(result.status)?result.status:criteria.budget&&!rate?'fx-unavailable':'no-matches',rate,links:buildComparisonLinks(q)});}catch{return json({error:'לא ניתן לעדכן את המחיר כרגע. נסה שוב.'},502);}
 }
 const encoder=new TextEncoder();let open=true;
 const stream=new ReadableStream({
  async start(controller){
   const emit=data=>{if(open&&!signal.aborted)try{controller.enqueue(encoder.encode(JSON.stringify(data)+'\n'));}catch{open=false;abort.abort();}};
   emit({type:'query',index:body.index,query:q,links:buildComparisonLinks(q)});
   const ratePromise=fx().catch(()=>null);
   await Promise.allSettled([
    (async()=>{try{const [result,rate]=await bounded(Promise.all([google(q,{signal,ownerId,apiKey:env('SERPAPI_API_KEY')}),ratePromise]));const offers=result.offers.filter(o=>!criteria.budget||rate&&o.totalUsd*rate<=criteria.budget);emit({type:'source',source:'Google Flights',query:q,...result,offers,status:offers.length?'ok':!['ok','no-matches'].includes(result.status)?result.status:criteria.budget&&!rate?'fx-unavailable':'no-matches',rate,links:buildComparisonLinks(q)});}catch{emit({type:'source',source:'Google Flights',query:q,status:'unavailable',offers:[],checkedAt:new Date().toISOString()});}})(),
    (async()=>{try{const [result,rate]=await bounded(Promise.all([skiplagged(q,{timeoutMs:35000,signal}),ratePromise]));const offers=result.offers.filter(o=>!criteria.budget||rate&&o.totalUsd*rate<=criteria.budget);emit({type:'source',source:'Skiplagged',query:q,...result,offers,status:offers.length?'ok':!['ok','no-matches'].includes(result.status)?result.status:criteria.budget&&!rate?'fx-unavailable':'no-matches',rate,links:buildComparisonLinks(q)});}catch{emit({type:'source',source:'Skiplagged',query:q,status:'unavailable',offers:[],checkedAt:new Date().toISOString(),links:buildComparisonLinks(q)});}})(),
    (async()=>{try{const [result,rate]=await bounded(Promise.all([kiwi(q,{timeoutMs:40000,signal}),ratePromise]));const offers=result.offers.filter(o=>!criteria.budget||rate&&o.totalUsd*rate<=criteria.budget);emit({type:'source',source:'Kiwi',query:q,...result,offers,status:offers.length?'ok':criteria.budget&&!rate?'fx-unavailable':'no-matches',rate,links:buildComparisonLinks(q)});}catch{emit({type:'source',source:'Kiwi',query:q,status:'unavailable',offers:[],checkedAt:new Date().toISOString(),links:buildComparisonLinks(q)});}})(),
    (async()=>{
     if(q.needsCarryOn){emit({type:'source',source:'Soar',query:q,status:'unsupported',offers:[],checkedAt:new Date().toISOString()});return;}
     try{
      const [raw,rate]=await bounded(Promise.all([soar({...q,background:true,timeoutMs:35000,signal}),ratePromise]));
      const payload=providerPayload(raw);if(raw?.isError||!payload||payload.error||payload.mode==='test'||!Array.isArray(payload.offers))throw Error('Invalid production offers');
      const offers=selectOffers({structuredContent:{...payload,offers:payload.offers.filter(o=>sameItinerary(o,q))},searchRequest:raw.searchRequest},{...q,strictBag:q.needsBag,budget:criteria.budget},rate).slice(0,15);
      emit({type:'source',source:'Soar',query:q,status:offers.length?'ok':criteria.budget&&!rate?'fx-unavailable':'no-matches',offers,rate,checkedAt:new Date().toISOString(),links:buildComparisonLinks(q)});
     }catch{emit({type:'source',source:'Soar',query:q,status:'unavailable',offers:[],checkedAt:new Date().toISOString(),links:buildComparisonLinks(q)});}
    })(),
    (async()=>{if(q.needsCarryOn){emit({type:'source',source:'OctoTrip',query:q,status:'unsupported',offers:[],checkedAt:new Date().toISOString()});return;}try{const [result,rate]=await bounded(Promise.all([octo(q,{timeoutMs:45000,signal}),ratePromise]));emit({type:'source',source:'OctoTrip',query:q,...result,rate,budgetUnverified:criteria.budget>0,checkedAt:result.checkedAt??new Date().toISOString(),links:buildComparisonLinks(q)});}catch{emit({type:'source',source:'OctoTrip',query:q,status:'unavailable',offers:[],checkedAt:new Date().toISOString(),links:buildComparisonLinks(q)});}})(),
   ]);
   emit({type:'done',index:body.index});if(open){open=false;try{controller.close();}catch{}}
  },
  cancel(){open=false;abort.abort();},
 });
 return new Response(stream,{headers:{'content-type':'application/x-ndjson; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
};}
export default createLiveSearch();
export const config={rateLimit:{action:'rate_limit',aggregateBy:'domain',windowLimit:24,windowSize:60}};
