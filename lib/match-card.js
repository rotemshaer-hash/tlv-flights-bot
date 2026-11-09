import { Resvg } from '@resvg/resvg-js';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
const fontPath=existsSync(join(process.cwd(),'assets/CardSans.ttf'))?join(process.cwd(),'assets/CardSans.ttf'):new URL('../assets/CardSans.ttf',import.meta.url).pathname;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const trim=s=>String(s||'').replace(/[\u0000-\u001f]/g,' ').trim();
function lines(text,max=38){const words=trim(text).split(/\s+/);const out=[''];for(const word of words){if((out.at(-1)+' '+word).trim().length>max&&out.at(-1)){if(out.length===3){out[2]=out[2].slice(0,max-1)+'…';break;}out.push('');}out[out.length-1]=(out.at(-1)+' '+word.slice(0,max)).trim();}return out;}
export function cardData(league,video) {
 const url=video.url||(video.videoId&&`https://youtu.be/${video.videoId}`);
 let target; try {target=new URL(url);} catch {throw Error('missing_direct_match_url');}
 if(target.protocol!=='https:'||target.username||target.password||target.port||!['youtu.be','www.uefa.com','vod.sport5.co.il','sport1.maariv.co.il'].includes(target.hostname))throw Error('invalid_match_url');
 return {title:trim(video.title).slice(0,300),league:league.league,source:league.source||`${league.league} · YouTube`,url,published:video.published||null};
}
export function matchMessage(league,video){
 const card=cardData(league,video);
 return {text:`${card.league}\n${card.title}\nSource: ${card.source}\n${card.url}`,card,
  disable_web_page_preview:true,reply_markup:{inline_keyboard:[[{text:'▶ Watch highlights',url:card.url}]]}};
}
export function cardSvg(card){
 const matchTitle=card.title.split('|').map(s=>s.trim()).find(s=>/\d\s*[-:]\s*\d|\s(?:vs?\.?|-)\s/i.test(s))||card.title;
 const titleLines=lines(matchTitle);const date=card.published&&Number.isFinite(Date.parse(card.published))?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem'}).format(new Date(card.published)):'';
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="500" viewBox="0 0 1200 500">
 <defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#0a252c"/><stop offset="1" stop-color="#174b42"/></linearGradient></defs>
 <rect width="1200" height="500" rx="30" fill="url(#bg)"/>
 <path d="M800 0L500 675H780L1080 0Z" fill="#ffffff" opacity=".025"/>
 <rect x="28" y="28" width="1144" height="444" rx="20" fill="none" stroke="#6a9688" stroke-opacity=".4"/>
 <rect x="28" y="28" width="1144" height="7" rx="3" fill="#c7f76c"/>
 <g font-family="DejaVu Sans" fill="#f4f7f2">
 <text x="1110" y="80" text-anchor="end" font-size="30" direction="ltr">AFTER THE WHISTLE</text>
 <text x="80" y="75" font-size="18" letter-spacing="4" fill="#c7f76c">MATCH / RECAP</text>
 <line x1="80" x2="1120" y1="110" y2="110" stroke="#729b8e" opacity=".4"/>
 <text x="600" y="160" text-anchor="middle" font-size="23" fill="#c7f76c">${esc(card.league)}</text>
 ${titleLines.map((line,i)=>`<text x="600" y="${220+i*50}" text-anchor="middle" font-size="${line.length>30?36:44}" direction="${/[\u0590-\u05ff]/.test(line)?'rtl':'ltr'}">${esc(line)}</text>`).join('')}
 <rect x="375" y="350" width="450" height="60" rx="12" fill="#c7f76c"/>
 <text x="600" y="390" text-anchor="middle" font-size="26" fill="#102b32" direction="ltr">WATCH MATCH HIGHLIGHTS</text>
 <line x1="80" x2="1120" y1="438" y2="438" stroke="#729b8e" opacity=".4"/>
 <text x="80" y="473" font-size="17" fill="#bbd2c7">${esc(date)}</text>
 <text x="1120" y="473" text-anchor="end" font-size="17" fill="#bbd2c7">${esc(card.source)}</text>
 </g></svg>`;
}
export function renderCard(card){return new Resvg(cardSvg(card),{font:{fontFiles:[fontPath],loadSystemFonts:false,defaultFontFamily:'DejaVu Sans'}}).render().asPng();}
