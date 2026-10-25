import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {MonitorRepository} from '../lib/monitor-db.js';
import {validateTemplate} from '../lib/template.js';
import {runMonitor} from '../lib/monitor.js';
async function fixture(){const db=new PGlite();await db.exec(readFileSync(new URL('../netlify/database/migrations/20261024223000_flight_monitor.sql',import.meta.url),'utf8'));await db.exec(readFileSync(new URL('../netlify/database/migrations/20261025001000_private_owner.sql',import.meta.url),'utf8'));await db.query("INSERT INTO flight_private_owner(id,owner_id,password_hash) VALUES(1,77,'test-only')");await db.query("UPDATE flight_scan_gate SET next_call_at='2026-10-25T00:00:00Z'");await db.exec("ALTER TABLE flight_watches ALTER COLUMN created_at SET DEFAULT '2026-10-25T00:00:00Z'::timestamptz");const query=(sql,...a)=>db.query(sql.replace(/\bnow\(\)/g,"'2026-10-25T00:00:00Z'::timestamptz"),...a);const pool={query,connect:async()=>({query,release(){}})};return {db,repo:new MonitorRepository(pool)};}
const criteria=()=>validateTemplate({destinations:'אתונה',mode:'exact',start:'2027-01-15',returnDate:'2027-01-19',adults:2,nights:'4',quietStart:0,quietEnd:0,alertMode:'all',dailyLimit:1},'2026-10-24');
const now=new Date('2026-10-25T12:00:00Z');
const result=()=>({source:'Kiwi',status:'ok',offers:[{source:'Kiwi',totalUsd:300,airline:'Example',checkoutUrl:'https://kiwi.com/u/test',expiresAt:'2026-10-25T12:15:00Z',itinerary:'TLV → ATH',baggage:'לבדיקה אצל המוכר'}]});
test('SQL lifecycle: shared tasks, exclusive rate gate, observed fare, queued and sent alert, ownership',async()=>{
 const {db,repo}=await fixture();try{
  const a=await repo.createWatch(77,criteria()),b=await repo.createWatch(88,criteria());
  assert.equal(a.count,1);assert.equal((await db.query('SELECT count(*)::int AS n FROM flight_tasks')).rows[0].n,1);
  const sent=[];const out=await runMonitor({repo,token:'test',now,search:async()=>result(),fx:async()=>3.5,send:async(...args)=>sent.push(args)});
  assert.equal(out.status,'observed');assert.equal(sent.length,1);assert.equal(String(sent[0][1]),'77');
  assert.equal((await repo.listWatches(77))[0].scanned,1);
  assert.equal((await repo.resultsForWatch(77,a.id)).length,1);
  assert.equal((await repo.resultsForWatch(88,a.id)).length,0);
  assert.equal(await repo.claimTask(10,new Date(now.getTime()+1000),'2026-10-25'),null);
  await repo.setActive(88,a.id,false);assert.equal((await repo.listWatches(77))[0].active,true);
  await repo.setActive(77,a.id,false);assert.equal((await repo.listWatches(77))[0].active,false);
  await repo.removeWatch(88,a.id);assert.equal((await repo.listWatches(77)).length,1);
  await repo.deleteUser(77);assert.equal((await repo.listWatches(77)).length,0);assert.equal((await repo.listWatches(88)).length,1);
 }finally{await db.close();}
});
test('failed provider is not counted as a completed scan or sent as a cheap flight',async()=>{
 const {db,repo}=await fixture();try{await repo.createWatch(77,criteria());const sent=[];
  const out=await runMonitor({repo,token:'test',now,search:async()=>{throw Error('timeout');},send:async(...x)=>sent.push(x)});
  assert.equal(out.status,'retry');assert.equal(sent.length,0);const [w]=await repo.listWatches(77);assert.equal(w.scanned,0);assert.equal(w.failures,1);
 }finally{await db.close();}
});
test('quiet-hour discoveries are observed but never queued as stale deferred alerts',async()=>{
 const {db,repo}=await fixture();try{await repo.createWatch(77,{...criteria(),quietStart:0,quietEnd:23});
  const out=await runMonitor({repo,token:'test',now,search:async()=>result(),fx:async()=>3.5,send:async()=>{throw Error('must not send');}});
  assert.equal(out.status,'observed');assert.equal((await db.query('SELECT count(*)::int AS n FROM flight_alerts')).rows[0].n,0);
 }finally{await db.close();}
});

test('rare alert warms up on seven actual observation days and uses a historical label',async()=>{
 const {db,repo}=await fixture();try{
  const watch=await repo.createWatch(77,{...criteria(),alertMode:'rare',discount:35});
  const task=(await db.query('SELECT * FROM flight_tasks')).rows[0];
  for(let i=1;i<=7;i++)await repo.observe(task.id,{totalUsd:500,source:'Kiwi'},new Date(now.getTime()-i*86400000));
  const sent=[];await runMonitor({repo,token:'test',now,search:async()=>result(),fx:async()=>3.5,send:async(...x)=>sent.push(x)});
  assert.equal(sent.length,1);assert.match(sent[0][2],/40%/);assert.match(sent[0][2],/אינו מחיר השוק כולו/);
 }finally{await db.close();}
});
test('daily cap is enforced across different itineraries; expired quotes are never delivered',async()=>{
 const {db,repo}=await fixture();try{
  const c={...criteria(),mode:'range',end:'2027-01-16'};
  const w=await repo.createWatch(77,c),tasks=(await db.query('SELECT * FROM flight_tasks ORDER BY id')).rows;
  const offer={totalUsd:300,expiresAt:'2026-10-25T12:15:00Z'};
  for(const task of tasks)await repo.queueAlert({id:w.id},task,'match',offer,'test',[],now);
  const one=await repo.claimAlert(w.id,1,new Date('2026-10-24T21:00:00Z'),now);assert.ok(one);
  await repo.sentAlert(one.id,true,now);
  assert.equal(await repo.claimAlert(w.id,1,new Date('2026-10-24T21:00:00Z'),now),null);
  assert.equal(await repo.claimAlert(w.id,10,new Date('2026-10-24T21:00:00Z'),new Date('2026-10-25T12:16:00Z')),null);
 }finally{await db.close();}
});
test('one-time scan completes without entering permanent repeat polling',async()=>{
 const {db,repo}=await fixture();try{
  await repo.createWatch(77,criteria(),true);
  await runMonitor({repo,token:'test',now,search:async()=>({structuredContent:{mode:'prod',offers:[]}}),send:async()=>{}});
  const next=new Date(now.getTime()+2*86400000);
  assert.equal(await repo.claimTask(10,next,'2026-10-27'),null);
 }finally{await db.close();}
});

test('repeating the same active template does not duplicate subscriptions',async()=>{
 const {db,repo}=await fixture();try{
  const first=await repo.createWatch(77,criteria());const second=await repo.createWatch(77,criteria());
  assert.equal(first.id,second.id);assert.equal(second.reused,true);assert.equal((await repo.listWatches(77)).length,1);
 }finally{await db.close();}
});

test('unpaired private installation never scans or sends to preexisting subscriptions',async()=>{
 const {db,repo}=await fixture();try{
  await repo.createWatch(77,criteria());await db.query('UPDATE flight_private_owner SET owner_id=NULL');
  const out=await runMonitor({repo,token:'test',now,search:async()=>{throw Error('must not call provider');},send:async()=>{throw Error('must not send');}});
  assert.equal(out.status,'idle');assert.equal(out.delivered,0);
 }finally{await db.close();}
});

test('new booking source does not mix Rift history or deliver old alerts without a usable booking link',async()=>{
 const {db,repo}=await fixture();try{
  const w=await repo.createWatch(77,criteria()),task=(await db.query('SELECT * FROM flight_tasks')).rows[0];
  await repo.observe(task.id,{totalUsd:1,source:'Soar'},new Date(now.getTime()-2*86400000));
  await repo.observe(task.id,{totalUsd:500,source:'Kiwi'},new Date(now.getTime()-86400000));
  assert.equal((await repo.history(task.id,now,'Kiwi')).length,1);assert.equal(Number((await repo.history(task.id,now,'Kiwi'))[0].usd),500);
  await repo.queueAlert({id:w.id},task,'match',{totalUsd:1,expiresAt:'2026-10-25T12:15:00Z'},'old Rift price',[[{text:'old',url:'https://rift.co/flights/old'}]],now);
  const sent=[];const out=await runMonitor({repo,token:'test',now,search:async()=>({source:'Kiwi',status:'ok',offers:[{totalUsd:1,checkoutUrl:'https://rift.co/flights/old',expiresAt:'2026-10-25T12:15:00Z'}]}),send:async(...x)=>sent.push(x)});
  assert.equal(out.status,'no-matches');assert.equal(sent.length,0);assert.equal((await db.query('SELECT state FROM flight_alerts')).rows[0].state,'discarded');
 }finally{await db.close();}
});
