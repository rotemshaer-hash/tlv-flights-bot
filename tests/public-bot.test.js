import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicReply} from '../lib/public-bot.js';
import {matchesTeams} from '../lib/teams.js';
import {getOffers} from '../lib/offers.js';
import {createWebhook} from '../netlify/functions/telegram-webhook.js';
import setup from '../netlify/functions/setup.js';
import {decodeEntities} from '../lib/youtube.js';
const user=()=>({chat_id:1,leagues:[],teams:[],alerts:false,subscribed_at:null});
const update=text=>({update_id:1,message:{chat:{id:1,type:'private'},from:{id:1},text}});
const reply=(text,u=user(),deps={})=>publicReply(update(text),u,{},deps);


test('team matching handles accents, boundaries and league scope',()=>{
 assert.ok(matchesTeams('Atlético - Barcelona | Resumen','spain',['atletico']));
 assert.ok(matchesTeams('GENOA-MILAN | Highlights','italy',['milan']));
 assert.equal(matchesTeams('International goals | Highlights','italy',['inter']),false);
 assert.equal(matchesTeams('Juventus-Roma | Highlights','italy',['milan']),false);
 assert.ok(matchesTeams('Bayern-Dortmund','germany',['milan']));
});


test('delete needs a separate explicit confirmation',async()=>{
 assert.equal((await reply('/delete')).remove,false);assert.equal((await reply('/delete_confirm')).remove,true);
});
test('offers disabled by default; rejects executable and credential-bearing URLs',()=>{
 const offers=[{id:'ok',title:'Football',url:'https://example.com/shop'},{id:'bad',title:'Bad',url:'javascript:alert(1)'},{id:'auth',title:'Bad',url:'https://user:pass@example.com'}];
 assert.deepEqual(getOffers({AFFILIATE_OFFERS_JSON:JSON.stringify(offers)}),[]);
 assert.equal(getOffers({OFFERS_ENABLED:'true',AFFILIATE_OFFERS_JSON:JSON.stringify(offers)}).length,1);
});
test('webhook refuses wrong method, absent/invalid secrets and nonproduction delivery',async()=>{
 const base={TELEGRAM_BOT_TOKEN:'test',WEBHOOK_SECRET:'secret',CONTEXT:'production',BOT_DELIVERY_ENABLED:'true'};
 const handler=createWebhook({env:()=>base,pool:()=>{throw Error('must not access DB');}});
 assert.equal((await handler(new Request('https://example.com'))).status,405);
 assert.equal((await handler(new Request('https://example.com',{method:'POST'}))).status,403);
 const req=()=>new Request('https://example.com',{method:'POST',headers:{'x-telegram-bot-api-secret-token':'secret'},body:'{}'});
 base.WEBHOOK_SECRET='';assert.equal((await handler(req())).status,403);
 base.WEBHOOK_SECRET='secret';base.CONTEXT='deploy-preview';assert.equal((await handler(req())).status,503);
});
test('webhook validates JSON, size and private user identity before DB',async()=>{
 const handler=createWebhook({env:()=>({TELEGRAM_BOT_TOKEN:'t',WEBHOOK_SECRET:'s',CONTEXT:'production',BOT_DELIVERY_ENABLED:'true'}),pool:()=>{throw Error('no DB');}});
 const req=body=>new Request('https://example.com',{method:'POST',headers:{'x-telegram-bot-api-secret-token':'s'},body});
 assert.equal((await handler(req('{'))).status,400);
 assert.equal((await handler(req(' '.repeat(16385)))).status,413);
 const u=update('/start');u.message.chat.type='group';assert.equal((await (await handler(req(JSON.stringify(u)))).json()).ignored,true);
 u.message.chat.type='private';u.message.from.id=2;assert.equal((await (await handler(req(JSON.stringify(u)))).json()).ignored,true);
});
test('transaction failure returns 503 so Telegram can retry; dispatch failure preserves 200',async()=>{
 const env=()=>({TELEGRAM_BOT_TOKEN:'t',WEBHOOK_SECRET:'s',CONTEXT:'production',BOT_DELIVERY_ENABLED:'true'});
 const req=()=>new Request('https://example.com',{method:'POST',headers:{'x-telegram-bot-api-secret-token':'s'},body:JSON.stringify(update('/start'))});
 assert.equal((await createWebhook({env,pool:async()=>{throw Error();}})(req())).status,503);
 assert.equal((await createWebhook({env,pool:async()=>({}),process:async()=>({queued:1}),dispatch:async()=>{throw Error();}})(req())).status,200);
});
test('setup blocks browser GET and unauthenticated POST',async()=>{
 assert.equal((await setup(new Request('https://example.com'))).status,405);
 assert.equal((await setup(new Request('https://example.com',{method:'POST'}))).status,403);
});
test('invalid unicode entities do not crash RSS parser',()=>{assert.equal(decodeEntities('&#99999999;'),'&#99999999;');});
test('all five new league buttons report unavailable sources without generic links',async()=>{
 for(const name of ['ליגת האלופות','צרפת','ארגנטינה','ארה״ב','לאומית ישראל']){
  const r=await reply(name,user(),{fetchHighlights:async()=>{throw Error('must not fetch unverified source');}});
  assert.equal(r.replies.length,1,name);assert.ok(!r.replies[0].text.includes('https://'));assert.match(r.replies[0].text,/temporarily unavailable/);
 }
});


test('Functions deployment context enables production without build CONTEXT and rejects previews',async()=>{
 const {runtimeEnv}=await import('../lib/runtime-env.js');
 const {deliveryEnabled}=await import('../lib/security.js');
 assert.equal(deliveryEnabled(runtimeEnv({deploy:{context:'production'}},{BOT_DELIVERY_ENABLED:'true'})),true);
 assert.equal(deliveryEnabled(runtimeEnv({deploy:{context:'deploy-preview'}},{BOT_DELIVERY_ENABLED:'true',CONTEXT:'production'})),false);
 assert.equal(deliveryEnabled(runtimeEnv({},{BOT_DELIVERY_ENABLED:'true',CONTEXT:'production'})),false);
 let called=0;
 const handler=createWebhook({env:ctx=>runtimeEnv(ctx,{TELEGRAM_BOT_TOKEN:'fake',WEBHOOK_SECRET:'secret',BOT_DELIVERY_ENABLED:'true'}),pool:async()=>({}),process:async()=>{called++;return {};},dispatch:async()=>{}});
 const response=await handler(new Request('https://example.test',{method:'POST',headers:{'x-telegram-bot-api-secret-token':'secret'},body:JSON.stringify(update('Start'))}),{deploy:{context:'production'}});
 assert.equal(response.status,200);assert.equal(called,1);
});
test('simple English menu exposes every competition without settings or saved teams',async()=>{
 const r=await reply('Start');const labels=r.replies[0].reply_markup.keyboard.flat().map(b=>b.text);
 const {LEAGUES}=await import('../lib/leagues.js');assert.equal(labels.length,LEAGUES.length);assert.ok(labels.includes('🏀 NBA'));assert.ok(labels.includes('🌐 FIFA National Teams'));assert.ok(labels.includes('🌍 UEFA National Teams'));
 assert.ok(labels.every(l=>!/[\u0590-\u05ff]/.test(l)));
 for(const old of ['/teams','/settings','/alerts_on','⚙️ העדפות']){
  const u={...user(),leagues:['spain'],teams:['barcelona'],alerts:true};await reply(old,u);
  assert.deepEqual(u.leagues,[]);assert.deepEqual(u.teams,[]);assert.equal(u.alerts,false);
 }
});
test('each league tap fetches fresh highlights, ignores saved teams and preserves watch buttons',async()=>{
 let calls=0;const deps={fetchLeagueHighlights:async()=>({highlights:Array.from({length:12},(_,i)=>({title:'TEAM A - TEAM B Highlights '+i,videoId:'video'+(++calls)}))})};
 const u={...user(),teams:['barcelona'],leagues:['italy']};
 const first=await reply('LaLiga',u,deps);const second=await reply('LaLiga',u,deps);
 assert.equal(first.replies.length,13);assert.notEqual(first.replies[1].card.url,second.replies[1].card.url);
 assert.equal(first.replies[0].reply_markup,undefined);
 assert.ok(first.replies[1].reply_markup.inline_keyboard[0][0].url);
 assert.deepEqual(u.leagues,[]);assert.deepEqual(u.teams,[]);
});
test('all competitions handle empty or failed sources in English',async()=>{
 const {LEAGUES}=await import('../lib/leagues.js');
 for(const l of LEAGUES){
  const empty=await reply(l.league,user(),{fetchLeagueHighlights:async()=>({highlights:[]})});
  assert.match(empty.replies[0].text,/No match highlights/);
  const failed=await reply(l.league,user(),{fetchLeagueHighlights:async()=>{throw Error();}});
  assert.match(failed.replies[0].text,/temporarily unavailable/);
 }
});

test('every flag or symbol button routes to its competition and keeps plain names working',async()=>{
 const {LEAGUES,leagueLabel,matchLeague}=await import('../lib/leagues.js');
 const home=await reply('/start');
 assert.equal(home.replies[0].reply_markup.one_time_keyboard,true);
 const labels=home.replies[0].reply_markup.keyboard.flat().map(b=>b.text);
 assert.deepEqual(labels,LEAGUES.map(leagueLabel));
 for(const league of LEAGUES){
  assert.ok(league.icon);
  assert.equal(matchLeague(leagueLabel(league)),league);
  assert.equal(matchLeague(league.league),league);
  let selected;
  const r=await reply(leagueLabel(league),user(),{fetchLeagueHighlights:async(l)=>{selected=l.key;return {highlights:[]};}});
  assert.equal(selected,league.key);
  assert.ok(r.replies[0].text.startsWith(leagueLabel(league)));
 }
});
