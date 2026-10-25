import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {PrivateRepository} from '../lib/private-db.js';
import {authorizeBotUpdate} from '../lib/private-bot.js';
async function fixture(){const db=new PGlite();for(const name of readdirSync(new URL('../netlify/database/migrations/',import.meta.url)).sort())await db.exec(readFileSync(new URL('../netlify/database/migrations/'+name,import.meta.url),'utf8'));return {db,repo:new PrivateRepository({query:(...args)=>db.query(...args)})};}
const code='b'.repeat(32),now=new Date();
test('one-time pairing is expiring, atomic and cannot replace a bound owner',async()=>{
 const {db,repo}=await fixture();try{
  await repo.configure('hashed-password',code,now);
  assert.equal(await repo.pair(77,'c'.repeat(32),now),false);
  assert.equal(await repo.pair(77,code,new Date(now.getTime()+11*60000)),false);
  assert.equal(await repo.pair(77,code,now),true);
  assert.equal(await repo.pair(88,code,now),false);
  const before=(await repo.getOwner()).session_version;
  await repo.configure('new-hash','d'.repeat(32),now);const after=await repo.getOwner();
  assert.equal(String(after.owner_id),'77');assert.equal(after.pair_hash,null);assert.ok(after.session_version>before);
  const dump=await db.query('SELECT * FROM flight_private_owner');assert.ok(!JSON.stringify(dump.rows).includes(code));
 }finally{await db.close();}
});
test('login attempt counters are transactional and reset after the window',async()=>{
 const {db,repo}=await fixture();try{
  for(let i=0;i<3;i++)assert.equal(await repo.attempt('test',now,3),true);
  assert.equal(await repo.attempt('test',now,3),false);
  assert.equal(await repo.attempt('test',new Date(now.getTime()+16*60000),3),true);
 }finally{await db.close();}
});
test('bot connects only the pairing requester, then rejects all other senders and groups',async()=>{
 const {db,repo}=await fixture();try{
  await repo.configure('hash',code);
  const sent=[],send=async(...args)=>sent.push(args);
  const msg=(id,text)=>({message:{chat:{id,type:'private'},from:{id},text}});
  assert.equal(await authorizeBotUpdate(msg(77,'/pair '+code),'token',{repo,send}),false);assert.equal(sent.length,1);
  assert.equal(await authorizeBotUpdate(msg(77,'/start'),'token',{repo,send}),true);
  assert.equal(await authorizeBotUpdate(msg(88,'/start'),'token',{repo,send}),false);
  assert.equal(await authorizeBotUpdate({message:{chat:{id:77,type:'group'},from:{id:77},text:'/start'}},'token',{repo,send}),false);
  assert.equal(await authorizeBotUpdate({callback_query:{from:{id:88},message:{chat:{id:77,type:'private'}},data:'save'}},'token',{repo,send}),false);
 }finally{await db.close();}
});
