import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseMatchPage,directUrl,fetchLeagueHighlights} from '../lib/match-sources.js';
import {matchMessage,renderCard,cardSvg} from '../lib/match-card.js';
import {sendMessage,TelegramError} from '../lib/telegram.js';
const path='/european-qualifiers/video/highlights/02ab-demo--team-a-2-1-team-b/';
test('discovery accepts direct matches only and retains dates without inventing them',()=>{
 const result=parseMatchPage('uefa-qualifiers',`<a href="/european-qualifiers/">League</a><article><time datetime="2026-11-09T06:00:00Z"></time><a href="${path}">Highlights: Team A 2-1 Team B</a></article><a href="${path}">Duplicate</a><a href="https://evil.test${path}">Highlights: Evil</a>`);
 assert.equal(result.highlights.length,1);assert.equal(result.highlights[0].published,'2026-11-09T06:00:00.000Z');
 const vod=parseMatchPage('israel-national','<a href="https://vod.sport5.co.il/?Vc=893&Vi=566114">אשדוד ניצחה 1:3</a>');
 assert.equal(vod.highlights[0].published,null);
 assert.equal(directUrl('uefa-qualifiers','https://www.uefa.com@evil.test'+path),null);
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
test('bundled font renders different text into different PNG pixels',()=>{
 const base={league:'LaLiga',source:'Official source',published:null};
 assert.notDeepEqual(renderCard({...base,title:'ALPHA 2 - 0 BETA'}),renderCard({...base,title:'GAMMA 1 - 1 DELTA'}));
});
test('registration-gated UEFA pages are not returned to viewers',async()=>{
 const result=await fetchLeagueHighlights({key:'uefa-qualifiers'},30,async()=>new Response(`<article><time datetime="${new Date(Date.now()-1000).toISOString()}"></time><a href="${path}">Highlights: Team A 2-1 Team B</a></article>`,{headers:{'content-type':'text/html'}}));
 assert.equal(result.highlights.length,0);assert.equal(result.total,0);
});
test('FIFA feed excludes club highlights from national category',async()=>{
 const {LEAGUES}=await import('../lib/leagues.js');
 const titles=['Brazil v Japan Highlights | FIFA World Cup','Club World Cup Highlights','Futsal World Cup Highlights'];
 const xml='<feed>'+titles.map((title,i)=>`<entry><yt:videoId>test${i}</yt:videoId><title>${title}</title></entry>`).join('')+'</feed>';
 const r=await fetchLeagueHighlights(LEAGUES.find(l=>l.key==='fifa-national'),30,async()=>new Response(xml));assert.equal(r.highlights.length,1);
});
test('Sport 1 video pages yield direct match links with clean titles and skip partial clips',()=>{
 const html=`<a href="/world-soccer/premier-league/video/1992630/"><span>04:02</span><h3 class="title-text">תקציר: יונייטד – וילה 4:4</h3></a>
 <a href="/world-soccer/premier-league/video/1992630/">duplicate</a>
 <a href="/world-soccer/premier-league/video/1992521/"><h3>צפו: 2:2 במחצית</h3></a>
 <a href="/world-soccer/premier-league/video/1992383/"><h3>צפו בשער: ליברפול 0:1</h3></a>
 <a href="/world-soccer/premier-league/video/">generic page</a>
 <a href="/israeli-soccer/ligat-haal/video/1992787/"><h3>צפו: הפועל 0:1</h3></a>`;
 const r=parseMatchPage('england',html,50);assert.equal(r.highlights.length,1);
 assert.equal(r.highlights[0].url,'https://sport1.maariv.co.il/world-soccer/premier-league/video/1992630/');
 assert.equal(r.highlights[0].title,'תקציר: יונייטד – וילה 4:4');
 assert.equal(parseMatchPage('israel',html,50).highlights.length,1);
 assert.equal(directUrl('england','https://evil.test/world-soccer/premier-league/video/1992630/'),null);
});

test('competition cards retain safe palette selection and vary by league',()=>{
 const video={title:'TEAM A 2 - 1 TEAM B',videoId:'123'};
 const italy=matchMessage({key:'italy',league:'Serie A'},video).card;
 const spain={...italy,competition:'spain'};
 assert.notDeepEqual(renderCard(italy),renderCard(spain));
 assert.ok(!cardSvg({...italy,competition:'<script>'}).includes('<script>'));
});

test('Champions League comes from Sport 5 recaps and Ligat HaAl drops misfiled national-team clips',()=>{
 const ucl=parseMatchPage('champions',`<a href="https://vod.sport5.co.il/?Vc=893&Vi=566315&x=1">פנרבחצ'ה הדהימה את ליברפול 2:3</a>
 <a href="https://vod.sport5.co.il/">וידאו</a><a href="https://www.uefa.com/uefachampionsleague/video/highlights/a-b/">Highlights: A 2-1 B</a>
 <a href="https://vod.sport5.co.il/?Vc=893&Vi=566999">מסיבת עיתונאים לפני המשחק</a>`,10);
 assert.deepEqual(ucl.highlights.map(v=>v.url),['https://vod.sport5.co.il/?Vc=893&Vi=566315']);
 const il=parseMatchPage('israel',`<a href="/israeli-soccer/ligat-haal/video/2000439/"><h3>צפו: דור פרץ כבש שער נדיר, ישראל סיימה בתיקו 1:1 מול אוסטריה</h3></a>
 <a href="/israeli-soccer/ligat-haal/video/1992787/"><h3>צפו: אלקוקין כבש בדקה ה-91 ונתן להפועל ת"א 0:1 דרמטי</h3></a>`,10);
 assert.deepEqual(il.highlights.map(v=>v.url),['https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1992787/']);
});

// Real headlines from Sport 1's VOD pages, 19.11.2026.
test('Sport 1 VOD pages: one recap per match, no European games or single-goal clips',()=>{
 const a=(id,t,s='israeli-soccer/ligat-haal')=>`<a href="/${s}/video/${id}/"><h3>${t}</h3></a>`;
 const il=parseMatchPage('israel',[
  a(1991877,'צפו: בית"ר ירושלים המשיכה לאכזב עם 1:1 מול עירוני טבריה'),
  a(1991564,'צפו: הפועל ירושלים ובני סכנין נפרדו ב-1:1 בטדי'),
  a(1991556,'צפו: בית"ר ירושלים המאכזבת סיימה ב-1:1 עם עירוני טבריה'),
  a(1990608,'צפו: יחזקאל מעלה את מכבי תל אביב ל-0:1 על מכבי פתח תקוה'),
  a(1990374,'צפו בתקציר: הפועל באר שבע הפסידה 2:0 לאופי כרתים בליגה האירופית'),
 ].join(''),20);
 assert.deepEqual(il.highlights.map(v=>v.url.split('/').at(-2)),['1991877','1991564']);
 const pl=parseMatchPage('england',[
  a(1991363,'צפו: מרטין אודגור העניק לארסנל 0:1 קטן על האל ויציאה לפגרה מהפסגה','world-soccer/premier-league'),
  a(1991327,'צפו: מרטין אודגור העניק לארסנל 0:1 קטן על האל','world-soccer/premier-league'),
  a(1985491,'צפו: מנצ\'סטר יונייטד הפסידה 2:0 לצ\'לסי, שער יפה לרוג\'רס ופאלמר הוסיף','world-soccer/premier-league'),
  a(1981142,'צפו: 90 דקות לענאן חלאילי, קריסטל פאלאס הפסידה 2:0 לניוקאסל','world-soccer/premier-league'),
 ].join(''),20);
 assert.deepEqual(pl.highlights.map(v=>v.url.split('/').at(-2)),['1991363','1985491','1981142']);
});

test('Sport 5 widget leagues keep recaps that scrolled off the three-item list',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const {readFile}=await import('node:fs/promises');
 const db=new PGlite();
 try{
  for(const f of ['20261119230000_seen_videos','20261120090000_seen_videos_published'])await db.exec(await readFile(new URL(`../netlify/database/migrations/${f}.sql`,import.meta.url),'utf8'));
  const pool={query:db.query.bind(db)};
  const page=ids=>async url=>{if(String(url).includes('Vi=')){const id=Number(new URL(url).searchParams.get('Vi'));return new Response('<meta name="keywords" content="כדורגל עולמי, ליגת האלופות"><script type="application/ld+json">'+JSON.stringify({'@type':'VideoObject',name:'משחק '+id+' 2:1',description:'תקציר: א - ב',uploadDate:new Date(t+(id===7?11*864e5:id===8?6*864e5:0)-10000+id*100).toISOString(),contentUrl:'https://playern.sport5.co.il/player.html'})+'</script>',{headers:{'content-type':'text/html'}});}return new Response(ids.map(i=>`<a href="https://vod.sport5.co.il/?Vc=893&Vi=${i}">משחק ${i} 2:1</a>`).join(''),{headers:{'content-type':'text/html'}});};
  const ids=r=>r.highlights.map(v=>v.url.split('Vi=')[1]);
  const t=Date.now();
  assert.deepEqual(ids(await fetchLeagueHighlights({key:'champions'},15,page([3,2,1]),{pool,now:t})),['3','2','1']);
  assert.deepEqual(ids(await fetchLeagueHighlights({key:'champions'},15,page([6,5,4]),{pool,now:t+60000})),['6','5','4','3','2','1']);
  assert.deepEqual(ids(await fetchLeagueHighlights({key:'champions'},2,page([6,5,4]),{pool,now:t+120000})),['6','5']);
  // Once a new matchday is in, the previous round no longer trails under it.
  assert.deepEqual(ids(await fetchLeagueHighlights({key:'champions'},15,page([8]),{pool,now:t+6*864e5})),['8']);
  // Ten days on, the old round has aged out.
  assert.deepEqual(ids(await fetchLeagueHighlights({key:'champions'},15,page([7]),{pool,now:t+11*864e5})),['7']);
  // Other leagues and a missing table don't change today's behaviour.
  assert.deepEqual(ids(await fetchLeagueHighlights({key:'israel-national'},15,page([9]),{pool:{query:async()=>{throw Error('no table')}}})),['9']);
 }finally{await db.close();}
});

test('club names come straight from the league body recap titles',async()=>{
 const {recapTeams}=await import('../lib/match-sources.js');
 assert.deepEqual(recapTeams('מחזור 13 | תקציר: מ.ס. קריית ים - מ.ס. אשדוד 0-4'),['מ.ס. קריית ים','מ.ס. אשדוד']);
 assert.deepEqual(recapTeams('מחזור 10 | תקציר: הפועל ב"ש - הפועל ת"א 1-0'),['הפועל ב"ש','הפועל ת"א']);
 assert.deepEqual(recapTeams('VALENCIA CF 0 - 3 REAL MADRID | RESUMEN'),[]);
});

test('the Mini App endpoint lists clubs and filters one club across more rounds',async()=>{
 const {default:handler}=await import('../netlify/functions/mini-highlights.js');
 const original=globalThis.fetch;const urls=[];
 const round=n=>`<feed><entry><yt:videoId>round${n}home1</yt:videoId><title>מחזור ${n} | תקציר: מכבי ת"א - מכבי פ"ת 2-2</title><published>2026-11-0${n}T10:00:00+00:00</published></entry>
  <entry><yt:videoId>round${n}home2</yt:videoId><title>מחזור ${n} | תקציר: הפועל ב"ש - הפועל ת"א 1-0</title><published>2026-11-0${n}T09:00:00+00:00</published></entry></feed>`;
 const lists=[1,2,3,4,5,6,7].map(n=>`{"lockupViewModel":{"contentId":"PLroundlist000${n}","metadata":{"lockupMetadataViewModel":{"title":{"content":"תקצירים 26/27: מחזור ${8-n} בליגת Winner"}}}}}`).join(',');
 try{
  globalThis.fetch=async url=>{urls.push(String(url));
   if(String(url).includes('/playlists?'))return new Response(`<script>var ytInitialData = {"items":[${lists}]};</script>`);
   const n=8-Number(String(url).match(/PLroundlist000(\d)/)?.[1]);return new Response(round(n));};
  const all=await (await handler(new Request('https://x/.netlify/functions/mini-highlights?league=israel'))).json();
  assert.deepEqual(all.teams,['הפועל ב"ש','הפועל ת"א','מכבי ת"א','מכבי פ"ת'].sort((a,b)=>a.localeCompare(b,'he')));
  assert.equal(all.highlights.length,4);
  urls.length=0;
  const club=await (await handler(new Request('https://x/.netlify/functions/mini-highlights?league=israel&team='+encodeURIComponent('מכבי ת"א')))).json();
  assert.equal(club.highlights.length,6);assert.ok(club.highlights.every(v=>v.title.includes('מכבי ת"א')));
  assert.equal(urls.filter(u=>u.includes('playlist_id=')).length,6);
 }finally{globalThis.fetch=original;}
});

test('NBA keeps full games seen earlier in the night, with their real dates',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const {readFile}=await import('node:fs/promises');const {LEAGUES}=await import('../lib/leagues.js');
 const db=new PGlite();
 try{
  for(const f of ['20261119230000_seen_videos','20261120090000_seen_videos_published'])await db.exec(await readFile(new URL(`../netlify/database/migrations/${f}.sql`,import.meta.url),'utf8'));
  const pool={query:db.query.bind(db)};const nba=LEAGUES.find(l=>l.key==='nba');
  const feed=games=>async()=>new Response(`<feed>${games.map(([id,t,p])=>`<entry><yt:videoId>${id}</yt:videoId><title>${t}</title><published>${p}</published></entry>`).join('')}
   <entry><yt:videoId>clip0000001</yt:videoId><title>Wemby Debuts the SHUNK</title><published>2026-11-20T04:25:45+00:00</published></entry></feed>`);
  const t=Date.parse('2026-11-20T04:00:00Z');
  await fetchLeagueHighlights(nba,15,feed([['game0000001','CLIPPERS at SPURS | FULL GAME HIGHLIGHTS | November 19, 2026','2026-11-20T03:48:59+00:00']]),{pool,now:t});
  const later=await fetchLeagueHighlights(nba,15,feed([['game0000002','KNICKS at TIMBERWOLVES | FULL GAME HIGHLIGHTS | November 19, 2026','2026-11-20T03:57:27+00:00']]),{pool,now:t+3600000});
  assert.deepEqual(later.highlights.map(v=>[v.url,v.published]),[
   ['https://youtu.be/game0000002','2026-11-20T03:57:27.000Z'],['https://youtu.be/game0000001','2026-11-20T03:48:59.000Z']]);
 }finally{await db.close();}
});

test('YouTube recaps keep the link preview so they play in Telegram; other sources keep the card', async () => {
 const {playableInTelegram}=await import('../lib/match-card.js');
 const yt=playableInTelegram(matchMessage({league:'LaLiga'},{title:'A 1-0 B',url:'https://youtu.be/abcdefghijk'}));
 assert.equal(yt.card,undefined);assert.equal(yt.disable_web_page_preview,undefined);assert.equal(yt.link_preview_options.url,'https://youtu.be/abcdefghijk');
 const s5=playableInTelegram(matchMessage({league:'UCL'},{title:'A 1-0 B',url:'https://watch.sport5.co.il/x'}));
 assert.ok(s5.card);assert.equal(s5.link_preview_options,undefined);
 const original=globalThis.fetch;let body;
 try{globalThis.fetch=async(url,opts)=>{body=JSON.parse(opts.body);assert.ok(url.endsWith('/sendMessage'));return Response.json({ok:true,result:{message_id:1}});};
  const {text,...extra}=yt;await sendMessage('fake',1,text,extra);
  assert.equal(body.disable_web_page_preview,undefined);assert.equal(body.link_preview_options.prefer_large_media,true);
 }finally{globalThis.fetch=original;}
});
test('Premier League: Sport 1 recap articles from the section join the VOD page, without repeats', async () => {
 const card=(path,title)=>`<a href="https://sport1.maariv.co.il/world-soccer/premier-league/${path}/" class="cta-post"><span class="sport1-post-entry-label">צפו בתקציר</span><h3>${title}</h3></a>`;
 const pages={
  'https://sport1.maariv.co.il/vod/world-soccer/premier-league/':card('video/2008785',"צפו: אסטון וילה סיימה ב-2:2 מול איפסוויץ'")+card('video/2007964','צפו בתקציר: צ\'לסי נכנעה 3:2 לנוטינגהאם פורסט'),
  'https://sport1.maariv.co.il/world-soccer/premier-league/':card('article/2007401','הסיוט נמשך: מנצ\'סטר יונייטד הובסה בבית 4:0 ע"י ברנטפורד | צפו')+card('article/2007948','צפו בתקציר: צ\'לסי נכנעה 3:2 לנוטינגהאם פורסט')+card('article/2008644','פוצ\'טינו: "מבינים את האוהדים"')};
 const r=await fetchLeagueHighlights({key:'england'},15,async url=>new Response(pages[url]||'',{headers:{'content-type':'text/html'}}));
 assert.deepEqual(r.highlights.map(v=>v.url.split('/').at(-2)),['2008785','2007964','2007401']);
});
