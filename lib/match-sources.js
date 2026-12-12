import { load } from 'cheerio';
import { createHash } from 'node:crypto';
import { fetchHighlights } from './youtube.js';
import { fetchNationalHighlights } from './national-highlights.js';
import { verifyChampionsRecaps } from './sport5-recaps.js';
import { fetchClubChampionsHighlights } from './ucl-clubs.js';
import { blogLinks, parseBlog, blogFill } from './sport5-blog.js';
import { rememberAndRecall } from './seen-videos.js';
import { championsFixtures } from './ucl-fixtures.js';
import { israelAvailableVideos } from './national-youtube-api.js';
import { israeliTeams, gameOf, gameKey } from './israel-clubs.js';
import { UEFA_CUPS, cupTeams, cupRecaps } from './uefa-cups.js';
import { rememberFixtures } from './channel-matchday.js';

// Fixed discovery URLs only; no caller-supplied network targets.
const ENGLAND_SECTION='https://sport1.maariv.co.il/world-soccer/premier-league/';
const SPORT1_KEYS=['england','israel','europa-sport1','israel-europe-sport1'];
export const PAGE_SOURCES = {
 'uefa-national': {url:'https://www.uefa.com/uefanationsleague/',host:'www.uefa.com'},
 'uefa-qualifiers': {url:'https://www.uefa.com/european-qualifiers/',host:'www.uefa.com'},
 // UEFA's own pages need sign-in; Sport 5 holds the Israeli rights and posts open recaps.
 champions: {url:'https://www.sport5.co.il/liga.aspx?FolderID=397',host:'vod.sport5.co.il'},
 europa: {url:'https://www.sport5.co.il/liga.aspx?FolderID=400',host:'vod.sport5.co.il'},
 // Sport 1 holds this season's Europa and Conference League video rights; Sport 5's pages give the games.
 'europa-sport1': {url:'https://sport1.maariv.co.il/vod/world-soccer/europa-league/',host:'sport1.maariv.co.il'},
 // Israeli clubs' European games are filed under Ligat HaAl ("תקציר: בשיקטאש – הפועל באר שבע 1:2").
 'israel-europe-sport1': {url:'https://sport1.maariv.co.il/vod/israeli-soccer/ligat-haal/',host:'sport1.maariv.co.il'},
 'israel-national': {url:'https://www.sport5.co.il/liga.aspx?FolderId=80',host:'vod.sport5.co.il'},
 'israel-sport5': {url:'https://www.sport5.co.il/liga.aspx?FolderID=44',host:'vod.sport5.co.il'},
 // Sport 1's VOD pages list the whole round; its /video/ section pages only a few games.
 england: {url:'https://sport1.maariv.co.il/vod/world-soccer/premier-league/',host:'sport1.maariv.co.il'},
 israel: {url:'https://sport1.maariv.co.il/vod/israeli-soccer/ligat-haal/',host:'sport1.maariv.co.il'},
};
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
const hash=s=>createHash('sha256').update(s).digest('hex');
const RECAP_STOP=new Set(['צפו','בתקציר','מול','עם','על','את','של','אצל','הפועל','מכבי','בני','עירוני','ניצחה','הפסידה','נפרדו','סיימה','דרמטי','בדרך']);
// Sport 1 often posts one match twice under different headlines; same score
// plus two shared names (teams, scorers) means the same match.
function sameRecap(a,b){
 const score=t=>(t.match(/\d+\s*:\s*\d+/)||[''])[0].replace(/\s/g,'');
 const words=t=>new Set(t.replace(/[^\p{L}\s"']/gu,' ').split(/\s+/).filter(w=>w.length>=3&&!RECAP_STOP.has(w)));
 if(!score(a)||score(a)!==score(b))return false;
 const wb=words(b);return [...words(a)].filter(w=>wb.has(w)).length>=2;
}
export function directUrl(key,value) {
 const config=PAGE_SOURCES[key]; if(!config)return null;
 let u;try{u=new URL(value,config.url);}catch{return null;}
 if(u.protocol!=='https:'||u.hostname!==config.host||u.port||u.username||u.password)return null;
 u.hash='';
 if(['uefa-national','uefa-qualifiers'].includes(key)) {
  const section={'uefa-national':'uefanationsleague','uefa-qualifiers':'european-qualifiers'}[key];if(!u.pathname.startsWith('/'+section+'/'))return null;
  if(!/^\/(?:uefachampionsleague|uefanationsleague|european-qualifiers)\/video\/highlights\/[\w-]+\/$/.test(u.pathname)||/classic/i.test(u.pathname))return null;
  u.search='';
 }else if(['israel-national','israel-sport5','champions','europa'].includes(key)) {
  if(u.pathname!=='/' || !/^\d+$/.test(u.searchParams.get('Vi')||'') || !/^\d+$/.test(u.searchParams.get('Vc')||''))return null;
  u.search=`?Vc=${u.searchParams.get('Vc')}&Vi=${u.searchParams.get('Vi')}`;
 }else {
  if(!/^\/(?:world-soccer|israeli-soccer)\/[^/]+\/(?:article|video)\/\d+\/?$/.test(u.pathname))return null;
  if(key==='england'&&!u.pathname.startsWith('/world-soccer/premier-league/'))return null;
  if(key==='europa-sport1'&&!u.pathname.startsWith('/world-soccer/europa-league/'))return null;
  if(key==='israel-europe-sport1'&&!u.pathname.startsWith('/israeli-soccer/ligat-haal/'))return null;
  if(key==='israel'&&!u.pathname.startsWith('/israeli-soccer/ligat-haal/'))return null;
  u.search='';
 }
 return u.href;
}
export function parseMatchPage(key,html,limit=5) {
 const $=load(html);const found=new Map();
 $('a[href]').each((_i,el)=>{
  const a=$(el),url=directUrl(key,a.attr('href'));if(!url||found.has(url))return;
  const title=clean((UEFA_CLUB.has(key)?a.closest('.video-holder').find('.descHomepageLeftSide').text():'')||a.attr('aria-label')||a.attr('title')||a.find('h3.title-text,h2,h3').first().text()||a.text()||a.find('img').attr('alt'));
  if(UEFA_CLUB.has(key)&&/מסיבת עיתונאים|ראיון|לקראת המשחק/.test(title))return;
  if(title.length<8||/classic|compilation|all goals|best goals|archive|ארכיון/i.test(title))return;
  // Sport 1 sections also contain news: require explicit recap evidence.
  if(SPORT1_KEYS.includes(key)&&!/(תקציר|צפו.*\d\s*[:\-]\s*\d|\d\s*[:\-]\s*\d.*צפו)/.test(title))return;
  // Sport 5 league pages expose direct VOD entries; avoid menus and generic clips.
  if(['israel-national','israel-sport5'].includes(key)&&!/\d\s*[:\-]\s*\d|תקציר/.test(title))return;
  if(SPORT1_KEYS.includes(key)&&/במחצית|צפו בשער|כל שערי|תיקתקנו/.test(title))return;
  // Sport 1 sometimes files national-team clips under the Ligat HaAl section.
  if(key==='israel'&&/נבחרת|(?:^|[\s,:])ישראל\s+(?:סיימה|ניצחה|הפסידה|נכנעה|גברה|השוותה|הובסה)/.test(title))return;
  if(key==='israel'&&/באירופית|בליגה האירופית|בקונפרנס|בליגת האלופות|ליגת הכנס/.test(title))return;
  // A single goal ("X lifts Y to 1:0"), not the match recap.
  if(SPORT1_KEYS.includes(key)&&/\s(?:מעלה את|משווה ל|מקטין ל|מכפיל ל)/.test(title))return;
  if(SPORT1_KEYS.includes(key)&&[...found.values()].some(v=>sameRecap(v.title,title)))return;
  if([...found.values()].some(v=>v.title===title))return;
  const container=a.closest('article,li,[data-published],.js-video-item,.card');
  let targetDate;try{targetDate=JSON.parse(container.find('[data-plugin="timeago"]').first().attr('data-options')||'{}').targetDate;}catch{}
  const iso=container.find('time[datetime]').first().attr('datetime')||container.attr('data-published')||targetDate;
  const published=iso&&/^\d{4}-\d\d-\d\dT/.test(iso)&&Number.isFinite(Date.parse(iso))?new Date(iso).toISOString():null;
  found.set(url,{id:hash(url),title:title.slice(0,300),url,published});
 });
 return {total:found.size,highlights:[...found.values()].slice(0,limit)};
}
async function boundedText(res,max=2_000_000) {
 const reader=res.body.getReader();let size=0;const chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;
  if(size>max){await reader.cancel();throw Error('source_too_large');}chunks.push(Buffer.from(value));}
 return Buffer.concat(chunks).toString('utf8');
}
async function discoverLeagueHighlights(league,limit=5,fetchImpl=fetch,rounds,knownBlogs=[]) {
 if(league.key==='uefa-national')return fetchNationalHighlights(limit,fetchImpl,parseMatchPage,Date.now(),globalThis.Netlify?.env?.get('YOUTUBE_API_KEY')||process.env.YOUTUBE_API_KEY||'');
 if(league.key==='uefa-national-page')league={...league,key:'uefa-national'};
 if(league.channelId){
  const {roundPlaylist,playlistId,playlistOnly,exclude,include}=league;
  const apiKey=globalThis.Netlify?.env?.get('YOUTUBE_API_KEY')||process.env.YOUTUBE_API_KEY||'';
  const availableIds=league.checkRegion&&apiKey?async ids=>new Set((await israelAvailableVideos(ids,apiKey,fetchImpl)).map(v=>v.id)):undefined;
  const r=await fetchHighlights(league.channelId,limit,fetchImpl,{...(league.checkRegion?{checkRegion:league.checkRegion,availableIds}:{}),roundPlaylist,playlistId,playlistOnly,exclude,include,rounds});
  return {...r,highlights:r.highlights.filter(v=>/^[\w-]{1,64}$/.test(v.videoId)).map(v=>({...v,id:v.videoId,url:`https://youtu.be/${v.videoId}`}))};
 }
 const config=PAGE_SOURCES[league.key];if(!config)throw Error('source_not_configured');
 const res=await fetchImpl(config.url,{signal:AbortSignal.timeout(5000),redirect:'manual',headers:{accept:'text/html'}});
 // Refuse redirects instead of following arbitrary targets or login/challenge pages.
 if(!res.ok || res.status>=300)throw Error(`source_http_${res.status}`);
 if(!(res.headers.get('content-type')||'').includes('text/html'))throw Error('source_not_html');
 const html=await boundedText(res),parsed=parseMatchPage(league.key,html,limit);
 // Sport 1 posts some Premier League recaps only as articles in its section
 // ("צפו בתקציר" tag: "מנצ'סטר יונייטד הובסה בבית 4:0 ע"י ברנטפורד | צפו").
 if(league.key==='england')try{
  const r=await fetchImpl(ENGLAND_SECTION,{signal:AbortSignal.timeout(5000),redirect:'manual',headers:{accept:'text/html'}});
  if(r.ok&&(r.headers.get('content-type')||'').includes('text/html')){
   const id=v=>Number(v.url.match(/\/(\d+)\/$/)?.[1])||0;
   const extra=parseMatchPage('england',await boundedText(r),limit).highlights.filter(v=>!parsed.highlights.some(p=>p.url===v.url||sameRecap(p.title,v.title)));
   parsed.highlights=[...parsed.highlights,...extra].sort((a,b)=>id(b)-id(a)).slice(0,limit);
  }
 }catch{}
 if(!UEFA_CLUB.has(league.key))return parsed;
 // Sport 1 files Conference League recaps in the same section ("תקציר קונפרנס ליג: ...").
 if(UEFA_CUPS.has(league.key))await Promise.allSettled(['europa-sport1','israel-europe-sport1'].map(async key=>{
  const r=await fetchImpl(PAGE_SOURCES[key].url,{signal:AbortSignal.timeout(5000),redirect:'manual',headers:{accept:'text/html'}});
  if(r.ok&&(r.headers.get('content-type')||'').includes('text/html'))parsed.highlights.push(...parseMatchPage(key,await boundedText(r),limit).highlights.map(v=>({...v,source:'Sport 1'})));
 }));
 const fixtures=championsFixtures(html),teamsOf=league.key==='champions'?undefined:cupTeams(fixtures);
 // Newest blogs first (higher docID); each is a few MB to read, so only four.
 const doc=u=>Number(new URL(u).searchParams.get('docID'))||0;
 const links=[...new Set([...blogLinks(html),...knownBlogs])].sort((a,b)=>doc(b)-doc(a)).slice(0,4);
 const blogs=await Promise.allSettled(links.map(async url=>{
  const r=await fetchImpl(url,{signal:AbortSignal.timeout(5000),redirect:'manual',headers:{accept:'text/html'}});
  if(!r.ok||!(r.headers.get('content-type')||'').includes('text/html'))return [];
  return parseBlog(await boundedText(r,3_000_000),teamsOf);
 }));
 return {...parsed,teams:championsTeams(html),fixtures,blogLinks:links,blog:blogs.flatMap(b=>b.status==='fulfilled'?b.value:[])};
}
// Sport 5's Champions League page carries the matchday's fixtures; every
// league-phase club plays each matchday, so this is the full list of clubs.
export function championsTeams(html){
 const $=load(html);
 return [...new Set($('[data-ajax-id^="cycle-games-"] a[id*="ancHostTeam"],[data-ajax-id^="cycle-games-"] a[id*="ancGuestTeam"]').map((_i,e)=>clean($(e).text())).get().filter(Boolean))];
}

// Registration-gated UEFA pages are never offered as a fallback to viewers.
const MEMORY_LEAGUES=new Set(['champions','europa','nba']);
export const UEFA_CLUB=new Set(['champions','europa']);
// The IPFL posts a round's recaps on YouTube a day or more after the games;
// Sport 5 and Sport 1 have them that night. Their recaps of the current
// round (both clubs of a game in Sport 5's table) join the IPFL's, one per
// game, and the IPFL's recap of the same game shares its channel key.
const ISRAELI_PAGES={israel:{table:'israel-sport5',pages:['israel-sport5','israel']},'israel-national':{table:'israel-national',pages:['israel-national']}};
async function sourcePage(key,fetchImpl){
 const r=await fetchImpl(PAGE_SOURCES[key].url,{signal:AbortSignal.timeout(5000),redirect:'manual',headers:{accept:'text/html'}});
 if(!r.ok||!(r.headers.get('content-type')||'').includes('text/html'))throw Error(`source_http_${r.status}`);
 return boundedText(r);
}
async function withIsraeliPages(league,result,fetchImpl,now){
 const config=ISRAELI_PAGES[league.key];
 const pages=await Promise.allSettled(config.pages.map(async key=>({key,html:await sourcePage(key,fetchImpl)})));
 const html=Object.fromEntries(pages.filter(p=>p.status==='fulfilled').map(p=>[p.value.key,p.value.html]));
 const fixtures=html[config.table]?championsFixtures(html[config.table]):[];
 if(!fixtures.length)return result;
 const teamsOf=israeliTeams(fixtures.flatMap(f=>[f.home,f.away]));
 const covered=new Set();
 const official=result.highlights.map(v=>{const g=gameOf(v.title,fixtures,teamsOf,now);if(!g)return v;covered.add(gameKey(league.key,g));return {...v,publicationKey:gameKey(league.key,g)};});
 const extra=[];
 for(const key of config.pages){
  if(!html[key])continue;
  for(const v of parseMatchPage(key,html[key],20).highlights){
   const g=gameOf(v.title,fixtures,teamsOf,now),k=g&&gameKey(league.key,g);
   if(!g||covered.has(k))continue;
   covered.add(k);
   extra.push({...v,source:new URL(v.url).hostname==='sport1.maariv.co.il'?'Sport 1':'Sport 5',publicationKey:k});
  }
 }
 return {...result,total:result.highlights.length+extra.length,highlights:[...extra,...official]};
}
async function recallBlogs(db,key){
 const channel=key==='champions'?'sport5-blog':'sport5-blog:'+key;
 await db.query("DELETE FROM football_channel_events WHERE channel=$1 AND created_at < now() - interval '7 days'",[channel]);
 const {rows}=await db.query("SELECT key FROM football_channel_events WHERE channel=$1 AND created_at > now() - interval '48 hours' ORDER BY created_at DESC LIMIT 8",[channel]);
 return rows.map(r=>r.key);
}
const rememberBlogs=(db,key,links)=>db.query("INSERT INTO football_channel_events (channel,key) SELECT $2, unnest($1::text[]) ON CONFLICT DO NOTHING",[links,key==='champions'?'sport5-blog':'sport5-blog:'+key]);
const ROUND_WINDOW=3*24*60*60*1000;
async function defaultPool(){
 if(!globalThis.Netlify)return null;
 const {getPool}=await import('./database.js');return getPool();
}
export async function fetchLeagueHighlights(league,limit=5,fetchImpl=fetch,{pool,now=Date.now(),rounds}={}) {
 // Blog links seen in the last two days are read again after Sport 5's page moves on.
 let blogDb=null,knownBlogs=[];
 if(UEFA_CLUB.has(league.key))try{blogDb=pool||await defaultPool();if(blogDb)knownBlogs=await recallBlogs(blogDb,league.key);}catch{}
 let result=await discoverLeagueHighlights(league,limit,fetchImpl,rounds,knownBlogs);
 if(blogDb&&result.blogLinks?.length)await rememberBlogs(blogDb,league.key,result.blogLinks).catch(()=>{});
 if(ISRAELI_PAGES[league.key])result=await withIsraeliPages(league,result,fetchImpl,now);
 if(MEMORY_LEAGUES.has(league.key))try{
  const db=pool||await defaultPool();
  if(db){const recalled=await rememberAndRecall(db,league.key,result.highlights,now);result={...result,total:recalled.length,highlights:UEFA_CLUB.has(league.key)?recalled:recalled.slice(0,limit)};}
 }catch{}
 if(UEFA_CUPS.has(league.key)){
  // The cups' VOD lists mix competitions: keep what names one of this cup's
  // clubs within 30 hours of that club's game. Games are stored, so this still
  // holds after the page moves to the next matchday.
  let fixtures=(result.fixtures||[]).filter(f=>f.kickoff);
  try{const db=pool||await defaultPool();if(db)fixtures=await rememberFixtures(db,league.key,result.fixtures||[],now,16);}catch{}
  const teamsOf=cupTeams(fixtures);
  const fromBlog=blogFill(result.highlights,result.blog||[],teamsOf);
  const when=v=>Date.parse(v.published)||Date.parse(v.firstSeen)||0;
  // Memory keeps no source, so name the publisher from the link.
  const publisher=v=>v.source||({'sport1.maariv.co.il':'Sport 1','vod.sport5.co.il':'Sport 5','watch.sport5.co.il':'Sport 5'}[new URL(v.url).hostname]);
  const all=cupRecaps([...result.highlights,...fromBlog],fixtures,now).map(v=>({...v,source:publisher(v)})).sort((a,b)=>when(b)-when(a));
  result={...result,total:all.length,highlights:all.slice(0,limit),matchday:all,sourceHealth:[{source:'sport5-cup',fixtures:fixtures.length,listed:result.highlights.length,blog:(result.blog||[]).length,kept:all.length}]};
 }
 if(league.key==='champions'){
  const checked=await verifyChampionsRecaps(result.highlights,fetchImpl,now,result.teams||[]);
  const fromBlog=blogFill(checked,result.blog||[]);
  let clubs=[];
  const clubHealth={source:'club-youtube'};
  try{clubs=await fetchClubChampionsHighlights([...checked,...fromBlog],globalThis.Netlify?.env?.get('YOUTUBE_API_KEY')||process.env.YOUTUBE_API_KEY||'',fetchImpl,now,clubHealth);}catch(e){clubHealth.error=e.message;}
  const when=v=>Date.parse(v.published)||Date.parse(v.firstSeen)||0;
  const sorted=[...checked,...fromBlog,...clubs].sort((a,b)=>when(b)-when(a));
  // Only the latest matchday (Tuesday and Wednesday) is shown. Recaps from
  // earlier rounds stay in memory but no longer trail under the new ones.
  // An entry with no date at all (memory unavailable) is kept.
  const newest=sorted.length?when(sorted[0]):0;
  const all=sorted.filter(v=>!when(v)||when(v)>=newest-ROUND_WINDOW);
  result={...result,total:all.length,highlights:all.slice(0,limit),matchday:all,sourceHealth:[checked.sourceHealth,{source:'sport5-blog',posts:(result.blog||[]).length,added:fromBlog.length},{...clubHealth,verified:clubs.length}]};
 }
 const highlights=result.highlights.filter(video=>!video.requiresRegistration && new URL(video.url).hostname!=='www.uefa.com');
 return highlights.length===result.highlights.length?result:{...result,total:highlights.length,highlights};
}

// The Israeli league body titles every recap "מחזור 10 | תקציר: הפועל ב"ש - הפועל ת"א 1-0",
// so the two clubs can be read straight from the title.
export function recapTeams(title) {
 const m=/תקציר:\s*(.+?)\s+-\s+(.+?)\s+\d+\s*-\s*\d+\s*$/.exec(String(title||''));
 return m?[m[1].trim(),m[2].trim()]:[];
}

