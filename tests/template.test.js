import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateTemplate,expandTemplate} from '../lib/template.js';
const today='2026-10-24';
const input={destinations:'אתונה',mode:'year',adults:2,nights:'4'};
test('year contains every one of 365 departure dates; months interleave',()=>{
 const c=validateTemplate(input,today),tasks=expandTemplate(c);
 assert.equal(tasks.length,365);assert.equal(new Set(tasks.map(t=>t.query.date)).size,365);
 assert.equal(tasks.map(t=>t.query.date).sort()[0],'2026-10-25');
 assert.equal(tasks.map(t=>t.query.date).sort().at(-1),'2027-10-24');
 assert.notEqual(tasks[0].query.date.slice(0,7),tasks[1].query.date.slice(0,7));
});
test('multiple destinations and stay lengths are all expanded; identical tasks share keys',()=>{
 const c=validateTemplate({...input,destinations:'אתונה,רומא',nights:'3,4,7'},today);
 const tasks=expandTemplate(c);assert.equal(tasks.length,365*2*3);
 assert.equal(expandTemplate(validateTemplate(input,today))[0].id,expandTemplate(validateTemplate(input,today))[0].id);
});
test('weekday filter and exact return dates are respected',()=>{
 const c=validateTemplate({...input,mode:'exact',start:'2026-11-05',returnDate:'2026-11-09',weekdays:[4]},today);
 assert.equal(expandTemplate(c).length,1);assert.equal(expandTemplate(c)[0].query.returnDate,'2026-11-09');
 assert.throws(()=>validateTemplate({...input,mode:'exact',start:'2026-11-05',weekdays:[3]},today));
});
test('family fares carry real ages and infant types rather than adult multiplication',()=>{
 const c=validateTemplate({...input,childrenAges:'7,12',infants:1},today),q=expandTemplate(c)[0].query;
 assert.equal(q.passengers,5);assert.deepEqual(q.passengersDetail.map(x=>x.type),['adult','adult','child','child','infant_without_seat']);assert.equal(q.passengersDetail[2].age,7);
});
test('invalid horizons, family size, date, time and budget rules are rejected',()=>{
 for(const extra of [{adults:9,infants:1},{childrenAges:'1'},{mode:'range',start:'2026-11-01',end:'2028-01-01'},
 {mode:'exact',start:'2026-02-30'},{nights:'1,2,3,4'},{departureAfter:'20:00',departureBefore:'07:00'},
 {alertMode:'budget',budget:0},{weekdays:[]}])assert.throws(()=>validateTemplate({...input,...extra},today));
});
