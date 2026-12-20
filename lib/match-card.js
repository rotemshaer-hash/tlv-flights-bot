import { Resvg } from '@resvg/resvg-js';
import { hebrewName } from './leagues.js';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const fontPath=existsSync(join(process.cwd(),'assets/CardSans.ttf'))?join(process.cwd(),'assets/CardSans.ttf'):new URL('../assets/CardSans.ttf',import.meta.url).pathname;
const logoPath=join(process.cwd(),'public/rs-live-football.jpg');
const logo=readFileSync(existsSync(logoPath)?logoPath:new URL('../public/rs-live-football.jpg',import.meta.url)).toString('base64');
const dateFormat=new Intl.DateTimeFormat('he-IL',{timeZone:'Asia/Jerusalem',day:'numeric',month:'short',year:'numeric'});
function dateLabel(card) {
 if(card.matchDate&&Number.isFinite(Date.parse(card.matchDate)))return 'תאריך המשחק · '+dateFormat.format(new Date(card.matchDate));
 if(card.published&&Number.isFinite(Date.parse(card.published)))return 'פורסם · '+dateFormat.format(new Date(card.published));
 return 'תאריך לא ידוע';
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const trim=s=>String(s||'').replace(/[\u0000-\u001f]/g,' ').trim();
function lines(text,max=38){const words=trim(text).split(/\s+/);const out=[''];for(const word of words){if((out.at(-1)+' '+word).trim().length>max&&out.at(-1)){if(out.length===3){out[2]=out[2].slice(0,max-1)+'…';break;}out.push('');}out[out.length-1]=(out.at(-1)+' '+word.slice(0,max)).trim();}return out;}
export function cardData(league,video) {
 const url=video.url||(video.videoId&&`https://youtu.be/${video.videoId}`);
 let target; try {target=new URL(url);} catch {throw Error('missing_direct_match_url');}
 if(target.protocol!=='https:'||target.username||target.password||target.port||!['youtu.be','www.uefa.com','vod.sport5.co.il','watch.sport5.co.il','sport1.maariv.co.il','sports.walla.co.il'].includes(target.hostname))throw Error('invalid_match_url');
 return {competition:league.key,title:trim(video.title).slice(0,300),league:hebrewName(league),source:video.source||league.source||`${league.league} · YouTube`,url,matchDate:video.matchDate||null,published:video.published||null,requiresRegistration:!!video.requiresRegistration};
}
// A YouTube recap plays inside Telegram from the link preview (YouTube's own
// player), so channel posts send the link with a large preview instead of
// our card image. Other publishers' pages don't play in Telegram.
export function playableInTelegram(message){
 const {card,disable_web_page_preview,...rest}=message;
 if(new URL(card.url).hostname!=='youtu.be')return message;
 return {...rest,link_preview_options:{url:card.url,prefer_large_media:true,show_above_text:true}};
}
export function matchMessage(league,video){
 const card=cardData(league,video);
 return {text:`${card.league}\n${card.title}\n${dateLabel(card)}\n${card.requiresRegistration?'נדרשת הרשמה חינמית ב-UEFA.\n':''}${video.availabilityUnverified?'לא נבדק אם זמין לצפייה בישראל.\n':''}מקור: ${card.source}\n${card.url}`,card,
  disable_web_page_preview:true,reply_markup:{inline_keyboard:[[{text:card.requiresRegistration?'▶ לצפייה ב-UEFA · הרשמה':'▶ לצפייה בתקציר',url:card.url}]]}};
}
const PALETTES = {
 spain:['#432677','#ffbd59','#ff6d6d'],italy:['#153f91','#64d8ff','#b497ff'],
 germany:['#6c2845','#ffc46b','#ff7596'],england:['#49207c','#c4a1ff','#5eddec'],westham:['#5b1a2b','#7cc6f2','#f2b84b'],
 israel:['#12436e','#70dcff','#ffbf82'],champions:['#232e7c','#91bfff','#d49dff'],europa:['#5a2d12','#ffb36b','#ffd98c'],
 france:['#373a82','#a6b9ff','#ff8298'],argentina:['#15536b','#8be4ff','#ffd18c'],
 usa:['#542a70','#ff9aa9','#8dbdff'],'israel-national':['#244c83','#8fd4ff','#c9a8ff'],
 'uefa-national':['#493781','#bca5ff','#ffa372'],'fifa-national':['#6b3b27','#ffd080','#8edcff'],
 nba:['#1d3b72','#ff9b5c','#9cc8ff']
};
export function cardSvg(card){
 const [tint,accent,secondary]=PALETTES[card.competition]||PALETTES.italy;
 const matchTitle=card.title.split('|').map(s=>s.trim()).find(s=>/\d\s*[-:]\s*\d|\s(?:vs?\.?|-)\s/i.test(s))||card.title;
 const titleLines=lines(matchTitle);
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640">
 <defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#101a36"/><stop offset="1" stop-color="${tint}"/></linearGradient></defs>
 <rect width="1200" height="640" rx="30" fill="url(#bg)"/>
 <path d="M800 0L500 675H780L1080 0Z" fill="#ffffff" opacity=".025"/>
 <circle cx="1130" cy="40" r="240" fill="${secondary}" opacity=".10"/>
 <circle cx="70" cy="480" r="180" fill="${accent}" opacity=".06"/>
 <rect x="28" y="28" width="1144" height="584" rx="20" fill="none" stroke="#8294c2" stroke-opacity=".4"/>
 <rect x="28" y="28" width="1144" height="7" rx="3" fill="${secondary}"/>
 <svg x="1040" y="43" width="65" height="56" viewBox="15 39 224 138" overflow="hidden"><image width="256" height="256" href="data:image/jpeg;base64,${logo}"/></svg>
 <g font-family="DejaVu Sans" fill="#f4f7f2">
 <text x="1024" y="80" text-anchor="end" font-size="30" direction="ltr">RS Highlights</text>
 <text x="80" y="75" font-size="24" text-anchor="start" direction="rtl" fill="${accent}">תקציר משחק</text>
 <line x1="80" x2="1120" y1="110" y2="110" stroke="#8e9cbf" opacity=".4"/>
 <text x="600" y="168" text-anchor="middle" font-size="32" font-weight="700" fill="${accent}" direction="rtl">${esc(card.league)}</text>
 ${titleLines.map((line,i)=>`<text x="600" y="${316-(titleLines.length-1)*33+i*66}" text-anchor="middle" font-size="${line.length>30?48:60}" font-weight="700" stroke="#f4f7f2" stroke-width=".6" paint-order="stroke fill" direction="${/[\u0590-\u05ff]/.test(line)?'rtl':'ltr'}">${esc(line)}</text>`).join('')}
 <text x="600" y="459" text-anchor="middle" font-size="34" font-weight="700" fill="#f4f7f2" direction="rtl">${esc(dateLabel(card))}</text>
 <rect x="330" y="495" width="540" height="66" rx="12" fill="${accent}"/>
 <text x="600" y="538" text-anchor="middle" font-size="28" font-weight="700" fill="#101a36" direction="rtl">לצפייה בתקציר</text>
 <line x1="80" x2="1120" y1="586" y2="586" stroke="#8e9cbf" opacity=".4"/>
 <text x="1120" y="618" text-anchor="end" font-size="17" fill="#cbd5ee">${esc(card.source)}</text>
 </g></svg>`;
}
export function renderCard(card){return new Resvg(cardSvg(card),{font:{fontFiles:[fontPath],loadSystemFonts:false,defaultFontFamily:'DejaVu Sans'}}).render().asPng();}
