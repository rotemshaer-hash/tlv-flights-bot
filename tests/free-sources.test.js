import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {octotripArguments,normalizeOctotrip,getRouteContext,collectFreeSources} from '../lib/free-sources.js';
import {MonitorRepository} from '../lib/monitor-db.js';
import {validateTemplate} from '../lib/template.js';
const q={destination:'MUC',date:'2027-01-15',returnDate:'2027-01-18',passengers:2,passengersDetail:[{type:'adult'},{type:'adult'}],cabin:'economy',directOnly:true,maxStops:0};
const payload=()=>({structuredContent:{result:JSON.stringify({query:octotripArguments(q),results:[{price:900,currency:'USD',airline:'Example',gate:'Seller',outbound:{departure:'TLV',arrival:'MUC',departure_date:q.date,departure_time:'12:00',stops:0},return:{departure:'MUC',arrival:'TLV',departure_date:q.returnDate,stops:0},booking_url:'https://mcp.octotrip.app/flights/r/example',baggage:'Cabin bag: 1 piece(s)'}]})}});
test('OctoTrip maps exact requested passenger categories and refuses unsupported cabins',()=>{
 const args=octotripArguments({...q,passengers:5,passengersDetail:[{type:'adult'},{type:'adult'},{type:'child',age:8},{type:'child',age:15},{type:'infant_without_seat'}]});
 assert.deepEqual([args.adults,args.children,args.infants],[3,1,1]);
 assert.equal(octotripArguments({...q,cabin:'first'}),null);
});
test('OctoTrip validates query, both legs, stops, currency, times and unverified price basis',()=>{
 const out=normalizeOctotrip(payload(),q);assert.equal(out.offers.length,1);assert.equal(out.offers[0].priceBasis,'unspecified');
 const wrong=payload();const d=JSON.parse(wrong.structuredContent.result);d.query.adults=1;wrong.structuredContent.result=JSON.stringify(d);assert.throws(()=>normalizeOctotrip(wrong,q));
 const change=fn=>{const d=JSON.parse(payload().structuredContent.result);fn(d.results[0]);return {content:[{type:'text',text:JSON.stringify(d)}]};};
 for(const mutate of [o=>o.return.stops=1,o=>o.return.departure_date='2027-01-19',o=>o.currency='EUR',o=>o.outbound.departure='FRA'])assert.equal(normalizeOctotrip(change(mutate),q).offers.length,0);
 assert.equal(normalizeOctotrip(payload(),{...q,departureAfter:'15:00'}).offers.length,0);
 assert.equal(normalizeOctotrip(payload(),{...q,needsBag:true}).offers.length,0);
 const unsafe=normalizeOctotrip(change(o=>o.booking_url='https://evil.invalid'),q);assert.equal(unsafe.offers[0].bookingUrl,null);
});
test('Piratefly is labeled general historical context and validates route and currency',async()=>{
 const body={origine:'Tel Aviv',destinazione:'Munich',valuta:'EUR',verdetto:{medianaCent:10200},osservazioni:23,aggiornatoIl:'2026-10-24T21:00:00Z'};
 const fetchImpl=async u=>{assert.equal(new URL(u).searchParams.get('destinazione'),'Munich');return Response.json(body);};
 const r=await getRouteContext('MUC',{fetchImpl});assert.equal(r.median,102);assert.match(r.note,/אינה הצעת מחיר/);
 await assert.rejects(()=>getRouteContext('MUC',{fetchImpl:async()=>Response.json({...body,valuta:'USD'})}));
});
test('secondary outages do not prevent storing independent source status',async()=>{
 const saved=[];await collectFreeSources({saveComparison:async(...x)=>saved.push(x),claimRouteContext:async()=>false},{id:'task',query:q},{search:async()=>{throw Error('outage');}});assert.equal(saved[0][1].status,'unavailable');
});
test('SQL comparison ownership, no-Soar results, route cache and daily free limit',async()=>{
 const db=new PGlite();try{
 const folder=new URL('../netlify/database/migrations/',import.meta.url);for(const file of readdirSync(folder).sort())await db.exec(readFileSync(new URL(file,folder),'utf8'));
 const pool={query:(...a)=>db.query(...a),connect:async()=>({query:(...a)=>db.query(...a),release(){}})},repo=new MonitorRepository(pool);
 const c=validateTemplate({destinations:'מינכן',mode:'exact',start:q.date,returnDate:q.returnDate,adults:2},'2026-10-25');
 const watch=await repo.createWatch(77,c);const task=(await db.query('SELECT * FROM flight_tasks')).rows[0];
 await repo.saveComparison(task.id,normalizeOctotrip(payload(),q));
 assert.equal((await repo.freeSourcesForWatch(77,watch.id)).length,1);assert.equal((await repo.freeSourcesForWatch(88,watch.id)).length,0);
 const now=new Date('2026-10-25T12:00:00Z');assert.equal(await repo.claimRouteContext('MUC',now),true);assert.equal(await repo.claimRouteContext('MUC',now),false);
 await repo.saveRouteContext('MUC',{status:'ok',median:102});assert.equal((await repo.freeSourcesForWatch(77,watch.id))[0].route_context.median,102);
 for(let i=0;i<19;i++)assert.equal(await repo.claimRouteContext('Q'+i,now),true);
 assert.equal(await repo.claimRouteContext('OVER',now),false);
 await repo.removeWatch(77,watch.id);await repo.cleanup();assert.equal((await db.query('SELECT * FROM flight_comparisons')).rows.length,0);
 }finally{await db.close();}
});
