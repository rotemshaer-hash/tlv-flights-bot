import { test } from 'node:test';
import assert from 'node:assert/strict';
import webhook from '../netlify/functions/telegram-webhook.js';
import setup from '../netlify/functions/setup.js';
test('webhook rejects unconfigured service, wrong secret, bad JSON and invalid updates',async()=>{
 const oldToken=process.env.TELEGRAM_BOT_TOKEN,oldSecret=process.env.WEBHOOK_SECRET;
 try {
  delete process.env.TELEGRAM_BOT_TOKEN;delete process.env.WEBHOOK_SECRET;
  assert.equal((await webhook(new Request('https://example.test',{method:'POST'}))).status,503);
  process.env.TELEGRAM_BOT_TOKEN='test';process.env.WEBHOOK_SECRET='test-secret';
  assert.equal((await webhook(new Request('https://example.test',{method:'POST'}))).status,403);
  const req=body=>new Request('https://example.test',{method:'POST',headers:{'x-telegram-bot-api-secret-token':'test-secret'},body});
  assert.equal((await webhook(req('{broken'))).status,400);
  assert.equal((await webhook(req('{}'))).status,400);
  assert.equal((await webhook(req(JSON.stringify({update_id:123})))).status,200);
 } finally {
  if(oldToken===undefined)delete process.env.TELEGRAM_BOT_TOKEN;else process.env.TELEGRAM_BOT_TOKEN=oldToken;
  if(oldSecret===undefined)delete process.env.WEBHOOK_SECRET;else process.env.WEBHOOK_SECRET=oldSecret;
 }
});
test('setup GET is read-only; authenticated POST registers callbacks and serial delivery',async()=>{
 const keys=['TELEGRAM_BOT_TOKEN','WEBHOOK_SECRET','URL','CONTEXT'];const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));const originalFetch=globalThis.fetch;
 let calls=[];
 try {
  Object.assign(process.env,{TELEGRAM_BOT_TOKEN:'test',WEBHOOK_SECRET:'secret',URL:'https://example.test',CONTEXT:'production'});
  globalThis.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));return Response.json({ok:true});};
  assert.equal((await setup(new Request('https://example.test/setup'))).status,200);assert.equal(calls.length,0);
  assert.equal((await setup(new Request('https://example.test/setup',{method:'POST'}))).status,403);
  const r=await setup(new Request('https://example.test/setup',{method:'POST',headers:{'x-setup-secret':'secret'}}));
  assert.equal(r.status,200);assert.deepEqual(calls[0].allowed_updates,['message','callback_query']);assert.equal(calls[0].max_connections,1);
  process.env.CONTEXT='deploy-preview';assert.equal((await setup(new Request('https://example.test/setup',{method:'POST',headers:{'x-setup-secret':'secret'}}))).status,403);
 } finally {globalThis.fetch=originalFetch;for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}
});
