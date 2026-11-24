import { load } from 'cheerio';
import { createHash } from 'node:crypto';
import { isHighlight } from './youtube.js';
import { parseAvailability } from './video-availability.js';
import { fetchNationalYoutubeApi } from './national-youtube-api.js';

const AGE = 48 * 60 * 60 * 1000;
const SPORT1 = 'https://sport1.maariv.co.il/world-soccer/nations-league/video/';
// Publisher pages and their public HLS were fetched successfully on 13 Nov.
// Preserve this short-lived discovery if a publisher temporarily blocks server
// requests. The original pages, never raw media or copies, remain the targets.
const REVIEWED_OPEN = [
  {title:'England 2-1 Croatia | Highlights',url:SPORT1+'1996227/',published:'2026-11-12T22:09:33Z',source:'Sport 1'},
  {title:'Czechia 0-2 Spain | Highlights',url:SPORT1+'1996245/',published:'2026-11-12T22:34:16Z',source:'Sport 1'},
  {title:'Italy 3-1 France | Highlights',url:'https://sports.walla.co.il/item/3875841',published:'2026-11-12T20:40:00Z',source:'Sport 1 · Walla'},
].map(v=>({...v,id:createHash('sha256').update(v.url).digest('hex'),matchDate:'2026-11-12',requiresRegistration:false}));
const COUNTRIES = [
  ['England','Anglia','אנגליה','Inghilterra','Angleterre','Inglaterra','Engeland'],['Croatia','Horvátország','קרואטיה','Croazia','Croatie','Croacia','Hrvatska','Kroatien','Kroatië','Chorvatsko'],['Italy','Olaszország','איטליה','Italia','Italie','Italien','Italië'],['France','Franciaország','צרפת','Francia','Frankreich','Frankrijk'],
  ['Czechia','צ׳כיה',"צ'כיה",'Czech Republic','Česko','Češka','Tsjechië','Tschechien'],['Spain','Spanyolország','ספרד','España','Espagne','Spagna','Spanien','Spanje'],['Belgium','בלגיה','Belçika','Belgique','Bélgica','Belgio','België','Belgien'],['Türkiye','Törökország','טורקיה','Turkiye','Turkey'],
  ['Armenia','Örményország','ארמניה','Հայաստան','Armēnija','Armenija','Армения'],['Cyprus','קפריסין','Կիպրոս','Kıbrıs','Κύπρος'],
  ['Montenegro','מונטנגרו','Monetengro','Melnkalne','Melnkalni','Црна Гора','Черногория','Μαυροβούνιο'],['Latvia','לטביה','Latvija','Latviju','Letonija','Латвия','Լատվիա'],
  ['Albania','אלבניה','Shqipëri','Shqipëria','Shqiperi','Албания','Албанія'],['Finland','Finnország','פינלנד','Finlandë','Finlandës','Suomi','Finlande'],
  ['San Marino','סן מרינו','Сан-Марино'],['Belarus','בלארוס','Беларусь','Беларуси','Belarusia'],
  ['Germany','Németország','גרמניה','Deutschland','Duitsland','Allemagne','Germania'],['Greece','יוון','Ελλάδα','Griechenland','Griekenland'],['Netherlands','Hollandia','הולנד','Nederland','Niederlande','Pays-Bas','Olanda'],['Serbia','סרביה','Srbija','Србија','Serbien','Servië','Σερβία'],
  ['Scotland','סקוטלנד','Schottland','Écosse','Schotland','Skottland'],['North Macedonia','צפון מקדוניה','Severna Makedonija','Nordmazedonien','Северна Македонија','Noord-Macedonië'],['Switzerland','Svájc','שוויץ','שווייץ','Švica','Schweiz','Suisse','Svizzera'],['Slovenia','Szlovénia','סלובניה','Slovenija','Slowenien','Slovénie'],
  ['Slovakia','Szlovákia','סלובקיה','Slovensko','Slowakei','Словакия','Словаччина'],['Faroe Islands','איי פארו','Faerské ostrovy','Insulele Feroe','Фарерские острова','Фарер аралдары'],['Moldova','מולדובה','Молдова'],['Kazakhstan','Kazahsztán','קזחסטן','Қазақстан','Казахстан','Kazachstan'],
  ['Bulgaria','בולגריה','България','Bulgaaria'],['Iceland','איסלנד','Ísland','Island'],['Luxembourg','לוקסמבורג','Lëtzebuerg','Luxemburg','Lúxemborg'],['Estonia','אסטוניה','Eesti'],
  ['Andorra','אנדורה'],['Gibraltar','גיברלטר','Ġibiltà'],['Liechtenstein','ליכטנשטיין','Lichtenšteinas'],['Azerbaijan',"אזרבייג'ן"],
  ['Israel','ישראל'],['Kosovo','קוסובו'],
  ['Austria','Ausztria','אוסטריה','Österreich'],['Bosnia and Herzegovina','Bosznia-Hercegovina','בוסניה והרצגובינה','בוסניה','Bosna i Hercegovina'],
  ['Denmark','דנמרק','Danmark','Dänemark','Dinamarca'],['Georgia','גאורגיה','גיאורגיה'],['Hungary','הונגריה','Magyarország'],
  ['Lithuania','ליטא','Lietuva'],['Malta','מלטה','Μάλτα'],['Northern Ireland','Észak-Írország','צפון אירלנד','Nordirland','Noord-Ierland'],
  ['Norway','Norvégia','נורבגיה','נורווגיה','Norge','Norwegen','Noruega'],['Poland','Lengyelország','פולין','Polska'],['Portugal','Portugália','פורטוגל'],
  ['Republic of Ireland','Írország','רפובליקת אירלנד','אירלנד','Ireland','Irland','Ierland'],['Romania','România','Románia','רומניה','Rumunia'],
  ['Sweden','Svédország','שבדיה','שוודיה','Sverige','Schweden','Szwecja'],['Ukraine','Ukrajna','אוקראינה','Україна','Ukraina'],['Wales','וויילס','ויילס','Cymru','País de Gales'],
];
function teams(title){
  const matches=[];
  for(const aliases of COUNTRIES)for(const name of aliases){
    const pattern=new RegExp('(?<![\\p{L}])'+name+'(?![\\p{L}])','giu');
    for(const match of String(title||'').matchAll(pattern))matches.push({aliases,start:match.index,end:match.index+match[0].length});
  }
  // Ireland inside Northern Ireland must not invent a third team.
  const longest=matches.filter(a=>!matches.some(b=>b.start<=a.start&&b.end>=a.end&&(b.start<a.start||b.end>a.end)));
  return [...new Set(longest.map(m=>m.aliases))];
}
export function fixtureKey(video){const pair=teams(video.title);return pair.length===2?pair.map(v=>v[0]).sort().join('|'):video.url;}
// Federation-owned channels. Never discover arbitrary uploaders from search.
export const NATIONAL_CHANNELS = [
  {id:'UCwEejTLJklgxrlWce44tL9w',name:'Hungarian Football Federation',evidence:'https://www.mlsz.hu/',requireTeams:true},
  {id:'UCdzz38PI9PKi2JVOPoij0AA',name:'Austrian Football Association',evidence:'https://www.rtr.at/migration/veranstalter/4935e4e85376441599fd489b73e13fc5',requireTeams:true},
  {id:'UCNT2e7Og56vm5_V-yJWvglA',name:'England'},
  {id:'UCUnVodBnteAdGONNcUpS_kw',name:'FIGC Azzurri e Azzurre'},
  {id:'UCeJlXGyEl7kBgQJKADAHM3A',name:'Fédération Française de Football'},
  {id:'UCJ2F8qpzHRk3RdJZ4YXLbxQ',name:'Selección Española de Fútbol'},
  {id:'UCVoNfzLtczc_TV8-xKjcmKg',name:'Türkiye Futbol Federasyonu',requireTeams:true},
  {id:'UCtY08I_ERIXE_3mCImIGh8Q',name:'Football Federation of Armenia',requireTeams:true},
  {id:'UCz1_E8ElZ6Y79ZuZ5cl2JNA',name:'Latvian Football Federation',requireTeams:true},
  {id:'UCzZTOa7CVWGYjUh1G4if2AQ',name:'Belarus Football Federation',requireTeams:true},
  {id:'UCftIBC9eGA55-o0f6tOVLpQ',name:'Albanian Football Association',requireTeams:true},
  {id:'UC_YKtN0JTzgjjt7XfOcXUng',name:'Football Association of Finland',requireTeams:true},
  {id:'UCyrd7fOgTNUHTq9n7qWkUcA',name:'Kazakhstan Football Federation',requireTeams:true},
  {id:'UCVh6jm3bUs7R9qxZp--PqXg',name:'Football Association of Moldova',requireTeams:true},
  {id:'UCsaS5aZjlJPJCzNwjEc3waw',name:'Scotland National Team'},
  {id:'UCDSlSv56fTTet6CJvwKFCPg',name:'Football Association of Slovenia'},
  {"id": "UCfMo0xj-sbdzHuzxvKdu1hw", "name": "DFB", "evidence": "https://www.dfb.de/impressum", "requireTeams": true},
  {"id": "UCpnmJcBhJqKIHFkKvgdkdMQ", "name": "OnsOranje", "evidence": "https://www.onsoranje.nl/node/78015", "requireTeams": true},
  {"id": "UCQMc_xMoCdug9JggI8hYa5Q", "name": "Swiss Football Association", "evidence": "https://www.youtube.com/@sfvasf/about", "requireTeams": true},
  {"id": "UCVLu65vhESK74_u-6SAXqxg", "name": "Football Association of Ireland", "evidence": "https://www.youtube.com/@FAITV/about", "requireTeams": true},
  {"id": "UCJvmOfsUHyKa6K7xNR8KjjA", "name": "Swedish Football Association", "evidence": "https://www.youtube.com/@svenskfotboll/about", "requireTeams": true},
  {"id": "UCY5VnOF7zVCP09PKYCqXXuQ", "name": "Football Association of Wales", "evidence": "https://faw.cymru/", "requireTeams": true},
  {"id": "UC7ClCWq8jqGOtDUWQyPZidg", "name": "Slovak Football Association", "evidence": "https://www.youtube.com/@SFZofficial/about", "requireTeams": true},
  {"id": "UCsqWbe1Tp3ZkobTmcKqZmjg", "name": "Croatian Football Federation", "evidence": "https://www.youtube.com/channel/UCsqWbe1Tp3ZkobTmcKqZmjg", "requireTeams": true},
  {"id": "UC2PsLB2Uva-vviwxqQtWHRw", "name": "Czech Football National Team", "evidence": "https://www.youtube.com/@ceskarepre/about", "requireTeams": true},
  {"id": "UCFlGSuyqfui9DwttuET8MzQ", "name": "Polish Football Association", "evidence": "https://www.pzpn.pl/federacja/aktualnosci/2020-05-25/pzpn-z-oficjalnym-kontem-na-platformie-tiktok", "requireTeams": true},
  {"id": "UCsIoK3XP-cVcpoCC_SdjZdg", "name": "Portuguese Football Federation", "evidence": "https://www.youtube.com/@FPF.Oficial/about", "requireTeams": true},
  {"id": "UCcz1Tizq8IFdEguy3smvnhA", "name": "Polish Football Association TV", "evidence": "https://www.youtube.com/@LaczynaspikaTV/about", "requireTeams": true},
  {"id": "UCdQhkwKtR4mFnFQILvYz-Rg", "name": "Danish Football Association", "evidence": "https://www.dbu.dk/", "requireTeams": true},
  {"id": "UCZ3J8SnyqSxY18Km50D3r0Q", "name": "Norwegian National Football Team", "evidence": "https://linktr.ee/Fotballandslaget", "requireTeams": true},
  {"id": "UCsBN-un5sC_r-su567bPv6g", "name": "Lithuanian Football Federation", "evidence": "https://www.lff.lt/", "requireTeams": true},
  {"id": "UC4gvUo8JWCDIUZPL4f7Go9w", "name": "Football Association of Iceland", "evidence": "https://www.ksi.is/", "requireTeams": true},
  {"id": "UC-WcLKibqKABNMgvkbSMEkg", "name": "Gibraltar Football Association", "evidence": "https://www.gibraltarfa.com/", "requireTeams": true},
  {"id": "UCkHTEcxO8F7NIvPWlx5XYQA", "name": "Malta Football Association", "evidence": "https://www.youtube.com/@MFAVids", "requireTeams": true},
  {"id": "UC1Y2wf1sefOhOqUEGiesujQ", "name": "Hellenic Football Federation", "evidence": "https://www.youtube.com/@EthnikiOmada", "requireTeams": true},
  {"id": "UCzjt-8vCJ8llHBcU6hGnk-Q", "name": "Estonian Football Association", "evidence": "https://www.youtube.com/channel/UCzjt-8vCJ8llHBcU6hGnk-Q", "requireTeams": true},
  {"id": "UCZewQrQZcpeShcjY70jBlDw", "name": "Irish FA", "evidence": "https://www.irishfa.com/", "requireTeams": true},
  {"id": "UC2lzyKjfyh3FN_f_iYmXlCA", "name": "Ukrainian Association of Football", "evidence": "https://www.uaf.ua/", "requireTeams": true},
  {"id": "UCMFquwSP3FdDEL2hMN4o_9A", "name": "GFF", "evidence": "https://www.gff.ge/", "requireTeams": true},
  {"id": "UCZNXXPxDaNbc1mzr7g_nBSg", "name": "Fudbalski savez Srbije", "evidence": "https://www.fss.rs/", "requireTeams": true},
  {"id": "UCixnk3S2e_g1w1V1eOCa6YA", "name": "NFS BiH Official", "evidence": "https://www.nfsbih.ba/", "requireTeams": true},
  {"id": "UCJOCjW2W2PaGOu11jQADPDw", "name": "FLF", "evidence": "https://www.flf.lu/", "requireTeams": true},
  {"id": "UCaU4ez-Q5S-A4KV79Cpb36Q", "name": "LFVChannel", "evidence": "https://www.lfv.li/", "requireTeams": true},
  {"id": "UCp9pwO69gUHWs_y8WB_xMdQ", "name": "FFM Macedonia", "evidence": "https://www.ffm.mk/", "requireTeams": true},
  {"id": "UCthNI7cE3k5nTodcga2yBZg", "name": "FRF TV", "evidence": "https://www.frf.ro/", "requireTeams": true},
];
// A reviewed discovery is only a candidate: the player, owning channel, exact
// publication date and Israel availability must still pass on every request.
const REVIEWED_CANDIDATES = [
  {channelId:'UCVoNfzLtczc_TV8-xKjcmKg',videoId:'x-L0LGxbMIo',title:'Türkiye 1-2 Belgium | Highlights',matchDate:'2026-11-12',published:'2026-11-12T20:00:03Z',verifiedAt:'2026-11-14T18:18:00Z'},
  {channelId:'UCOE2dUAZYQM6EJfNbiNH7Cw',videoId:'M9QfF9LG_NM',title:'Armenia 1-1 Cyprus | Highlights',matchDate:'2026-11-12',published:'2026-11-12T19:52:01Z',verifiedAt:'2026-11-14T18:18:00Z'},
  {channelId:'UCz1_E8ElZ6Y79ZuZ5cl2JNA',videoId:'bZdgC1c3Us0',title:'Montenegro 2-1 Latvia | Highlights',matchDate:'2026-11-12',published:'2026-11-13T23:00:32Z',verifiedAt:'2026-11-14T18:18:00Z'},
  {channelId:'UCzZTOa7CVWGYjUh1G4if2AQ',videoId:'9uSmgLlmLdQ',title:'San Marino 0-2 Belarus | Highlights',matchDate:'2026-11-12',published:'2026-11-14T14:32:11Z',verifiedAt:'2026-11-14T18:18:00Z'},
  {channelId:'UC_YKtN0JTzgjjt7XfOcXUng',videoId:'bKIfV4_EEgo',title:'Albania 2-0 Finland | Highlights',matchDate:'2026-11-12',published:'2026-11-13T22:13:05Z',verifiedAt:'2026-11-14T18:25:00Z'},
  {channelId:'UCyrd7fOgTNUHTq9n7qWkUcA',videoId:'gThB2t76ziE',title:'Moldova 2-1 Kazakhstan | Extended matchday highlights',matchDate:'2026-11-13',published:'2026-11-14T06:03:17Z',verifiedAt:'2026-11-14T19:13:00Z',reviewedFootage:true},
  {channelId:'UCluAQnB0FzstG9-YhQOEP6A',videoId:'2_jwHE_KX0E',title:'Scotland 2-1 North Macedonia | Goals · Fan footage',matchDate:'2026-11-13',published:'2026-11-13T22:58:46Z',verifiedAt:'2026-11-14T19:13:00Z',reviewedFootage:true},
];
// This single editorial recap was reviewed for actual match footage. Do not
// crawl the publisher's other uploads or label it as a federation channel.
const REVIEWED_PUBLISHERS = [{id:'UCOE2dUAZYQM6EJfNbiNH7Cw',name:'Urish Football',reviewedOnly:true,requireTeams:true},
  {id:'UCluAQnB0FzstG9-YhQOEP6A',name:'Scott McLean',source:'Scott McLean · Fan footage',reviewedOnly:true,requireTeams:true}];
const clean = value => String(value || '').replace(/\s+/g,' ').trim();
const idFor = url => createHash('sha256').update(url).digest('hex');
const recent = (date,now) => Number.isFinite(Date.parse(date)) && Date.parse(date) <= now && Date.parse(date) >= now-AGE;
function reviewedSnapshot(candidate,channel,now){
  const age=now-Date.parse(candidate.verifiedAt);
  if(!Number.isFinite(age)||age<0||age>24*60*60*1000||!recent(candidate.published,now))return null;
  // A bounded cache of independently checked logged-out player metadata, not
  // permission to ignore regional blocks, age restrictions or ordinary login.
  return {id:candidate.videoId,videoId:candidate.videoId,title:candidate.title,url:`https://youtu.be/${candidate.videoId}`,published:candidate.published,matchDate:candidate.matchDate||null,source:channel.source||`${channel.name} · YouTube`,requiresRegistration:false,availabilityCheckedAt:candidate.verifiedAt};
}
async function html(url,fetchImpl,types=['text/html']) {
  const response = await fetchImpl(url,{signal:AbortSignal.timeout(4500),redirect:'error',headers:{accept:types.join(',')}});
  if(!response.ok || !types.some(type=>(response.headers.get('content-type')||'').includes(type)))throw Error('national_source_unavailable');
  const reader=response.body.getReader();const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;
    if(size>3000000){await reader.cancel();throw Error('national_source_too_large');}chunks.push(Buffer.from(value));}
  return Buffer.concat(chunks).toString('utf8');
}
export function extractJson(text,name) {
  const marker=new RegExp('(?:var\\s+)?'+name+'\\s*=\\s*').exec(text);if(!marker)return null;
  const start=marker.index+marker[0].length;let depth=0,quoted=false,escaped=false;
  for(let i=start;i<text.length;i++){
    const c=text[i];if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;continue;}
    if(c==='"')quoted=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0){try{return JSON.parse(text.slice(start,i+1));}catch{return null;}}
  }return null;
}
export function isSeniorRecap(title) {
  const recap=isHighlight(title)||/összefoglaló|rezumat|zusammenfassung|maç özeti|kopsavilkums|обзор матча|խաղի ամփոփում|ottelukooste|përmbledhje|resumo|povzetek tekme|zostrih|sestřih|samenvatting|sammandrag|højdepunkter|høydepunkter|skrót(?: meczu)?|sažetak|kokkuvõte|samantekt|santrauka|tipphetked|στιγμιότυπα/i.test(title);
  return recap && !/\b(?:w?u|p|f)\s*[- ]?(?:1[5-9]|2[0-3])\b|under\s*\d|sub\s*[-#]?\d|Մ\s*[-–]\s*\d|f[eé]min|femmin|women|lionesses|kadın|ümit|sievie|femra|helmarit|pikkuhuuhkajat|tytöt|pojat|naiset|konferenc|kulisy|trening|frauen|damer|vrouwen|ženy|kobiet|jenter|gutter|kvinder|kvinner|naiste|moterų|női|leány|fete|juniori|junioare|futsal|beach|simulation|efootball|\bPES\s*\d|ea sports|classic|anniversary|ultimate|best of|ratings|preview|reaction|analysis/i.test(title);
}
export function channelCandidates(text,requireTeams=false) {
  const root=extractJson(text,'ytInitialData');const out=new Map();
  function walk(value){
    if(!value||typeof value!=='object')return;
    const old=value.videoRenderer,newer=value.lockupViewModel;
    const id=old?.videoId||newer?.contentId;
    const metadata=newer?.metadata?.lockupMetadataViewModel;
    const title=old?.title?.runs?.map(v=>v.text).join('')||metadata?.title?.content;
    const age=old?.publishedTimeText?.simpleText||JSON.stringify(metadata?.metadata||{});
    // Relative text is only an optimization; exact upload date is checked below.
    if(/^[\w-]{11}$/.test(id||'')&&isSeniorRecap(title||'')&&(!requireTeams||teams(title).length===2)&&!/\b(?:[3-9]|\d{2,})\s*(?:days?|d)\s+ago|\b(?:weeks?|months?|years?|wk|mo|yr)\b/i.test(age))out.set(id,{videoId:id,title});
    for(const child of Object.values(value))if(typeof child==='object')walk(child);
  }walk(root);return [...out.values()].slice(0,3);
}
async function publisherVideos(channel,fetchImpl,now,report=()=>{}) {
  let candidates=[];
  if(!channel.reviewedOnly)try{candidates=channelCandidates(await html(`https://www.youtube.com/channel/${channel.id}/videos?hl=en&gl=IL`,fetchImpl),!!channel.requireTeams);}catch{}
  const reviewed=REVIEWED_CANDIDATES.filter(v=>v.channelId===channel.id&&recent(v.published,now));
  const unique=new Map([...candidates,...reviewed].map(v=>[v.videoId,v]));
  const settled=await Promise.allSettled([...unique.values()].map(async candidate=>{
    let page;
    try{page=await html(`https://www.youtube.com/watch?v=${candidate.videoId}&hl=en&gl=IL`,fetchImpl);}catch{
      report({id:candidate.videoId,status:'fetch_unavailable'});
      if(candidate.published)console.warn('national_reviewed_player_unavailable',candidate.videoId);
      return null;
    }
    const p=extractJson(page,'ytInitialPlayerResponse'),v=p?.videoDetails,m=p?.microformat?.playerMicroformatRenderer;
    const date=m?.publishDate;
    report({id:candidate.videoId,status:p?.playabilityStatus?.status||'missing',reason:p?.playabilityStatus?.reason||'',owner:v?.channelId===channel.id,dated:recent(date,now),availability:parseAvailability(page,candidate.videoId,'IL')});
    if(candidate.published)console.info('national_reviewed_player',JSON.stringify({id:candidate.videoId,status:p?.playabilityStatus?.status||'missing',owner:v?.channelId===channel.id,dated:recent(date,now),availability:parseAvailability(page,candidate.videoId,'IL')}));
    const botChallenge=p?.playabilityStatus?.status==='LOGIN_REQUIRED'&&/not a bot|confirm.*bot|unusual traffic/i.test(p.playabilityStatus.reason||'');
    if(botChallenge&&parseAvailability(page,candidate.videoId,'IL')!=='blocked')return reviewedSnapshot(candidate,channel,now);
    if(v?.videoId!==candidate.videoId||v.channelId!==channel.id||!recent(date,now)||(!isSeniorRecap(v.title)&&!candidate.reviewedFootage)||(channel.requireTeams&&teams(v.title).length!==2))return null;
    if(fixtureKey(candidate)!==fixtureKey(v))return null;
    if(p.playabilityStatus?.status!=='OK'||parseAvailability(page,v.videoId,'IL')!=='allowed')return null;
    return {...candidate,title:candidate.reviewedFootage?candidate.title:v.title,id:v.videoId,url:`https://youtu.be/${v.videoId}`,published:new Date(date).toISOString(),source:channel.source||`${channel.name} · YouTube`,requiresRegistration:false};
  }));
  return settled.filter(r=>r.status==='fulfilled'&&r.value).map(r=>r.value);
}
export function parseBroadcasterVideo(text,url,now=Date.now()) {
  const $=load(text);let published=null,title=null;
  $('script[type="application/ld+json"]').each((i,e)=>{
    try{const root=JSON.parse($(e).text());const entries=Array.isArray(root)?root:root['@graph']||[root];
      for(const entry of entries){if(entry.datePublished)published=entry.datePublished;
        if(entry['@type']==='BreadcrumbList')title=entry.itemListElement?.at(-1)?.name||title;}
    }catch{}
  });
  const globals=extractJson(text,'pageGlobals');title=globals?.post?.title||title;
  // A valid video page must actually contain the broadcaster's public player.
  const player=$('[src]').toArray().some(e=>{try{const u=new URL($(e).attr('src'));return u.hostname==='player.maariv.co.il'&&/^\d+$/.test(u.searchParams.get('media')||'');}catch{return false;}});
  if(!player||!recent(published,now)||!/תקציר/.test(title||'')||/במחצית|צפו בשער|כל שערי/.test(title))return null;
  const pair=teams(title),score=title.match(/(\d+)\s*:\s*(\d+)/);
  if(pair.length===2&&score){pair.sort((a,b)=>Math.min(...a.slice(1).map(n=>title.indexOf(n)).filter(n=>n>=0))-Math.min(...b.slice(1).map(n=>title.indexOf(n)).filter(n=>n>=0)));
    title=`${pair[0][0]} ${score[2]}-${score[1]} ${pair[1][0]} | Highlights`;}
  return {id:idFor(url),url,title:clean(title),published:new Date(published).toISOString(),source:'Sport 1',requiresRegistration:false};
}
async function broadcasterVideos(fetchImpl,now) {
  const $=load(await html(SPORT1,fetchImpl));const urls=new Set();
  $('a[href]').each((i,e)=>{try{const u=new URL($(e).attr('href'),SPORT1);
    if(u.origin==='https://sport1.maariv.co.il'&&/^\/world-soccer\/nations-league\/video\/\d+\/$/.test(u.pathname))urls.add(u.origin+u.pathname);
  }catch{}});
  const results=await Promise.allSettled([...urls].slice(0,40).map(async url=>parseBroadcasterVideo(await html(url,fetchImpl),url,now)));
  return results.filter(r=>r.status==='fulfilled'&&r.value).map(r=>r.value);
}
// Supplement discovered on 13 Nov: a broadcaster recap embedded in its partner's
// own article. Keep the publisher page and attribution; never redistribute media.
async function reviewedRecap(fetchImpl,now) {
  if(!recent('2026-11-12T20:40:00Z',now))return [];
  const url='https://sports.walla.co.il/item/3875841',text=await html(url,fetchImpl),$=load(text);
  let result=null;
  $('script[type="application/ld+json"]').each((i,e)=>{try{
    const data=JSON.parse($(e).text()),v=data.video;
    if(v?.name==='תקציר: איטליה - צרפת 1:3'&&recent(v.uploadDate,now)&&text.includes('4118921'))
      result={id:idFor(url),url,title:'Italy 3-1 France | Highlights',published:new Date(v.uploadDate).toISOString(),source:'Sport 1 · Walla',requiresRegistration:false};
  }catch{}});
  return result?[result]:[];
}
const WALLA_INDEX='https://sports.walla.co.il/category/316';
const WALLA_FEED='https://rss.walla.co.il/feed/316';
const WALLA_ISRAEL_FEED='https://rss.walla.co.il/feed/156';
// Recently reviewed discoveries supplement the live index only while fresh;
// their page metadata and public player are still checked on every retrieval.
const WALLA_DISCOVERIES=[
  {url:'https://sports.walla.co.il/item/3876021',published:'2026-11-13T20:40:00Z'},
  {url:'https://sports.walla.co.il/item/3876167',published:'2026-11-14T06:12:00Z'},
  {url:'https://sports.walla.co.il/item/3876135',published:'2026-11-14T14:50:00Z'},
];
function wallaArticle(value){try{const u=new URL(value,WALLA_INDEX);return u.origin==='https://sports.walla.co.il'&&!u.username&&!u.password&&/^\/item\/\d+$/.test(u.pathname)?u.origin+u.pathname:null;}catch{return null;}}
export function wallaCandidates(text){
  const $=load(text),found=new Map();
  if(/<rss[\s>]/i.test(text)){
    const xml=load(text,{xmlMode:true});xml('item').each((i,e)=>{
      const item=xml(e),url=wallaArticle(item.find('link').text()),title=item.find('title').text()+' '+load(item.find('description').text()).text();
      const pair=teams(title);if(url&&(pair.length||/ליגת האומות/.test(title)))found.set(url,pair.length+(/\d\s*[:-]\s*\d/.test(title)?3:0));
    });
  }
  $('a[href]').each((i,e)=>{const a=$(e).clone();a.find('style,script').remove();
    const url=wallaArticle(a.attr('href')),title=clean(a.text()),pair=teams(title);
    if(!url||(!pair.length&&!/ליגת האומות/.test(title)))return;
    const score=pair.length+(/\d\s*[:-]\s*\d/.test(title)?3:0)+(/ליגת האומות/.test(title)?2:0);
    if(!found.has(url)||found.get(url)<score)found.set(url,score);
  });return [...found].sort((a,b)=>b[1]-a[1]).slice(0,40).map(([url])=>url);
}
// This news article reuses Iceland 3-0 Bulgaria from 3 Oct 2026 while
// stamping the embedded VideoObject with the new article date. UEFA's
// reviewed fixture list confirms it is archive footage, not a new recap.
const WALLA_ARCHIVE_PAGES=new Set(['https://sports.walla.co.il/item/3876587']);
export function parseWallaRecaps(text,url,now=Date.now()){
  if(!wallaArticle(url)||WALLA_ARCHIVE_PAGES.has(wallaArticle(url)))return [];
  const $=load(text),videos=new Map();
  // Preview/news pages can reuse an old match video while giving the article
  // a fresh date. Do not treat that as a newly played senior international.
  if(/יחזור|לקראת|הערב|צפוי|ישוב|יפתח|נבחרת הנוער|נבחרת הנשים|נערים|נערות/.test($('h1').first().text()))return [];
  function visit(value){
    if(!value||typeof value!=='object')return;
    if(value['@type']==='VideoObject'){
      const title=clean(value.name),pair=teams(title),score=title.match(/(\d+)\s*:\s*(\d+)/);
      let media;try{media=new URL(value.contentUrl);}catch{}
      const match=media?.pathname.match(/^\/walla\/destination\/(\d+)\/hls\/1280x720\/index\.m3u8$/);
      if(/^תקציר(?:\s+ליגת\s+האומות)?\s*:/.test(title)&&pair.length===2&&score&&recent(value.uploadDate,now)&&media?.origin==='https://armageddon-media-proxy.walla.cloud'&&!media.username&&!media.password&&!media.search&&match){
        pair.sort((a,b)=>title.indexOf(a.find(n=>title.includes(n)))-title.indexOf(b.find(n=>title.includes(n))));
        videos.set(match[1],{id:idFor('walla:'+match[1]),publicationKey:'national:walla:'+match[1],url:wallaArticle(url),title:`${pair[0][0]} ${score[2]}-${score[1]} ${pair[1][0]} | Highlights`,published:new Date(value.uploadDate).toISOString(),source:'Walla Sport',requiresRegistration:false,playerUrl:media.href});
      }
    }
    for(const child of Object.values(value))if(typeof child==='object')visit(child);
  }
  $('script[type="application/ld+json"]').each((i,e)=>{try{visit(JSON.parse($(e).text()));}catch{}});
  return [...videos.values()];
}
async function wallaVideos(fetchImpl,now,report){
  let urls=[],index='unavailable';
  const feeds=await Promise.allSettled([WALLA_FEED,WALLA_ISRAEL_FEED].map(async url=>wallaCandidates(await html(url,fetchImpl,['application/rss+xml','application/xml','text/xml']))));
  urls=[...new Set(feeds.filter(r=>r.status==='fulfilled').flatMap(r=>r.value))].slice(0,48);if(urls.length)index='rss';
  if(!urls.length)try{urls=wallaCandidates(await html(WALLA_INDEX,fetchImpl));index='html';}catch{}
  urls=[...new Set([...urls,...WALLA_DISCOVERIES.filter(v=>recent(v.published,now)).map(v=>v.url)])];
  const pages=await Promise.allSettled(urls.map(async url=>parseWallaRecaps(await html(url,fetchImpl),url,now)));
  // Same embedded recap can appear in several articles. Keep its earliest
  // discovered publisher page, and use its stable player id for publication.
  const unique=new Map();
  for(const v of pages.filter(r=>r.status==='fulfilled').flatMap(r=>r.value))if(!unique.has(v.id)||Date.parse(v.published)<Date.parse(unique.get(v.id).published))unique.set(v.id,v);
  const checked=await Promise.allSettled([...unique.values()].map(async video=>{
    const r=await fetchImpl(video.playerUrl,{signal:AbortSignal.timeout(2500),redirect:'error'});
    if(!r.ok)return null;
    const reader=r.body.getReader(),chunks=[];let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536){await reader.cancel();return null;}chunks.push(Buffer.from(value));}
    const playlist=Buffer.concat(chunks).toString('utf8');
    if(!playlist.startsWith('#EXTM3U')||!playlist.includes('#EXTINF'))return null;
    const {playerUrl,...result}=video;return result;
  }));
  const videos=checked.filter(r=>r.status==='fulfilled'&&r.value).map(r=>r.value);
  report({source:'walla',index,pages:urls.length,parsed:unique.size,verified:videos.length});
  return videos;
}
export function mergeNationalVideos(videos,limit,now=Date.now()) {
  const unique=new Map();
  // Open sources come first; don't hide another language's correct fixture.
  for(const video of [...videos].sort((a,b)=>Number(!!a.requiresRegistration)-Number(!!b.requiresRegistration)||((Date.parse(b.published)||0)-(Date.parse(a.published)||0)))){
    if(video.requiresRegistration || new URL(video.url).hostname==='www.uefa.com' || !recent(video.published||video.matchDate,now))continue;
    const key=fixtureKey(video);if(!unique.has(key))unique.set(key,video);
  }return {total:unique.size,highlights:[...unique.values()].slice(0,limit)};
}
export async function fetchNationalHighlights(limit,fetchImpl,parsePage,now=Date.now(),apiKey='') {
  const sourceHealth=[];
  const publishers=[...NATIONAL_CHANNELS,...REVIEWED_PUBLISHERS];
  const youtube=async()=>{
    if(apiKey)try{
      const accept=(title,channel,candidate)=>{
        if(!(isSeniorRecap(title)||candidate?.reviewedFootage)||(channel.requireTeams&&teams(title).length!==2))return false;
        return !candidate||fixtureKey(candidate)===fixtureKey({title});
      };
      let apiHealth;
      const result=await fetchNationalYoutubeApi(publishers,REVIEWED_CANDIDATES.map(v=>({...v,displayTitle:v.title})),apiKey,accept,fetchImpl,now,health=>apiHealth=health);
      sourceHealth.push({source:'youtube-data-api',configured:true,...apiHealth,verified:result.length});return result;
    }catch{sourceHealth.push({source:'youtube-data-api',configured:true,status:'unavailable'});}
    else sourceHealth.push({source:'youtube-data-api',configured:false});
    const results=await Promise.allSettled(publishers.map(channel=>publisherVideos(channel,fetchImpl,now,entry=>sourceHealth.push(entry))));
    return results.filter(r=>r.status==='fulfilled').flatMap(r=>r.value);
  };
  const results=await Promise.allSettled([
    broadcasterVideos(fetchImpl,now),reviewedRecap(fetchImpl,now),
    wallaVideos(fetchImpl,now,entry=>sourceHealth.push(entry)),
    youtube(),
  ]);
  const ok=results.filter(r=>r.status==='fulfilled');if(!ok.length)throw Error('source_unavailable');
  return {...mergeNationalVideos([...ok.flatMap(r=>r.value),...REVIEWED_OPEN],limit,now),sourceHealth};
}

