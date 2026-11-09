import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {processUpdate} from '../lib/process-update.js';
import {queueNotifications,cleanup} from '../lib/notifications.js';
import {drain} from '../lib/delivery.js';
import {TelegramError} from '../lib/telegram.js';
let db,pool;
before(async()=>{
 db=new PGlite();await db.exec(await readFile(new URL('../netlify/database/migrations/20261108220000_public_bot.sql',import.meta.url),'utf8'));
 const client={query:(q,p)=>db.query(q,p),release(){}};
 pool={query:client.query,connect:async()=>client};
});
after(async()=>{await db.close();});
beforeEach(async()=>{await db.exec('TRUNCATE football_users,football_updates CASCADE; UPDATE football_worker_state SET cursor=0');});
let next=1;
const update=(text,id=1,update_id=next++)=>({update_id,message:{chat:{id,type:'private'},from:{id},text}});
const cmd=(text,id=1)=>processUpdate(pool,update(text,id),{});
const rows=async table=>(await db.query(`SELECT * FROM ${table}`)).rows;
const env={CONTEXT:'production',BOT_DELIVERY_ENABLED:'true',TELEGRAM_BOT_TOKEN:'fake'};
const noop=async()=>{};
test('migration and real SQL persist independent users; duplicate update queues once',async()=>{
 const u=update('/league spain');await processUpdate(pool,u,{});await processUpdate(pool,u,{});await cmd('/league italy',2);
 const users=await rows('football_users');assert.equal(users.length,2);assert.deepEqual(users[0].leagues,['spain']);assert.deepEqual(users[1].leagues,['italy']);assert.equal((await rows('football_outbox')).length,2);
});
test('rate limiting survives invocations, stop is always accepted',async()=>{
 await cmd('/league spain');await cmd('/alerts_on');
 for(let i=0;i<15;i++)await cmd('/settings');
 assert.equal((await rows('football_outbox')).length,13);
 await cmd('/stop');assert.equal((await rows('football_users'))[0].alerts,false);
});
test('rollback removes update claim and preferences on failure',async()=>{
 // Force a database failure during enqueue, after the command changed preferences.
 await db.exec("ALTER TABLE football_outbox ADD CONSTRAINT reject_test CHECK (false) NOT VALID");
 const u=update('/league spain',9);await assert.rejects(processUpdate(pool,u,{}));
 assert.equal((await db.query('SELECT * FROM football_updates WHERE update_id=$1',[u.update_id])).rows.length,0);
 assert.equal((await db.query('SELECT * FROM football_users WHERE chat_id=9')).rows.length,0);
 await db.exec('ALTER TABLE football_outbox DROP CONSTRAINT reject_test');
});
test('notification queue deduplicates, matches preferences, ignores old content and links',async()=>{
 await cmd('/league spain');await cmd('/team barcelona');await cmd('/alerts_on');
 await db.query("UPDATE football_users SET subscribed_at=now()-interval '1 hour'");
 const now=Date.now();const published=new Date(now-10000).toISOString();
 const fetchFeed=async()=>({highlights:[{videoId:'a',title:'BARCELONA-BETIS | Highlights',published},{videoId:'b',title:'REAL MADRID-ATLETICO | Highlights',published},{videoId:'old',title:'BARCELONA-BETIS | Highlights',published:'2020-01-01'}]});
 await queueNotifications(pool,{fetchFeed,now});await queueNotifications(pool,{fetchFeed,now});
 const alerts=(await rows('football_outbox')).filter(r=>r.kind==='alert');assert.equal(alerts.length,1);assert.equal(alerts[0].payload.card.url,'https://youtu.be/a');
 await cmd('/stop');assert.equal((await rows('football_outbox')).filter(r=>r.kind==='alert').length,0);
});
test('outbox only sends in production, records success and never sends twice',async()=>{
 await cmd('/start');let calls=0;const send=async()=>{calls++;};
 await drain(pool,{...env,CONTEXT:'deploy-preview'},{send});assert.equal(calls,0);
 await drain(pool,env,{send});await drain(pool,env,{send});assert.equal(calls,1);assert.equal((await rows('football_outbox'))[0].status,'sent');
});
test('Telegram 403 disables user and remaining queued deliveries',async()=>{
 await cmd('/start');await cmd('/settings');let calls=0;
 await drain(pool,env,{send:async()=>{calls++;throw new TelegramError(403);}});
 assert.equal(calls,1);assert.equal((await rows('football_users'))[0].blocked,true);
});
test('429 retries later, ambiguous timeouts do not blindly resend',async()=>{
 await cmd('/start');await drain(pool,env,{send:async()=>{throw new TelegramError(429,60);}});
 assert.equal((await rows('football_outbox'))[0].status,'pending');
 await db.query("UPDATE football_outbox SET available_at=now()-interval '1 second'");
 await drain(pool,env,{send:async()=>{throw Error('timeout');}});
 assert.equal((await rows('football_outbox'))[0].status,'uncertain');
 let calls=0;await drain(pool,env,{send:async()=>{calls++;}});assert.equal(calls,0);
});
test('erasure cascades preferences, rate limit and all deliveries without recreating user',async()=>{
 await cmd('/start');const result=await cmd('/delete_confirm');assert.equal(result.deleted,true);
 for(const t of ['football_users','football_rate_limits','football_outbox'])assert.equal((await rows(t)).length,0);
});
test('cleanup expires logs and quarantines abandoned claims',async()=>{
 await cmd('/start');await db.query("UPDATE football_outbox SET status='sending',updated_at=now()-interval '10 minutes'");
 await cleanup(pool);assert.equal((await rows('football_outbox'))[0].status,'uncertain');
 await db.query("UPDATE football_outbox SET created_at=now()-interval '31 days'");await db.query("UPDATE football_updates SET created_at=now()-interval '8 days'");
 await cleanup(pool);assert.equal((await rows('football_outbox')).length,0);assert.equal((await rows('football_updates')).length,0);
});
test('admin suspension cannot be bypassed by start; privacy and deletion remain accessible',async()=>{
 const {manageUser}=await import('../lib/admin.js');await cmd('/league spain');await cmd('/alerts_on');
 assert.ok(await manageUser(pool,{chatId:1,action:'suspend'}));
 assert.equal((await cmd('/start')).suspended,true);assert.equal((await cmd('/alerts_on')).suspended,true);
 assert.equal((await rows('football_users'))[0].alerts,false);
 assert.equal((await cmd('/privacy')).queued,1);
 await manageUser(pool,{chatId:1,action:'resume'});assert.equal((await rows('football_users'))[0].alerts,false);
 await cmd('/alerts_on');assert.equal((await rows('football_users'))[0].alerts,true);
});
