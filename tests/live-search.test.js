import {test} from 'node:test';
import assert from 'node:assert/strict';
import {livePlan,sameItinerary} from '../lib/live-search.js';
import {createLiveSearch} from '../netlify/functions/live-search.js';
import {issueSession,COOKIE} from '../lib/private-auth.js';
const owner={owner_id:77,session_version:1},secret='local-test-only-secret-at-least-thirty-two-characters',site='https://private.test';
const criteria={mode:'exact',destinations:'מינכן',start:'2027-01-15',returnDate:'2027-01-18',trip:'roundtrip',adults:2,directOnly:true,maxStops:0};
const validOffer=(price=100)=>({total_amount:String(price),total_currency:'USD',passenger_count:2,airline:'Example',slices:[{origin:'TLV',destination:'MUC',departure:'2027-01-15T10:00:00',arrival:'2027-01-15T13:00:00',segments:[{}]},{origin:'MUC',destination:'TLV',departure:'2027-01-18T15:00:00',arrival:'2027-01-18T19:00:00',segments:[{}]}],checkout_url:'https://rift.co/flights/qa',baggage_carry_on:1});
const raw=offers=>({searchRequest:{passengers:2},structuredContent:{mode:'prod',offers}});
function setup(overrides={}){
 const session=issueSession(owner,secret);
 const env=k=>({CONTEXT:'production',WEBHOOK_SECRET:secret,URL:site,TELEGRAM_BOT_TOKEN:'test'})[k];
 const handler=createLiveSearch({getOwnerRepo:()=>({getOwner:async()=>owner}),env,today:()=> '2026-10-25',soar:async()=>raw([validOffer()]),skiplagged:async()=>({source:'Skiplagged',status:'unsupported',offers:[]}),kiwi:async()=>({source:'Kiwi',status:'no-matches',offers:[],checkedAt:new Date().toISOString()}),octo:async()=>({status:'no-matches',offers:[]}),fx:async()=>3.5,...overrides});
 const req=(body,headers={})=>new Request(site+'/.netlify/functions/live-search',{method:'POST',headers:{cookie:`${COOKIE}=${session.value}`,origin:site,'x-csrf-token':session.payload.csrf,...headers},body:JSON.stringify(body)});
 return {handler,req};
}
test('live planning distinguishes exact, flexible and yearly and never silently samples',()=>{
 assert.equal(livePlan(criteria,'2026-10-25').tasks.length,1);
 assert.equal(livePlan({...criteria,mode:'range',start:'2027-01-15',end:'2027-01-17',nights:'3,5',destinations:'מינכן,וינה'},'2026-10-25').tasks.length,12);
 assert.throws(()=>livePlan({...criteria,mode:'range',end:'2027-01-18',nights:'3,5',destinations:'מינכן,וינה'},'2026-10-25'),/16 בדיקות/);
 assert.throws(()=>livePlan({...criteria,mode:'year'},'2026-10-25'),/מעקב אוטומטי/);
 assert.throws(()=>livePlan({...criteria,returnDate:null},'2026-10-25'),/תאריך חזרה/);
 assert.equal(livePlan({...criteria,trip:'oneway',returnDate:null},'2026-10-25').tasks[0].query.returnDate,null);
});
test('live endpoint rejects strangers, bad CSRF and nonproduction before any search',async()=>{
 let calls=0;const {handler,req}=setup({soar:async()=>{calls++;}});
 assert.equal((await handler(new Request(site,{method:'POST',body:'{}'}))).status,401);
 assert.equal((await handler(req({criteria},{'x-csrf-token':'bad'}))).status,401);
 assert.equal(calls,0);
 const preview=setup({env:k=>({CONTEXT:'deploy-preview',WEBHOOK_SECRET:secret,URL:site})[k]});assert.equal((await preview.handler(preview.req({criteria}))).status,403);
});
test('live plan returns all queries without provider calls or a saved watch',async()=>{
 let called=false;const {handler,req}=setup({soar:async()=>{called=true;}});const r=await handler(req({criteria}));assert.equal(r.status,200);const plan=await r.json();assert.equal(plan.count,1);assert.equal(plan.queries[0].links.length,3);assert.match(plan.queries[0].links.find(l=>l.name==='Skyscanner').url,/skyscanner/);assert.equal(called,false);
 assert.equal((await handler(req({criteria,index:99}))).status,400);
});
test('source replies stream as they arrive and one outage does not discard the other',async()=>{
 let release;const wait=new Promise(r=>release=r);const {handler,req}=setup({octo:async()=>{await wait;throw Error('outage');}});
 const response=await handler(req({criteria,index:0}));assert.match(response.headers.get('content-type'),/ndjson/);const reader=response.body.getReader(),decoder=new TextDecoder();let body='';
 while(!body.includes('"source":"Soar"'))body+=decoder.decode((await reader.read()).value);
 assert.match(body,/"totalUsd":100/);assert.match(body,/"carryOnBags":1/);assert.doesNotMatch(body,/"source":"OctoTrip"/);
 release();while(true){const item=await reader.read();if(item.done)break;body+=decoder.decode(item.value);}
 const events=body.trim().split('\n').map(JSON.parse);assert.equal(events.filter(x=>x.type==='source').length,5);assert.equal(events.find(x=>x.source==='OctoTrip').status,'unavailable');assert.equal(events.at(-1).type,'done');
});
test('live result enforces itinerary, return date and confirmed whole-group budget',async()=>{
 const wrong=validOffer(1);wrong.slices[1].departure='2027-01-19T15:00:00';const unknown=validOffer(2);unknown.passenger_count=1;
 const {handler,req}=setup({soar:async()=>raw([wrong,unknown,validOffer(100),validOffer(200)])});
 const events=(await (await handler(req({criteria:{...criteria,budget:400},index:0}))).text()).trim().split('\n').map(JSON.parse);
 const result=events.find(x=>x.source==='Soar');assert.equal(result.offers.length,1);assert.equal(result.offers[0].totalUsd,100);
 assert.equal(sameItinerary(wrong,events[0].query),false);
});
test('aborting a live search stops waiting without creating a queued scan',async()=>{
 const {handler,req}=setup({octo:async()=>new Promise(()=>{})});const request=req({criteria,index:0});const controller=new AbortController();
 const response=await handler(new Request(request,{signal:controller.signal}));const reader=response.body.getReader();let body='';const decoder=new TextDecoder();while(!body.includes('"source":"Soar"'))body+=decoder.decode((await reader.read()).value);controller.abort();
 assert.equal((await reader.read()).done,true);
});

test('city-code searches accept an airport in that city, not an unrelated route',()=>{
 const q={destination:'ROM',date:'2027-01-15',returnDate:'2027-01-18'};
 const raw=validOffer();raw.slices[0].destination='FCO';raw.slices[1].origin='FCO';assert.equal(sameItinerary(raw,q),true);
 raw.slices[0].destination='MUC';assert.equal(sameItinerary(raw,q),false);
});

test('both live sources carry the shared FX rate without classifying an unknown group price',async()=>{
 const {handler,req}=setup({octo:async()=>({status:'ok',offers:[{price:123,priceBasis:'unspecified'}]})});
 const events=(await (await handler(req({criteria,index:0}))).text()).trim().split('\n').map(JSON.parse);
 for(const source of ['Soar','OctoTrip'])assert.equal(events.find(e=>e.source===source).rate,3.5);
 assert.equal(events.find(e=>e.source==='OctoTrip').offers[0].priceBasis,'unspecified');
});
test('smart dates check all allowed shifts while preserving duration, passengers and requested reference',()=>{
 const p=livePlan({...criteria,flexDays:3,needsCarryOn:true},'2026-10-25');assert.equal(p.tasks.length,7);assert.equal(p.reference.date,criteria.start);assert.equal(p.reference.returnDate,criteria.returnDate);assert.equal(p.tasks[0].query.date,criteria.start);
 for(const t of p.tasks){assert.equal((Date.parse(t.query.returnDate)-Date.parse(t.query.date))/86400000,3);assert.equal(t.query.needsCarryOn,true);assert.equal(t.query.passengers,2);}
 assert.equal(livePlan({...criteria,start:'2026-10-26',returnDate:'2026-10-29',flexDays:3},'2026-10-25').tasks.length,5);
 assert.throws(()=>livePlan({...criteria,flexDays:2},'2026-10-25'),/גמישות/);assert.throws(()=>livePlan({...criteria,destinations:'מינכן,וינה,ברלין',flexDays:3},'2026-10-25'),/21 בדיקות/);
});
test('refresh validates the same private search plan and calls only the selected booking source',async()=>{
 let kiwiCalls=0,otherCalls=0;const {handler,req}=setup({kiwi:async()=>{kiwiCalls++;return {source:'Kiwi',status:'ok',offers:[{totalUsd:100}]};},soar:async()=>{otherCalls++;},octo:async()=>{otherCalls++;},skiplagged:async()=>{otherCalls++;}});
 const response=await handler(req({criteria,index:0,refreshSource:'Kiwi'}));assert.equal(response.status,200);assert.equal((await response.json()).source,'Kiwi');assert.equal(kiwiCalls,1);assert.equal(otherCalls,0);
 assert.equal((await handler(req({criteria,index:0,refreshSource:'evil'}))).status,400);assert.equal((await handler(req({criteria,index:99,refreshSource:'Kiwi'}))).status,400);
});

test('one-day flexibility varies outbound and return independently, including shorter and longer trips',()=>{
 const plan=livePlan({...criteria,flexDays:1,flexMode:'independent'},'2026-10-25');
 assert.equal(plan.tasks.length,9);assert.equal(plan.reference.flexMode,'independent');
 const pairs=plan.tasks.map(t=>t.query.date+'/'+t.query.returnDate);
 assert.ok(pairs.includes('2027-01-14/2027-01-18'));assert.ok(pairs.includes('2027-01-15/2027-01-19'));assert.equal(new Set(pairs).size,9);
 assert.equal(plan.tasks[0].query.date,criteria.start);assert.equal(plan.tasks[0].query.returnDate,criteria.returnDate);
 for(const t of livePlan({...criteria,start:'2026-10-25',returnDate:'2026-10-26',flexDays:1,flexMode:'independent'},'2026-10-25').tasks){assert.ok(t.query.date>='2026-10-25');assert.ok(t.query.returnDate>t.query.date);}
 assert.throws(()=>livePlan({...criteria,flexDays:3,flexMode:'independent'},'2026-10-25'),/יום אחד/);
 assert.throws(()=>livePlan({...criteria,flexDays:1,flexMode:'independent',destinations:'מינכן,וינה'},'2026-10-25'),/18 בדיקות/);
 assert.equal(livePlan({...criteria,trip:'oneway',returnDate:null,flexDays:1,flexMode:'independent'},'2026-10-25').tasks.length,3);
});

test('Google receives the authenticated owner and joins the same budgeted stream; refreshing it never calls Kiwi',async()=>{
 let googleCalls=0,kiwiCalls=0;const {handler,req}=setup({google:async(q,opts)=>{googleCalls++;assert.equal(opts.ownerId,77);return {source:'Google Flights',status:'ok',offers:[{totalUsd:100},{totalUsd:200}],checkedAt:new Date().toISOString()};},kiwi:async()=>{kiwiCalls++;return {source:'Kiwi',status:'no-matches',offers:[]};}});
 const events=(await (await handler(req({criteria:{...criteria,budget:400},index:0}))).text()).trim().split('\n').map(JSON.parse),g=events.find(e=>e.source==='Google Flights');assert.equal(g.offers.length,1);assert.equal(g.offers[0].totalUsd,100);assert.equal(g.rate,3.5);assert.equal(googleCalls,1);assert.equal(kiwiCalls,1);
 const refreshed=await (await handler(req({criteria,index:0,refreshSource:'Google Flights'}))).json();assert.equal(refreshed.offers.length,2);assert.equal(googleCalls,2);assert.equal(kiwiCalls,1);
});

test('targeted comparison authenticates, validates the selected flight before provider access and preserves budget/FX',async()=>{
 let calls=0;const selection={legs:[{origin:'TLV',destination:'MUC',departure:criteria.start+'T10:00',arrival:criteria.start+'T13:00'},{origin:'MUC',destination:'TLV',departure:criteria.returnDate+'T15:00',arrival:criteria.returnDate+'T19:00'}],flightNumbers:['AB1','AB2']};const {handler,req}=setup({compareGoogle:async(q,flight,opts)=>{calls++;assert.equal(opts.ownerId,77);assert.equal(flight.flightNumbers[0],'AB1');return {source:'Google Flights',status:'ok',offers:[{totalUsd:100},{totalUsd:200}]};}});
 assert.equal((await handler(new Request(site,{method:'POST',body:JSON.stringify({criteria,index:0,compareFlight:selection})}))).status,401);assert.equal((await handler(req({criteria,index:0,compareFlight:{}}))).status,400);assert.equal(calls,0);const r=await (await handler(req({criteria:{...criteria,budget:400},index:0,compareFlight:selection}))).json();assert.equal(r.offers.length,1);assert.equal(r.rate,3.5);assert.equal(calls,1);
});
