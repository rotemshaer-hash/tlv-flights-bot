import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisonRows} from '../lib/comparison.js';
const now=Date.parse('2026-10-25T12:00:00Z'),query={destination:'MUC',date:'2027-01-15',returnDate:'2027-01-18',passengers:2,cabin:'economy',maxStops:0};
const event=(offers,extra={})=>({source:'Kiwi',status:'ok',query,checkedAt:new Date(now).toISOString(),rate:3.5,offers,...extra});
const offer=(total,extra={})=>({totalUsd:total,amount:total,airline:'Example',seller:'Kiwi.com',checkoutUrl:'https://kiwi.com/u/test-offer',stops:0,carryOnBags:0,checkedBags:0,legs:[],...extra});
test('lowest group fare and differences update independently of response order',()=>{
 const rows=comparisonRows([event([offer(600),offer(400),offer(500)])],now);assert.deepEqual(rows.map(r=>r.total),[400,500,600]);assert.equal(rows[0].cheapest,true);assert.equal(rows[1].difference,100);assert.equal(rows[1].differencePercent,25);
 const updated=comparisonRows([event([offer(600),offer(400)]),event([offer(300)],{query:{...query,destination:'VIE'}})],now);
 assert.equal(updated[0].globalCheapest,true);assert.equal(updated.find(r=>r.total===400).difference,0);assert.equal(updated.find(r=>r.total===400).comparableCount,2);
});
test('unclassified source prices and stale prices never receive lowest badges or computed savings',()=>{
 const rows=comparisonRows([event([offer(400),offer(1,{expiresAt:'2026-10-25T11:59:59Z'})]),event([{price:5,airline:'Other',baggage:'No cabin bag'}],{source:'OctoTrip'})],now);
 assert.equal(rows[0].total,400);assert.equal(rows[0].globalCheapest,true);
 for(const row of rows.filter(r=>!r.verified)){assert.equal(row.cheapest,false);assert.equal(row.difference,null);assert.equal(row.globalCheapest,false);}
 assert.equal(rows.find(r=>r.total===1).bookingUrl,null);
});
test('different dates, passenger ages and baggage filters do not share a price baseline',()=>{
 const rows=comparisonRows([event([offer(400)]),event([offer(200)],{query:{...query,date:'2027-01-16'}}),event([offer(100)],{query:{...query,needsBag:true}}),event([offer(50)],{query:{...query,passengersDetail:[{type:'adult'},{type:'child',age:12}]}})],now);
 for(const row of rows){assert.equal(row.comparableCount,1);assert.equal(row.difference,null);}
});
test('missing baggage and conditions stay unknown and source provenance remains distinct',()=>{
 const rows=comparisonRows([event([offer(400,{carryOnBags:null,checkedBags:null,changeable:false,refundable:true})])],now);assert.equal(rows[0].seller,'Kiwi.com');assert.equal(rows[0].source,'Kiwi');assert.equal(rows[0].bags.carry,null);assert.equal(rows[0].changeable,false);assert.equal(rows[0].refundable,true);assert.match(rows[0].cautions.join(' '),/טרולי דורשת בדיקה/);
});
test('equal lowest fares tie; errors and expired observations cannot masquerade as offers',()=>{
 const rows=comparisonRows([event([offer(400),offer(400)]),event([offer(2)],{status:'unavailable'})],now);assert.equal(rows.length,2);assert.equal(rows.filter(r=>r.cheapest).length,2);
 assert.equal(comparisonRows([event([offer(1)])],now+16*60000)[0].verified,false);
});

test('reported TLS failure suppresses fresh and persisted Rift links while preserving prices',()=>{
 const rows=comparisonRows([event([offer(400,{checkoutUrl:'https://rift.co/flights/old'})],{source:'Soar'}),event([{price:450,bookingUrl:'https://mcp.octotrip.app/flights/r/example'}],{source:'OctoTrip'})],now);
 assert.equal(rows[0].total,400);assert.equal(rows[0].bookingUrl,null);assert.match(rows[0].cautions.join(' '),/אזהרת אבטחה/);
 assert.equal(rows[1].bookingUrl,'https://mcp.octotrip.app/flights/r/example');
 assert.equal(comparisonRows([event([{price:450,bookingUrl:'https://rift.co/flights/old'}],{source:'OctoTrip'})],now)[0].bookingUrl,null);
});

test('savings use the next strictly higher comparable total, excluding unknown prices and different trips',()=>{
 const rows=comparisonRows([event([offer(400),offer(400),offer(520),offer(900)]),event([offer(2)],{query:{...query,date:'2027-01-16'}}),event([{price:1}],{source:'OctoTrip'})],now);
 assert.equal(rows.find(r=>r.total===400).savingToNext,120);assert.equal(rows.find(r=>r.total===520).savingToNext,null);assert.equal(rows.find(r=>r.total===2).savingToNext,null);
});

test('unbookable cheaper observations never win or contribute to savings',()=>{
 const rows=comparisonRows([event([offer(400),offer(500)]),event([offer(1,{checkoutUrl:'https://rift.co/flights/old'})],{source:'Soar'}),event([offer(2,{checkoutUrl:'https://kiwi.com.evil.test/u/test'})])],now);
 assert.equal(rows[0].total,400);assert.equal(rows[0].savingToNext,100);for(const row of rows.filter(r=>r.total<10)){assert.equal(row.verified,false);assert.equal(row.cheapest,false);assert.equal(row.difference,null);}
});
test('an independently sourced comparable standard fare can outrank Kiwi with its own itinerary link',()=>{
 const link='https://skiplagged.com/flights/TLV/MUC/2027-01-15/2027-01-18?adults=2#trip=EX1,EX2';
 const rows=comparisonRows([event([offer(400)]),event([offer(300,{checkoutUrl:link,seller:'Skiplagged'})],{source:'Skiplagged'})],now);assert.equal(rows[0].source,'Skiplagged');assert.equal(rows[0].globalCheapest,true);assert.equal(rows[1].difference,100);
});
