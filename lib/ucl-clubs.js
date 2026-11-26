import { feedUrl, parseFeed } from './youtube.js';
import { israelAvailableVideos } from './national-youtube-api.js';

const AGE = 48 * 60 * 60 * 1000;
// Clubs' own channels post their Champions League match highlights; Sport 5
// doesn't publish every game.
export const UCL_CLUBS = [
  {id:'UCWV3obpZVGgJ3j9FVhEjF2Q',name:'Real Madrid'},
  {id:'UC14UlmYlSNiQCBe9Eookf_A',name:'FC Barcelona'},
  {id:'UCZkcxFIsqW5htimoUQKA0iA',name:'FC Bayern'},
  {id:'UCuzKFwdh7z2GHcIOX_tXgxA',name:'Atlético de Madrid'},
  {id:'UC9LQwHZoucFT94I2h6JOcjw',name:'Liverpool FC'},
  {id:'UCpryVRk_VDudG8SHXgWcG0w',name:'Arsenal'},
  {id:'UCkzCjdRMrW2vXLx8mvPVLdQ',name:'Man City'},
  {id:'UC6yW44UGJJBvYTlfC7CRg2Q',name:'Manchester United'},
  {id:'UCICNP0mvtr0prFwGUQIABfQ',name:'Aston Villa'},
  {id:'UCkZwB4IGoNBvRmVT2gaO4XA',name:'RB Leipzig'},
  {id:'UCK8rTVgp3-MebXkmeJcQb1Q',name:'Borussia Dortmund'},
  {id:'UCLttSYJ6kPtlcurY96kXkQw',name:'AS Roma'},
  {id:'UCTnCzHi0P6MH83er5OfZbzQ',name:'SSC Napoli'},
  {id:'UCg_DGzRRIQlXpHxCrMMiAIQ',name:'Feyenoord'},
  {id:'UC0MLWyQ0L7uEZY8wbkDSTkw',name:'Villarreal CF'},
  {id:'UCr4sbmZGQY9T4p4KcknxSNw',name:'Club Brugge'},
  {id:'UCmPCqUih--EyT2oxUn72MtA',name:'Shakhtar Donetsk'},
  {id:'UCnJj6L93JX3Jrhzv81ayywA',name:'Sporting CP'},
  {id:'UCQpeujIamj2ZOKXZnrxTRhA',name:'Galatasaray'},
  {id:'UCae9u1pNGzaklyZC8OKkeCQ',name:'LOSC Lille'},
  {id:'UCt9a_qP9CqHCNwilf-iULag',name:'Paris Saint-Germain'},
  {id:'UCQegzQwEExHgXvm_yHptzQg',name:'FC Porto'},
  {id:'UCX8HprRO1BYnQ6Mu2nB9VsQ',name:'AEK F.C.'},
  {id:'UCCSgBfz78cc9JmIN7a7MCSg',name:'Como 1907'},
  {id:'UCE-f1Taamum6q2S-Ve4koSw',name:'RC Lens'},
];

// The 2026-27 league phase: Hebrew names as Sport 5 writes them, Latin ones as
// clubs and broadcasters do. A game is identified by the two clubs its title names.
export const UCL_TEAMS = [
  ['real-madrid',['ריאל'],['Real Madrid']], ['psv',['פ.ס.וו','איינדהובן'],['PSV']],
  ['arsenal',['ארסנל'],['Arsenal']], ['dortmund',['דורטמונד'],['Dortmund','BVB']],
  ['man-city',['סיטי'],['Man City','Manchester City']], ['napoli',['נאפולי'],['Napoli']],
  ['betis',['ריאל בטיס','בטיס'],['Real Betis','Betis']], ['slovan',['סלובן','ברטיסלבה','ברטיסלאבה'],['Slovan','Bratislava']],
  ['bodo',['בודה','בודו','גלימט'],['Bodo/Glimt','Bodø/Glimt','Glimt']], ['lask',['לאסק'],['LASK']],
  ['galatasaray',['גלאטסראיי'],['Galatasaray']], ['villa',['וילה'],['Aston Villa','Villa']],
  ['leipzig',['לייפציג'],['Leipzig']], ['lens',['לאנס'],['Lens']], ['como',['קומו'],['Como']],
  ['aek',['א.א.ק','אא"ק'],['AEK']], ['feyenoord',['פיינורד'],['Feyenoord']], ['porto',['פורטו'],['Porto']],
  ['inter',['אינטר'],['Inter','Internazionale']], ['stuttgart',['שטוטגרט'],['Stuttgart']],
  ['atletico',['אתלטיקו'],['Atletico','Atlético']], ['viking',['ויקינג'],['Viking']],
  ['lille',['ליל'],['Lille','LOSC']], ['bayern',['באיירן'],['Bayern']], ['sabah',['סבאח'],['Sabah']],
  ['barcelona',['ברצלונה','בארסה'],['Barcelona','Barça']], ['slavia',['סלביה'],['Slavia']],
  ['villarreal',['ויאריאל'],['Villarreal']], ['sporting',['ספורטינג'],['Sporting']],
  ['man-utd',['יונייטד'],['Man Utd','Manchester United','Man United']], ['psg',["פ.ס.ז'",'פ.ס.ז','פריז','אלופת אירופה'],['PSG','Paris Saint-Germain']],
  ['roma',['רומא'],['Roma']], ['brugge',['ברוז'],['Brugge']], ['liverpool',['ליברפול'],['Liverpool']],
  ['shakhtar',['שחטאר'],['Shakhtar','Şahtar']], ['fenerbahce',['פנרבחצ'],['Fenerbahçe','Fenerbahce']],
].map(([key,he,latin])=>({key,he,latin}));
// "אלופת אירופה" is the title holder: PSG this season ("רומא עצרה את אלופת
// אירופה בביתה", 25.11.2026). Move it to the new holder after each final.

export function isClubChampionsRecap(title) {
  return /highlight|özet|samenvatting|resumen|resumo|sintesi|zusammenfassung|στιγμιότυπα/i.test(title)
    && /champions league|\bucl\b|şampiyonlar ligi/i.test(title)
    && !/youth|women|femen|frauen|\bu-?\d\d\b|throwback|player cam|behind|inside|preview|press|warm|re-?live|\blive\b|reaction|#shorts/i.test(title);
}

// Hebrew attaches one-letter prefixes ("לנאפולי"), so allow one before a Hebrew name.
// Longer names claim their words first, so "ריאל בטיס" isn't also read as Real Madrid.
export function teamsIn(title, hebrew) {
  let text = String(title || '').replace(/[’‘`׳]/g, "'");
  const names = UCL_TEAMS.flatMap(t => (hebrew ? t.he : t.latin).map(name => ({key: t.key, name}))).sort((a, b) => b.name.length - a.name.length);
  const found = new Set();
  for (const {key, name} of names) {
    const re = new RegExp(`(^|[^\\p{L}])(${hebrew ? '[והבלמשכ]?' : ''}${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=$|[^\\p{L}])`, 'giu');
    if (re.test(text)) { found.add(key); text = text.replace(re, (m, pre, word) => pre + ' '.repeat(word.length)); }
  }
  return UCL_TEAMS.map(t => t.key).filter(k => found.has(k));
}

export async function fetchClubChampionsHighlights(existing, key, fetchImpl = fetch, now = Date.now(), health = {}) {
  if (!key) return [];
  const sources = UCL_CLUBS.map(c => ({...c, accept: isClubChampionsRecap}));
  const feeds = await Promise.allSettled(sources.map(async source => {
    const res = await fetchImpl(feedUrl(source.id), {signal: AbortSignal.timeout(5000), headers: {accept: 'application/atom+xml, application/xml'}});
    if (!res.ok) return [];
    return parseFeed(await res.text()).map(e => ({...e, source}));
  }));
  const fresh = e => { const t = Date.parse(e.published); return Number.isFinite(t) && t <= now && t >= now - AGE; };
  const candidates = feeds.flatMap(f => f.status === 'fulfilled' ? f.value : [])
    .filter(e => fresh(e) && /^[\w-]{11}$/.test(e.videoId) && e.source.accept(e.title) && teamsIn(e.title).length);
  health.feedsFailed = feeds.filter(f => f.status !== 'fulfilled').length;
  health.candidates = candidates.length;
  if (!candidates.length) return [];
  const allowed = new Set((await israelAvailableVideos(candidates.map(c => c.videoId), key, fetchImpl)).map(v => v.id));
  health.israelAllowed = allowed.size;
  const kept = [];
  const ordered = candidates.sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  for (const video of ordered) {
    if (!allowed.has(video.videoId)) continue;
    const clubs = teamsIn(video.title);
    // A club plays once a matchday, so sharing a club means the same game.
    if (kept.some(k => teamsIn(k.title).some(c => clubs.includes(c)))) continue;
    // Only a Sport 5 headline from the same matchday counts; the clubs meet other teams in other weeks.
    const sameNight = v => { const t = Date.parse(v.published) || Date.parse(v.firstSeen); return Number.isFinite(t) && Math.abs(t - Date.parse(video.published)) < 36 * 3600000; };
    if (existing.some(v => sameNight(v) && teamsIn(v.title, true).some(c => clubs.includes(c)))) continue;
    kept.push(video);
  }
  return kept.map(v => ({id: v.videoId, videoId: v.videoId, url: `https://youtu.be/${v.videoId}`, title: v.title,
    published: new Date(v.published).toISOString(), source: `${v.source.name} · YouTube`, requiresRegistration: false}));
}
