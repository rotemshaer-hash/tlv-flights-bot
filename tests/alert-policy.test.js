import {test} from 'node:test';
import assert from 'node:assert/strict';
import {historicalBaseline,alertDecision,inQuietHours,israelDayStart} from '../lib/alert-policy.js';
const now=new Date('2026-10-24T12:00:00Z');
const history=Array.from({length:7},(_,i)=>({usd:500,observed_at:new Date(now-((i+1)*86400000))}));
const c={budget:0,alertMode:'rare',discount:35,quietStart:23,quietEnd:8};
test('rare requires independent observation days and excludes current/future observations',()=>{
 assert.equal(historicalBaseline(history.slice(0,6),now),null);
 assert.equal(historicalBaseline(Array(7).fill(history[0]),now),null);
 assert.equal(historicalBaseline([...history,{usd:1,observed_at:now}],now).median,500);
});
test('rare threshold and absolute savings are both enforced',()=>{
 assert.equal(alertDecision({criteria:c,offer:{totalUsd:300},history,now}).kind,'rare');
 assert.equal(alertDecision({criteria:c,offer:{totalUsd:400},history,now}),null);
 assert.equal(alertDecision({criteria:c,offer:{totalUsd:30},history:history.map(h=>({...h,usd:40})),now}),null);
});
test('budget requires FX, includes whole group and never alerts above cap',()=>{
 const criteria={...c,alertMode:'budget',budget:1000};
 assert.equal(alertDecision({criteria,offer:{totalUsd:300},history,rate:3.5,now}),null);
 assert.equal(alertDecision({criteria,offer:{totalUsd:200},history,rate:null,now}),null);
 assert.equal(alertDecision({criteria,offer:{totalUsd:200},history,rate:3.5,now}).kind,'budget');
});
test('repeated prices are suppressed; drops require at least ten percent',()=>{
 const criteria={...c,alertMode:'all'},last={usd:500,created_at:new Date(now-2*86400000)};
 assert.equal(alertDecision({criteria,offer:{totalUsd:480},history,last,now}),null);
 assert.equal(alertDecision({criteria,offer:{totalUsd:400},history,last,now}).kind,'drop');
 assert.equal(alertDecision({criteria,offer:{totalUsd:300},history,last:{...last,created_at:now},now}),null);
});
test('quiet hours and Israeli day boundaries follow actual DST',()=>{
 assert.equal(inQuietHours(c,new Date('2026-10-24T22:00:00Z')),true);
 assert.equal(inQuietHours(c,now),false);
 assert.equal(israelDayStart(new Date('2026-07-01T12:00:00Z')).toISOString(),'2026-06-30T21:00:00.000Z');
 assert.equal(israelDayStart(new Date('2026-12-01T12:00:00Z')).toISOString(),'2026-11-30T22:00:00.000Z');
 for(const day of ['2026-10-25','2026-03-27']){
  const midnight=israelDayStart(new Date(day+'T12:00:00Z'));
  assert.equal(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(midnight),'00:00');
 }
});
