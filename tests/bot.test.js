import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBot } from '../lib/bot.js';
function harness(overrides={}) {
 let session={step:'idle',data:{}};let id=0;const sent=[],searched=[],saved=[];
 const bot=createBot({
  today:()=> '2026-10-24',getSession:async()=>structuredClone(session),
  setSession:async(_,s)=>{session=structuredClone(s);},clearSession:async()=>{session={step:'idle',data:{}};},
  sendMessage:async(_,__,text,extra)=>{sent.push({text,extra});},answerCallback:async()=>{},
  getUsdToIls:async()=>3.5,searchFlights:async q=>{searched.push(q);return {offers:[]};},
  saveSearch:async(_,d)=>saved.push({id:'abc',data:structuredClone(d)}),listSearches:async()=>saved,deleteSearches:async()=>{saved.length=0;},getMonitorRepository:()=>({deleteUser:async()=>{}}),...overrides,
 });
 const send=async(text,callback=false)=>bot({update_id:++id,...(callback?{callback_query:{id:String(id),data:text,message:{chat:{id:7,type:'private'}}}}:{message:{chat:{id:7,type:'private'},text}})}, {TELEGRAM_BOT_TOKEN:'test'});
 return {send,sent,searched,saved,state:()=>session};
}
test('complete multi-destination search, confirmation, group count, saving and loading',async()=>{
 const h=harness();
 for(const text of ['/search','רומא, אתונה','מחר','29/10/2026','4','2,000','כן','כן']) await h.send(text);
 assert.equal(h.searched.length,0); assert.equal(h.state().step,'confirm');
 await h.send('search:go',true);
 assert.equal(h.searched.length,2);assert.equal(h.searched[0].passengers,4);
 assert.equal(h.state().step,'done');await h.send('save',true);assert.equal(h.saved.length,1);
 await h.send('/saved');assert.match(h.sent.at(-1).text,/בחר חיפוש/);
 await h.send('load:abc',true);assert.equal(h.state().step,'confirm');
});
test('rejects past dates, reversed return, invalid adults, invalid budget and unbounded destinations',async()=>{
 const h=harness();await h.send('/search');await h.send('ATH,FCO,LCA,CDG');assert.equal(h.state().step,'destination');
 await h.send('אתונה');await h.send('2026-10-01');assert.equal(h.state().step,'departDate');
 await h.send('2026-11-01');await h.send('2026-10-30');assert.equal(h.state().step,'returnDate');
 await h.send('0');await h.send('2.5');assert.equal(h.state().step,'passengers');
 await h.send('2');await h.send('abc');assert.equal(h.state().step,'budget');
});
test('search succeeds with USD when FX fails; provider failure leaves usable links',async()=>{
 const h=harness({getUsdToIls:async()=>{throw Error('offline');},searchFlights:async()=>{throw Error('offline');}});
 for(const t of ['/search','אתונה','מחר','0','2','0','לא','לא'])await h.send(t);
 await h.send('search:go',true);
 const failure=h.sent.find(s=>s.text.includes('מקור המחירים לא השיב'));
 assert.ok(failure);assert.equal(failure.extra.reply_markup.inline_keyboard[0][0].text,'Google Flights');
 assert.equal(h.state().step,'done');
});
test('duplicate search click after completion does not launch another search',async()=>{
 const h=harness();for(const t of ['/search','אתונה','מחר','0','1','0','לא','לא'])await h.send(t);
 await h.send('search:go',true);await h.send('search:go',true);assert.equal(h.searched.length,1);
});
test('deletion requires confirmation and erases saved data',async()=>{
 const h=harness();h.saved.push({id:'abc',data:{}});await h.send('/delete');assert.equal(h.saved.length,1);
 await h.send('delete:yes',true);assert.equal(h.saved.length,0);assert.equal(h.state().step,'idle');
});

test('start opens the main page with the complete template, year scan and alerts menu',async()=>{
 const h=harness();await h.send('/start');assert.equal(h.state().step,'idle');
 assert.match(h.sent.at(-1).text,/רדאר הטיסות/);
 assert.ok(h.sent.at(-1).extra.reply_markup.keyboard.some(row=>row.some(b=>b.web_app?.url==='https://tlv-flights-bot.netlify.app/')));
 await h.send('📅 חיפוש שנה קדימה');assert.match(h.sent.at(-1).text,/שנה קדימה/);
});
