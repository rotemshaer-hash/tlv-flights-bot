import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {channelCandidates,isSeniorRecap,parseBroadcasterVideo,mergeNationalVideos,fetchNationalHighlights,fixtureKey} from '../lib/national-highlights.js';
import {parseMatchPage} from '../lib/match-sources.js';
import {cardData,matchMessage} from '../lib/match-card.js';
const now=Date.parse('2026-11-13T08:00:00Z');
const url='https://sport1.maariv.co.il/world-soccer/nations-league/video/1996227/';
const page=`<script type="application/ld+json">{"datePublished":"2026-11-12T22:09:33Z"}</script>
<script>pageGlobals = {"post":{"title":"תקציר: אנגליה – קרואטיה 1:2"}};</script>
<embed src="https://player.maariv.co.il/public/player.html?media=4118919">`;
test('broadcaster requires a dated real player and converts Hebrew scores correctly',()=>{
 const video=parseBroadcasterVideo(page,url,now);assert.equal(video.title,'England 2-1 Croatia | Highlights');
 assert.equal(video.requiresRegistration,false);
 assert.equal(parseBroadcasterVideo(page.replace('player.maariv.co.il','evil.test'),url,now),null);
 assert.equal(parseBroadcasterVideo(page,url,now+3*86400000),null);
});
test('open fixture replaces UEFA counterpart, rejects expired clips and preserves other games',()=>{
 const open=parseBroadcasterVideo(page,url,now);
 const uefa={title:'Highlights: England 2-1 Croatia',url:'https://www.uefa.com/test',published:'2026-11-13T07:00:00Z',requiresRegistration:true};
 const second={...uefa,title:'Highlights: Armenia 1-1 Cyprus',url:'https://www.uefa.com/other'};
 assert.equal(fixtureKey(open),fixtureKey(uefa));
 const r=mergeNationalVideos([uefa,open,second,{...second,url:'old',published:'2026-10-01'}],30,now);
 assert.equal(r.highlights.length,1);assert.equal(r.highlights[0].url,url);
 assert.equal(mergeNationalVideos([second],30,now+3*86400000).highlights.length,0);
});
test('federation list rejects youth, women, compilations and simulations',()=>{
 for(const title of ['Under 20 Highlights','U19 : France - Norway résumé','England WU23 highlights','Spain sub-15 Resumen','Italy Highlights Femminile','England ultimate highlights','France simulation highlights'])assert.equal(isSeniorRecap(title),false,title);
 assert.ok(isSeniorRecap('England 2-1 Croatia | UEFA Nations League Highlights'));
 const html='var ytInitialData = '+JSON.stringify({contents:[{videoRenderer:{videoId:'abcdefghijk',title:{runs:[{text:'England 2-1 Croatia | Highlights'}]},publishedTimeText:{simpleText:'8 hours ago'}}},{videoRenderer:{videoId:'oldvideo123',title:{runs:[{text:'England 3-0 Czechia | Highlights'}]},publishedTimeText:{simpleText:'1 month ago'}}}]})+';';
 assert.deepEqual(channelCandidates(html).map(v=>v.videoId),['abcdefghijk']);
});
test('UEFA dates come from timeago metadata instead of disappearing',()=>{
 const r=parseMatchPage('uefa-national',`<div class="js-video-item"><a href="/uefanationsleague/video/highlights/demo--armenia-cyprus/" title="Highlights: Armenia 1-1 Cyprus"><span data-plugin="timeago" data-options='{ "targetDate":"2026-11-12T23:12:29Z" }'></span></a></div>`);
 assert.equal(r.highlights[0].published,'2026-11-12T23:12:29.000Z');
});
test('parallel source failures retain open clips; all discovery stays allowlisted',async()=>{
 const fetcher=async u=>{
  if(u==='https://sport1.maariv.co.il/world-soccer/nations-league/video/')return new Response(`<a href="${url}">Recap</a><a href="https://evil.test/">Highlights</a>`,{headers:{'content-type':'text/html'}});
  if(u===url)return new Response(page,{headers:{'content-type':'text/html'}});
  if(new URL(u).hostname==='evil.test')assert.fail('untrusted discovery');
  throw Error('blocked');
 };
 const r=await fetchNationalHighlights(40,fetcher,parseMatchPage,now);assert.ok(r.highlights.every(v=>new URL(v.url).hostname!=='www.uefa.com'));
 assert.ok(r.highlights.some(v=>v.url===url&&!v.requiresRegistration));assert.equal(r.highlights.filter(v=>v.requiresRegistration).length,0);
});
test('registration status survives API cards and Telegram captions',()=>{
 const video={title:'Highlights: Armenia 1-1 Cyprus',url:'https://www.uefa.com/uefanationsleague/video/highlights/demo/',requiresRegistration:true};
 assert.ok(cardData({key:'uefa-national',league:'UEFA National Teams'},video).requiresRegistration);
 assert.match(matchMessage({league:'UEFA National Teams'},video).text,/Registration required/);
 assert.match(matchMessage({league:'UEFA National Teams'},video).reply_markup.inline_keyboard[0][0].text,/Sign up/);
});
