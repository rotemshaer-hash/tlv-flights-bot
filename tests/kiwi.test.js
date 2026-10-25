import {test} from 'node:test';import assert from 'node:assert/strict';
import {kiwiArguments,normalizeKiwi,kiwiBookingUrl} from '../lib/kiwi.js';
const q={destination:'BER',date:'2026-11-05',returnDate:'2026-11-08',passengers:2,passengersDetail:[{type:'adult'},{type:'adult'}],cabin:'economy',maxStops:0};
const leg=(from,to,date)=>({from,to,departureTime:date+'T10:20:00',arrivalTime:date+'T14:00:00',stops:0,cabinClass:'Economy',segments:[{from,to,carrierName:'Example',flightNumber:'EX1'}]});
const payload=()=>({structuredContent:{currency:'USD',passengers:{adults:2,children:0,infants:0},itineraries:[{price:436,bookingUrl:'https://kiwi.com/u/abc',baggage:{personalItem:2,cabinBag:0,checkedBag:0},outbound:leg('TLV','BER',q.date),inbound:leg('BER','TLV',q.returnDate)}]}});
test('Kiwi sends exact dates, passenger age categories, cabin and group baggage requirements',()=>{
 const args=kiwiArguments({...q,needsBag:true,passengers:5,passengersDetail:[{type:'adult'},{type:'adult'},{type:'child',age:8},{type:'child',age:15},{type:'infant_without_seat'}]});
 assert.equal(args.departureDate,'05/11/2026');assert.deepEqual([args.adults,args.children,args.infants],[3,1,1]);assert.deepEqual(args.adults_hold_bags,[1,1,1]);assert.equal(args.allow_self_transfer,false);assert.equal(args.max_sector_stopovers,0);
});
test('Kiwi preserves confirmed whole-party fare and provider booking link without multiplication',()=>{
 const result=normalizeKiwi(payload(),q);assert.equal(result.status,'ok');assert.equal(result.offers[0].totalUsd,436);assert.equal(result.offers[0].seller,'Kiwi.com');assert.equal(result.offers[0].checkoutUrl,'https://kiwi.com/u/abc');assert.equal(result.offers[0].baggageTotals.carry,0);assert.match(result.offers[0].baggage,/לכל ההרכב/);
});
test('Kiwi rejects wrong passenger count, currency, errors and malformed payloads',()=>{
 for(const change of [d=>d.passengers.adults=1,d=>d.currency='EUR',d=>d.error='rate limit',d=>d.itineraries=null]){const p=payload();change(p.structuredContent);assert.throws(()=>normalizeKiwi(p,q));}
});
test('Kiwi filters mismatched route, return date, cabin, stops, times, bags and unsafe links',()=>{
 for(const change of [o=>o.inbound.departureTime='2026-11-09T10:20:00',o=>o.outbound.to='MUC',o=>o.inbound.stops=1,o=>o.outbound.cabinClass='Business',o=>o.bookingUrl='https://kiwi.com.evil.test/u/a',o=>o.bookingUrl='http://kiwi.com/u/a',o=>o.price=-1]){const p=payload();change(p.structuredContent.itineraries[0]);assert.equal(normalizeKiwi(p,q).offers.length,0);}
 assert.equal(normalizeKiwi(payload(),{...q,departureAfter:'12:00'}).offers.length,0);assert.equal(normalizeKiwi(payload(),{...q,needsBag:true}).offers.length,0);
 for(const link of ['https://rift.co/u/a','https://kiwi.com/blog/a','https://user@kiwi.com/u/a'])assert.equal(kiwiBookingUrl(link),null);
});
test('carry-on requirements are requested per seated traveler and checked in returned group totals',()=>{
 assert.deepEqual(kiwiArguments({...q,needsCarryOn:true}).adults_hand_bags,[1,1]);assert.equal(normalizeKiwi(payload(),{...q,needsCarryOn:true}).offers.length,0);
 const p=payload();p.structuredContent.itineraries[0].baggage.cabinBag=2;assert.equal(normalizeKiwi(p,{...q,needsCarryOn:true}).offers.length,1);
});
