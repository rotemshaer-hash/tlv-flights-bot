import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {channelCandidates,isSeniorRecap,parseBroadcasterVideo,mergeNationalVideos,fetchNationalHighlights,fixtureKey,parseWallaRecaps,wallaCandidates} from '../lib/national-highlights.js';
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
test('local-language recaps identify the same fixture and exclude club uploads',()=>{
 const title='Maç Özeti | Türkiye 1-2 Belçika | UEFA Uluslar A Ligi';
 assert.ok(isSeniorRecap(title));
 assert.equal(fixtureKey({title}),fixtureKey({title:'Türkiye 1-2 Belgium | Highlights'}));
 for(const t of ['Maç Özeti | Türkiye 3-1 Slovakya | U19','Maç Özeti | Türkiye Kadın - Finland','Հայաստան-Կիպրոս Մ-17 խաղի ամփոփում','Albania Finland Highlights PES 21'])assert.equal(isSeniorRecap(t),false,t);
 assert.ok(isSeniorRecap('Kopsavilkums | Latvija - Melnkalne'));
 assert.ok(isSeniorRecap('Обзор матча Беларусь — Сан-Марино'));
 const html='var ytInitialData = '+JSON.stringify({contents:[title,'Maç Özeti | Malatya - Kırşehir'].map((title,i)=>({videoRenderer:{videoId:i?'clubvideo12':'x-L0LGxbMIo',title:{runs:[{text:title}]},publishedTimeText:{simpleText:'17 hours ago'}}}))})+';';
 assert.deepEqual(channelCandidates(html,true).map(v=>v.videoId),['x-L0LGxbMIo']);
});
test('reviewed federation discovery still enforces current player region, identity and age',async()=>{
 const player={videoDetails:{videoId:'x-L0LGxbMIo',channelId:'UCVoNfzLtczc_TV8-xKjcmKg',title:'Maç Özeti | Türkiye 1-2 Belçika | UEFA Uluslar A Ligi'},playabilityStatus:{status:'OK'},microformat:{playerMicroformatRenderer:{publishDate:'2026-11-12T20:00:03Z',availableCountries:['IL','TR']}}};
 const run=async(p,date=now)=>fetchNationalHighlights(50,async url=>{
  if(url==='https://www.youtube.com/watch?v=x-L0LGxbMIo&hl=en&gl=IL')return new Response('var ytInitialPlayerResponse = '+JSON.stringify(p)+';',{headers:{'content-type':'text/html'}});
  throw Error('discovery listing temporarily unavailable');
 },parseMatchPage,date);
 assert.ok((await run(player)).highlights.some(v=>v.url==='https://youtu.be/x-L0LGxbMIo'&&!v.requiresRegistration));
 const rejects=[{...player,playabilityStatus:{status:'LOGIN_REQUIRED'}},{...player,videoDetails:{...player.videoDetails,channelId:'untrusted-uploader'}},{...player,microformat:{playerMicroformatRenderer:{...player.microformat.playerMicroformatRenderer,availableCountries:['TR']}}},{...player,microformat:{playerMicroformatRenderer:{...player.microformat.playerMicroformatRenderer,publishDate:'2026-10-01'}}}];
 for(const p of rejects)assert.ok(!(await run(p)).highlights.some(v=>v.url==='https://youtu.be/x-L0LGxbMIo'));
 assert.equal((await run(player,now+3*86400000)).highlights.length,0);
});
test('reviewed editorial recap admits only its exact video and never crawls its channel',async()=>{
 const player={videoDetails:{videoId:'M9QfF9LG_NM',channelId:'UCOE2dUAZYQM6EJfNbiNH7Cw',title:'ARMENIA 1-1 CYPRUS | FULL GOALS AND HIGHLIGHTS'},playabilityStatus:{status:'OK'},microformat:{playerMicroformatRenderer:{publishDate:'2026-11-12T19:52:01Z',availableCountries:['IL']}}};
 const run=async p=>fetchNationalHighlights(50,async url=>{
  assert.ok(!url.includes('/channel/UCOE2dUAZYQM6EJfNbiNH7Cw/'));
  if(url.includes('watch?v=M9QfF9LG_NM'))return new Response('var ytInitialPlayerResponse = '+JSON.stringify(p)+';',{headers:{'content-type':'text/html'}});
  throw Error('unavailable');
 },parseMatchPage,now);
 assert.equal((await run(player)).highlights.find(v=>v.id==='M9QfF9LG_NM').source,'Urish Football · YouTube');
 assert.ok(!(await run({...player,videoDetails:{...player.videoDetails,title:'Italy 3-1 France | Highlights'}})).highlights.some(v=>v.id==='M9QfF9LG_NM'));
});
test('datacenter bot challenge uses a bounded verified cache, never ordinary login or a regional block',async()=>{
 const checked=Date.parse('2026-11-14T18:30:00Z');
 const challenge={playabilityStatus:{status:'LOGIN_REQUIRED',reason:"Sign in to confirm you’re not a bot"}};
 const run=async(p,date=checked)=>fetchNationalHighlights(50,async url=>{
  if(url.includes('watch?v=x-L0LGxbMIo'))return new Response('var ytInitialPlayerResponse = '+JSON.stringify(p)+';',{headers:{'content-type':'text/html'}});
  throw Error('unavailable');
 },parseMatchPage,date);
 assert.ok((await run(challenge)).highlights.some(v=>v.id==='x-L0LGxbMIo'));
 assert.equal((await run(challenge)).highlights.find(v=>v.id==='x-L0LGxbMIo').matchDate,'2026-11-12');
 assert.ok(!(await run({playabilityStatus:{status:'LOGIN_REQUIRED',reason:'Sign in to confirm your age'}})).highlights.some(v=>v.id==='x-L0LGxbMIo'));
 const blocked={...challenge,videoDetails:{videoId:'x-L0LGxbMIo'},microformat:{playerMicroformatRenderer:{availableCountries:['TR']}}};
 assert.ok(!(await run(blocked)).highlights.some(v=>v.id==='x-L0LGxbMIo'));
 assert.ok(!(await run(challenge,checked+86400000)).highlights.some(v=>v.id==='x-L0LGxbMIo'));
});
test('Walla metadata requires a fresh national recap and an exact trusted public player',()=>{
 const date=Date.parse('2026-11-14T18:30:00Z'),url='https://sports.walla.co.il/item/9991111';
 const v={'@type':'VideoObject',name:'תקציר: סרביה - גרמניה 3:1',uploadDate:'2026-11-13T21:30:00Z',contentUrl:'https://armageddon-media-proxy.walla.cloud/walla/destination/12345/hls/1280x720/index.m3u8'};
 const page=x=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[{video:x}]})+'</script>';
 const [match]=parseWallaRecaps(page(v),url,date);assert.equal(match.title,'Serbia 1-3 Germany | Highlights');assert.equal(match.publicationKey,'national:walla:12345');
 const israel=parseWallaRecaps(page({...v,name:'תקציר ליגת האומות: נבחרת קוסובו - נבחרת ישראל 0:0'}),url,date);
 assert.equal(israel[0].title,'Kosovo 0-0 Israel | Highlights');assert.equal(israel[0].source,'Walla Sport');
 assert.equal(parseWallaRecaps('<h1>לקראת המשחק: סרביה - גרמניה</h1>'+page(v),url,date).length,0);
 for(const bad of [{...v,contentUrl:v.contentUrl.replace('walla.cloud','evil.test')},{...v,uploadDate:'2026-10-01'},{...v,name:'תקציר: באיירן מינכן - דורטמונד 1:2'}])assert.equal(parseWallaRecaps(page(bad),url,date).length,0);
 assert.equal(parseWallaRecaps(page(v),'https://evil.test/item/9991111',date).length,0);
 const index='<a href="https://evil.test/item/11">הולנד יוון 0:7</a><a href="/item/9991111">תקציר סרביה גרמניה 3:1</a>';
 assert.deepEqual(wallaCandidates(index),[url]);
});
test('Walla discovery follows new index entries automatically and checks actual playlist access',async()=>{
 const date=Date.parse('2026-11-14T18:30:00Z'),url='https://sports.walla.co.il/item/9991111';
 const player='https://armageddon-media-proxy.walla.cloud/walla/destination/12345/hls/1280x720/index.m3u8';
 const page='<script type="application/ld+json">'+JSON.stringify({video:{'@type':'VideoObject',name:'תקציר: הולנד - יוון 0:7',uploadDate:'2026-11-13T20:40:00Z',contentUrl:player}})+'</script>';
 const run=async(playlist,rss=false)=>fetchNationalHighlights(50,async u=>{
  if(u==='https://rss.walla.co.il/feed/316'&&rss)return new Response('<rss><channel><item><title>הולנד יוון 0:7 ליגת האומות</title><link>'+url+'</link></item></channel></rss>',{headers:{'content-type':'text/xml'}});
  if(u==='https://sports.walla.co.il/category/316'){assert.ok(!rss,'lightweight feed should avoid fetching the category page');return new Response('<a href="/item/9991111">הולנד יוון 0:7 ליגת האומות</a>',{headers:{'content-type':'text/html'}});}
  if(u===url)return new Response(page,{headers:{'content-type':'text/html'}});
  if(u===player)return new Response(playlist);
  throw Error('other source unavailable');
 },parseMatchPage,date);
 assert.ok((await run('#EXTM3U\n#EXTINF:10,\nindex0.ts')).highlights.some(v=>v.title==='Netherlands 7-0 Greece | Highlights'));
 const fed=await run('#EXTM3U\n#EXTINF:10,\nindex0.ts',true);assert.ok(fed.highlights.some(v=>v.url===url));assert.ok(fed.sourceHealth.some(v=>v.source==='walla'&&v.index==='rss'));
 assert.ok(!(await run('<html>Sign in</html>')).highlights.some(v=>v.url===url));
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
