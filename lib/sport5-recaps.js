import { REVIEWED } from './sport5-reviewed.js';
import { teamsIn } from './ucl-clubs.js';
import {load} from 'cheerio';
export function recapHeadline(value){
 const title=String(value||'');
 const win=/^(\d+):(\d+)\s+ל(.+?)\s+על\s+(.+)$/.exec(title.trim());
 if(win&&Number(win[2])>Number(win[1]))return win[3]+' ניצחה את '+win[4]+' \u2066'+win[2]+'–'+win[1]+'\u2069';
 return title;
}
const AGE=48*60*60*1000;
export function parseChampionsRecap(html,video,now=Date.now()){
 const $=load(html);
 const keywords=$('meta[name="keywords"]').map((_i,e)=>$(e).attr('content')).get().join(',');
 if(!keywords.split(',').map(v=>v.trim()).includes('ליגת האלופות')||!keywords.includes('כדורגל'))return null;
 let found=null;
 function visit(v){
  if(!v||typeof v!=='object')return;
  if(v['@type']==='VideoObject'&&/^תקציר\s*:/u.test(v.description||'')){
   const published=Date.parse(String(v.uploadDate||'').replace(/^(\d{4}-\d\d-\d\d) /,'$1T').replace(/ ([+-]\d\d:\d\d)$/,'$1'));
   let player;try{player=new URL(v.contentUrl);}catch{return;}
   if(player.protocol!=='https:'||!['playern.sport5.co.il','player.sport5.co.il'].includes(player.hostname)||player.username||player.password||player.port)return;
   if(Number.isFinite(published)&&published<=now&&published>=now-AGE)found={...video,title:recapHeadline(v.name||v.description).slice(0,300),published:new Date(published).toISOString()};
  }
  for(const child of Object.values(v))if(child&&typeof child==='object')visit(child);
 }
 $('script[type="application/ld+json"]').each((_i,e)=>{try{visit(JSON.parse($(e).text()));}catch{}});
 return found;
}
export function reviewedChampionsRecap(video,now=Date.now()){
 const saved=REVIEWED.find(v=>v.url===video.url);
 if(!saved)return null;
 const age=now-Date.parse(saved.verifiedAt),published=Date.parse(saved.published);
 return age>=0&&age<=24*60*60*1000&&published<=now&&published>=now-AGE?{...video,...saved}:null;
}
// Hebrew attaches one-letter prefixes ("לנאפולי"); a name word shared by two
// clubs ("מדריד") identifies neither.
const quotes=s=>String(s||'').replace(/[’‘`׳]/g,"'");
export function championsClubsNamed(title,teams){return clubIndexesNamed(title,teams).size;}
// Which of `teams` the title names (indexes).
export function clubIndexesNamed(title,teams){
 title=quotes(title);
 const owners=new Map();
 teams.forEach((team,i)=>{for(const word of quotes(team).split(/[\s/]+/).filter(w=>w.length>=3)){if(!owners.has(word))owners.set(word,new Set());owners.get(word).add(i);}});
 const found=new Set();
 for(const [word,clubs] of owners){
  if(clubs.size!==1)continue;
  const esc=word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  if(new RegExp(`(^|[^\\p{L}])[והבלמשכ]?${esc}(?=$|[^\\p{L}])`,'u').test(title))found.add([...clubs][0]);
 }
 return found;
}
export async function verifyChampionsRecaps(videos,fetchImpl=fetch,now=Date.now(),teams=[]){
 const checked=[];const health={source:"sport5-recaps",candidates:0,verified:0,failed:0,rejected:0,cached:0,errors:{}};
 const candidates=[...new Map(videos.map(v=>[v.url,v])).values()].slice(0,18);health.candidates=candidates.length;
 for(let i=0;i<candidates.length;i+=6)await Promise.all(candidates.slice(i,i+6).map(async v=>{
  try{
   const u=new URL(v.url);
   if(u.protocol!=='https:'||u.hostname!=='vod.sport5.co.il'||u.username||u.password||u.port||u.pathname!=='/'||!/^\d+$/.test(u.searchParams.get('Vi')||'')||!/^\d+$/.test(u.searchParams.get('Vc')||''))return;
   const r=await fetchImpl(u.href,{signal:AbortSignal.timeout(8000),redirect:'error',headers:{accept:'text/html'}});
   if(!r.ok||!(r.headers.get('content-type')||'').includes('text/html')){health.failed++;
    // Sport 5's VOD site refuses servers outside Israel on every request, not
    // just now and then. A 403 means "couldn't look", not "not a recap".
    // Sport 5's VOD widget sometimes shows other football too, so an unchecked
    // entry must name two of this season's Champions League clubs.
    if(r.status===403){const saved=reviewedChampionsRecap(v,now);
     if(saved){health.cached++;checked.push(saved);}
     // Either the fixture table's spelling or a known nickname ("בארסה") counts.
     else if(Math.max(championsClubsNamed(v.title,teams),teamsIn(v.title,true).length)>=2){health.blocked=(health.blocked||0)+1;checked.push(v);}
     else health.rejected++;}
    health.errors["http_"+r.status]=(health.errors["http_"+r.status]||0)+1;return;}
   const reader=r.body.getReader();let size=0;const chunks=[];
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2000000){await reader.cancel();return;}chunks.push(Buffer.from(value));}
   const result=parseChampionsRecap(Buffer.concat(chunks).toString('utf8'),v,now);
   if(result)checked.push(result);else health.rejected++;
  }catch(e){health.failed++;const reason=e.name||"fetch_error";health.errors[reason]=(health.errors[reason]||0)+1;}
 }));
 health.verified=checked.length;Object.defineProperty(checked,"sourceHealth",{value:health});
 const time=v=>Date.parse(v.published)||0;
 return checked.sort((a,b)=>time(b)-time(a));
}

