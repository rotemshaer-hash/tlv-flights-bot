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


test('rollback removes update claim and preferences on failure',async()=>{
 // Force a database failure during enqueue, after the command changed preferences.
 await db.exec("ALTER TABLE football_outbox ADD CONSTRAINT reject_test CHECK (false) NOT VALID");
 const u=update('/league spain',9);await assert.rejects(processUpdate(pool,u,{}));
 assert.equal((await db.query('SELECT * FROM football_updates WHERE update_id=$1',[u.update_id])).rows.length,0);
 assert.equal((await db.query('SELECT * FROM football_users WHERE chat_id=9')).rows.length,0);
 await db.exec('ALTER TABLE football_outbox DROP CONSTRAINT reject_test');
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

test('browsing persists no preferences and retries do not duplicate queued replies',async()=>{
 const u=update('Start');await processUpdate(pool,u,{});await processUpdate(pool,u,{});
 assert.equal((await rows('football_outbox')).length,1);
 const saved=(await rows('football_users'))[0];assert.deepEqual(saved.leagues,[]);assert.deepEqual(saved.teams,[]);assert.equal(saved.alerts,false);
});
test('old saved preferences are cleared when user opens the simple menu',async()=>{
 await cmd('Start');await db.query("UPDATE football_users SET leagues='[\"spain\"]',teams='[\"barcelona\"]',alerts=true");
 await cmd('Start');const u=(await rows('football_users'))[0];assert.deepEqual(u.leagues,[]);assert.deepEqual(u.teams,[]);assert.equal(u.alerts,false);
});
test('simplified browsing keeps rate limiting and allows erasure at the limit',async()=>{
 for(let i=0;i<15;i++)await cmd('Start');
 assert.equal((await rows('football_outbox')).length,13);
 assert.equal((await cmd('/delete_confirm')).deleted,true);
 assert.equal((await rows('football_users')).length,0);
});
test('suspension blocks browsing but permits privacy and deletion',async()=>{
 const {manageUser}=await import('../lib/admin.js');await cmd('Start');
 await manageUser(pool,{chatId:1,action:'suspend'});
 assert.equal((await cmd('/start')).suspended,true);
 assert.equal((await cmd('/privacy')).queued,1);
 assert.equal((await cmd('/delete_confirm')).deleted,true);
});
