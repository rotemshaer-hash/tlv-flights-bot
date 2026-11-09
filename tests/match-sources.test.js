import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseMatchPage,directUrl,fetchLeagueHighlights} from '../lib/match-sources.js';
import {matchMessage,renderCard,cardSvg} from '../lib/match-card.js';
import {sendMessage,TelegramError} from '../lib/telegram.js';
const path='/uefachampionsleague/video/highlights/02ab-demo--team-a-2-1-team-b/';
test('discovery accepts direct matches only and retains dates without inventing them',()=>{
 const result=parseMatchPage('champions',`<a href="/uefachampionsleague/">League</a><article><time datetime="2026-11-09T06:00:00Z"></time><a href="${path}">Highlights: Team A 2-1 Team B</a></article><a href="${path}">Duplicate</a><a href="https://evil.test${path}">Highlights: Evil</a>`);
 assert.equal(result.highlights.length,1);assert.equal(result.highlights[0].published,'2026-11-09T06:00:00.000Z');
 const vod=parseMatchPage('israel-national','<a href="https://vod.sport5.co.il/?Vc=893&Vi=566114">אשדוד ניצחה 1:3</a>');
 assert.equal(vod.highlights[0].published,null);
 assert.equal(directUrl('champions','https://www.uefa.com@evil.test'+path),null);
 assert.equal(directUrl('england','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/article/123/'),null);
});
test('page fetch refuses redirects, oversized pages and non HTML',async()=>{
 const league={key:'champions'};
 await assert.rejects(fetchLeagueHighlights(league,3,async()=>new Response('',{status:302,headers:{location:'https://evil.test'}})));
 await assert.rejects(fetchLeagueHighlights(league,3,async()=>new Response('x',{headers:{'content-type':'application/json'}})));
 await assert.rejects(fetchLeagueHighlights(league,3,async()=>new Response('x'.repeat(2000001),{headers:{'content-type':'text/html'}})));
});
test('branded card escapes source text, preserves attribution and generates a PNG',()=>{
 const m=matchMessage({league:'Test',source:'Official'}, {title:'<script>alert(1)</script>',videoId:'123'});
 assert.equal(m.disable_web_page_preview,true);assert.equal(m.reply_markup.inline_keyboard[0][0].url,'https://youtu.be/123');
 assert.ok(m.text.includes('Official'));assert.ok(!cardSvg(m.card).includes('<script>'));
 assert.equal(renderCard(m.card).subarray(1,4).toString(),'PNG');
 assert.throws(()=>matchMessage({league:'Test'},{title:'Test',url:'https://evil.test/'}));
});
test('Telegram uploads our photo and direct button; API errors propagate without fallback send',async()=>{
 const original=globalThis.fetch;let calls=0;
 try {
 globalThis.fetch=async(url,opts)=>{calls++;assert.ok(url.endsWith('/sendPhoto'));assert.ok(opts.body instanceof FormData);assert.equal(opts.body.get('photo').type,'image/png');assert.equal(JSON.parse(opts.body.get('reply_markup')).inline_keyboard[0][0].url,'https://youtu.be/123');return Response.json({ok:false,error_code:429,parameters:{retry_after:8}},{status:429});};
 const {text,...extra}=matchMessage({league:'Test'},{title:'Match',videoId:'123'});
 await assert.rejects(sendMessage('fake',1,text,extra),e=>e instanceof TelegramError&&e.code===429&&e.retryAfter===8);assert.equal(calls,1);
 }finally{globalThis.fetch=original;}
});
