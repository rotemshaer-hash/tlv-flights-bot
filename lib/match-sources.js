import { load } from 'cheerio';
import { createHash } from 'node:crypto';
import { fetchHighlights } from './youtube.js';

// Fixed discovery URLs only; no caller-supplied network targets.
export const PAGE_SOURCES = {
 'uefa-national': {url:'https://www.uefa.com/uefanationsleague/',host:'www.uefa.com'},
 'uefa-qualifiers': {url:'https://www.uefa.com/european-qualifiers/',host:'www.uefa.com'},
 champions: {url:'https://www.uefa.com/uefachampionsleague/',host:'www.uefa.com'},
 'israel-national': {url:'https://www.sport5.co.il/liga.aspx?FolderId=80',host:'vod.sport5.co.il'},
 england: {url:'https://sport1.maariv.co.il/world-soccer/premier-league/video/',host:'sport1.maariv.co.il'},
 israel: {url:'https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/',host:'sport1.maariv.co.il'},
};
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
const hash=s=>createHash('sha256').update(s).digest('hex');
export function directUrl(key,value) {
 const config=PAGE_SOURCES[key]; if(!config)return null;
 let u;try{u=new URL(value,config.url);}catch{return null;}
 if(u.protocol!=='https:'||u.hostname!==config.host||u.port||u.username||u.password)return null;
 u.hash='';
 if(['champions','uefa-national','uefa-qualifiers'].includes(key)) {
  const section={champions:'uefachampionsleague','uefa-national':'uefanationsleague','uefa-qualifiers':'european-qualifiers'}[key];if(!u.pathname.startsWith('/'+section+'/'))return null;
  if(!/^\/(?:uefachampionsleague|uefanationsleague|european-qualifiers)\/video\/highlights\/[\w-]+\/$/.test(u.pathname)||/classic/i.test(u.pathname))return null;
  u.search='';
 }else if(key==='israel-national') {
  if(u.pathname!=='/' || !/^\d+$/.test(u.searchParams.get('Vi')||'') || !/^\d+$/.test(u.searchParams.get('Vc')||''))return null;
  u.search=`?Vc=${u.searchParams.get('Vc')}&Vi=${u.searchParams.get('Vi')}`;
 }else {
  if(!/^\/(?:world-soccer|israeli-soccer)\/[^/]+\/(?:article|video)\/\d+\/?$/.test(u.pathname))return null;
  if(key==='england'&&!u.pathname.startsWith('/world-soccer/premier-league/'))return null;
  if(key==='israel'&&!u.pathname.startsWith('/israeli-soccer/ligat-haal/'))return null;
  u.search='';
 }
 return u.href;
}
export function parseMatchPage(key,html,limit=5) {
 const $=load(html);const found=new Map();
 $('a[href]').each((_i,el)=>{
  const a=$(el),url=directUrl(key,a.attr('href'));if(!url||found.has(url))return;
  const title=clean(a.attr('aria-label')||a.attr('title')||a.find('h3.title-text,h2,h3').first().text()||a.text()||a.find('img').attr('alt'));
  if(title.length<8||/classic|compilation|all goals|best goals|archive|ארכיון/i.test(title))return;
  // Sport 1 sections also contain news: require explicit recap evidence.
  if(['england','israel'].includes(key)&&!/(תקציר|צפו.*\d\s*[:\-]\s*\d|\d\s*[:\-]\s*\d.*צפו)/.test(title))return;
  // Sport 5 league pages expose direct VOD entries; avoid menus and generic clips.
  if(key==='israel-national'&&!/\d\s*[:\-]\s*\d|תקציר/.test(title))return;
  if(['england','israel'].includes(key)&&/במחצית|צפו בשער|כל שערי|תיקתקנו/.test(title))return;
  if([...found.values()].some(v=>v.title===title))return;
  const container=a.closest('article,li,[data-published]');
  const iso=container.find('time[datetime]').first().attr('datetime')||container.attr('data-published');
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
export async function fetchLeagueHighlights(league,limit=5,fetchImpl=fetch) {
 if(league.key==='uefa-national'){
  const results=await Promise.allSettled(['uefa-national','uefa-qualifiers'].map(key=>fetchLeagueHighlights({...league,key:key==='uefa-national'?'uefa-national-page':key},limit,fetchImpl)));
  const ok=results.filter(r=>r.status==='fulfilled').map(r=>r.value);if(!ok.length)throw Error('source_unavailable');
  const unique=[...new Map(ok.flatMap(r=>r.highlights).map(v=>[v.url,v])).values()];return {total:unique.length,highlights:unique.slice(0,limit)};
 }
 if(league.key==='uefa-national-page')league={...league,key:'uefa-national'};
 if(league.channelId){const r=await fetchHighlights(league.channelId,limit,fetchImpl,league.key==='italy'?{checkRegion:'IL'}:{});return {...r,highlights:r.highlights.filter(v=>league.key!=='fifa-national'||(/world cup|qualifier|nations|international|asean/i.test(v.title)&&!/club|futsal|beach|efootball|esports/i.test(v.title))).filter(v=>/^[\w-]{1,64}$/.test(v.videoId)).map(v=>({...v,id:v.videoId,url:`https://youtu.be/${v.videoId}`}))};}
 const config=PAGE_SOURCES[league.key];if(!config)throw Error('source_not_configured');
 const res=await fetchImpl(config.url,{signal:AbortSignal.timeout(5000),redirect:'manual',headers:{accept:'text/html'}});
 // Refuse redirects instead of following arbitrary targets or login/challenge pages.
 if(!res.ok || res.status>=300)throw Error(`source_http_${res.status}`);
 if(!(res.headers.get('content-type')||'').includes('text/html'))throw Error('source_not_html');
 return parseMatchPage(league.key,await boundedText(res),limit);
}
