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
test('league and team choices toggle and removing league removes its teams',async()=>{
 let u=user();await reply('/league spain',u);await reply('/team barcelona',u);assert.deepEqual(u.teams,['barcelona']);
 await reply('/league spain',u);assert.deepEqual(u.teams,[]);assert.deepEqual(u.leagues,[]);
});
test('alerts require an eligible league and explicit opt in; stop preserves choices',async()=>{
 let u=user();await reply('/alerts_on',u);assert.equal(u.alerts,false);
 await reply('/league england',u);await reply('/alerts_on',u);assert.equal(u.alerts,true);
 await reply('/league italy',u);await reply('/alerts_on',u);assert.equal(u.alerts,true);assert.ok(u.subscribed_at);
 await reply('/stop',u);assert.equal(u.alerts,false);assert.ok(u.leagues.includes('italy'));
});
test('team matching handles accents, boundaries and league scope',()=>{
 assert.ok(matchesTeams('Atlético - Barcelona | Resumen','spain',['atletico']));
 assert.ok(matchesTeams('GENOA-MILAN | Highlights','italy',['milan']));
 assert.equal(matchesTeams('International goals | Highlights','italy',['inter']),false);
 assert.equal(matchesTeams('Juventus-Roma | Highlights','italy',['milan']),false);
 assert.ok(matchesTeams('Bayern-Dortmund','germany',['milan']));
});
test('latest filters teams and never falls back to a league homepage',async()=>{
 const u={...user(),leagues:['spain','england'],teams:['barcelona']};
 const r=await reply('/latest',u,{fetchLeagueHighlights:async l=>({highlights:l.key==='england'?[]:[{title:'Barcelona highlights',videoId:'barca'},{title:'Betis highlights',videoId:'betis'}]})});
 assert.equal(r.replies.length,2);assert.equal(r.replies[0].card.url,'https://youtu.be/barca');assert.ok(!r.replies[1].text.includes('https://'));
});
test('legacy country buttons still use existing highlight logic',async()=>{
 const r=await reply('ספרד',user(),{fetchHighlights:async()=>({highlights:[{title:'Match Highlights',videoId:'legacy'}]})});
 assert.equal(r.replies.at(-1).card.url,'https://youtu.be/legacy');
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
  assert.equal(r.replies.length,1,name);assert.ok(!r.replies[0].text.includes('https://'));assert.match(r.replies[0].text,/אינו זמין/);
 }
});
test('new league preferences persist in public command flow and latest includes every source',async()=>{
 const u=user();for(const key of ['champions','france','argentina','usa','israel-national'])await reply(`/league ${key}`,u);
 assert.equal(u.leagues.length,5);const r=await reply('/latest',u,{fetchLeagueHighlights:async()=>({highlights:[]})});assert.equal(r.replies.length,5);
 await reply('/alerts_on',u);assert.equal(u.alerts,true);
});
test('Telegram buttons browse ten leagues and configure preferences without typed commands',async()=>{
 const u=user();
 const home=await reply('/start',u);
 const labels=home.replies[0].reply_markup.keyboard.flat().map(b=>b.text);
 for(const label of ['🏆 כל הליגות','✅ בחירת ליגות','👕 בחירת קבוצות','🔒 פרטיות'])assert.ok(labels.includes(label));
 const browse=await reply('🏆 כל הליגות',u);assert.equal(browse.replies[0].reply_markup.keyboard.length,11);
 await reply('✅ ספרד',u);assert.deepEqual(u.leagues,['spain']);
 const teams=await reply('👕 בחירת קבוצות',u);assert.ok(teams.replies[0].reply_markup.keyboard.flat().some(b=>b.text==='👕 ברצלונה'));
 await reply('👕 ברצלונה',u);assert.deepEqual(u.teams,['barcelona']);
 const privacy=await reply('🔒 פרטיות',u);assert.ok(privacy.replies[0].reply_markup.keyboard.flat().some(b=>b.text==='🗑 מחיקת הנתונים'));
 const confirm=await reply('🗑 מחיקת הנתונים',u);assert.equal(confirm.remove,false);
 assert.equal((await reply('🏠 תפריט ראשי',u)).remove,false);
 const old=await reply('ספרד',u,{fetchLeagueHighlights:async()=>({highlights:[]})});
 assert.ok(old.replies[0].reply_markup.keyboard.flat().some(b=>b.text==='🏆 כל הליגות'));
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
