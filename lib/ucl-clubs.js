import { feedUrl, parseFeed } from './youtube.js';
import { israelAvailableVideos } from './national-youtube-api.js';

const AGE = 48 * 60 * 60 * 1000;
// Clubs' own channels post their Champions League match highlights; Sport 5
// doesn't publish every game. en/he names let the same match be recognised
// across both clubs' uploads and Sport 5's Hebrew headlines.
export const UCL_CLUBS = [
  {id:'UCWV3obpZVGgJ3j9FVhEjF2Q',name:'Real Madrid',en:['Real Madrid'],he:['ריאל']},
  {id:'UC14UlmYlSNiQCBe9Eookf_A',name:'FC Barcelona',en:['Barcelona','Barça'],he:['ברצלונה','בארסה']},
  {id:'UCZkcxFIsqW5htimoUQKA0iA',name:'FC Bayern',en:['Bayern'],he:['באיירן']},
  {id:'UCuzKFwdh7z2GHcIOX_tXgxA',name:'Atlético de Madrid',en:['Atlético','Atletico'],he:['אתלטיקו']},
  {id:'UC9LQwHZoucFT94I2h6JOcjw',name:'Liverpool FC',en:['Liverpool'],he:['ליברפול']},
  {id:'UCpryVRk_VDudG8SHXgWcG0w',name:'Arsenal',en:['Arsenal'],he:['ארסנל']},
  {id:'UCkzCjdRMrW2vXLx8mvPVLdQ',name:'Man City',en:['Man City','Manchester City'],he:['סיטי']},
  {id:'UC6yW44UGJJBvYTlfC7CRg2Q',name:'Manchester United',en:['Man Utd','Manchester United'],he:['יונייטד']},
  {id:'UCICNP0mvtr0prFwGUQIABfQ',name:'Aston Villa',en:['Aston Villa','Villa'],he:['וילה']},
  {id:'UCkZwB4IGoNBvRmVT2gaO4XA',name:'RB Leipzig',en:['Leipzig'],he:['לייפציג']},
  {id:'UCK8rTVgp3-MebXkmeJcQb1Q',name:'Borussia Dortmund',en:['Dortmund','BVB'],he:['דורטמונד']},
  {id:'UCLttSYJ6kPtlcurY96kXkQw',name:'AS Roma',en:['Roma'],he:['רומא']},
  {id:'UCTnCzHi0P6MH83er5OfZbzQ',name:'SSC Napoli',en:['Napoli'],he:['נאפולי']},
  {id:'UCg_DGzRRIQlXpHxCrMMiAIQ',name:'Feyenoord',en:['Feyenoord'],he:['פיינורד']},
  {id:'UC0MLWyQ0L7uEZY8wbkDSTkw',name:'Villarreal CF',en:['Villarreal'],he:['ויאריאל']},
  {id:'UCr4sbmZGQY9T4p4KcknxSNw',name:'Club Brugge',en:['Brugge','Club Brugge'],he:['ברוז']},
  {id:'UCmPCqUih--EyT2oxUn72MtA',name:'Shakhtar Donetsk',en:['Shakhtar'],he:['שחטאר']},
  {id:'UCnJj6L93JX3Jrhzv81ayywA',name:'Sporting CP',en:['Sporting'],he:['ספורטינג']},
  {id:'UCQpeujIamj2ZOKXZnrxTRhA',name:'Galatasaray',en:['Galatasaray'],he:['גלאטסראיי']},
  {id:'UCae9u1pNGzaklyZC8OKkeCQ',name:'LOSC Lille',en:['Lille','LOSC'],he:['ליל']},
  {id:'UCt9a_qP9CqHCNwilf-iULag',name:'Paris Saint-Germain',en:['PSG','Paris Saint-Germain'],he:['פ.ס.ז','פריז']},
  {id:'UCQegzQwEExHgXvm_yHptzQg',name:'FC Porto',en:['Porto'],he:['פורטו']},
  {id:'UCX8HprRO1BYnQ6Mu2nB9VsQ',name:'AEK F.C.',en:['AEK'],he:['א.א.ק','אא"ק']},
  {id:'UCCSgBfz78cc9JmIN7a7MCSg',name:'Como 1907',en:['Como'],he:['קומו']},
  {id:'UCE-f1Taamum6q2S-Ve4koSw',name:'RC Lens',en:['Lens'],he:['לאנס']},
];

export function isClubChampionsRecap(title) {
  return /highlight|özet|samenvatting|resumen|resumo|sintesi|zusammenfassung|στιγμιότυπα/i.test(title)
    && /champions league|\bucl\b|şampiyonlar ligi/i.test(title)
    && !/youth|women|femen|frauen|\bu-?\d\d\b|throwback|player cam|behind|inside|preview|press|warm|re-?live|\blive\b|reaction|#shorts/i.test(title);
}

// Hebrew attaches one-letter prefixes ("לנאפולי"), so allow one before a Hebrew name.
const mentions = (title, names) => names.some(n => new RegExp(`(^|[^\\p{L}])[והבלמשכ]?${n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?=$|[^\\p{L}])`, 'iu').test(title));
// The other club named in a club video's title, if it's one we also follow.
const opponents = (video) => UCL_CLUBS.filter(c => c.id !== video.club.id && mentions(video.title, c.en));

export async function fetchClubChampionsHighlights(existing, key, fetchImpl = fetch, now = Date.now(), health = {}) {
  if (!key) return [];
  const feeds = await Promise.allSettled(UCL_CLUBS.map(async club => {
    const res = await fetchImpl(feedUrl(club.id), {signal: AbortSignal.timeout(5000), headers: {accept: 'application/atom+xml, application/xml'}});
    if (!res.ok) return [];
    return parseFeed(await res.text()).map(e => ({...e, club}));
  }));
  const fresh = e => { const t = Date.parse(e.published); return Number.isFinite(t) && t <= now && t >= now - AGE; };
  const candidates = feeds.flatMap(f => f.status === 'fulfilled' ? f.value : []).filter(e => fresh(e) && /^[\w-]{11}$/.test(e.videoId) && isClubChampionsRecap(e.title));
  health.feedsFailed = feeds.filter(f => f.status !== 'fulfilled').length;
  health.candidates = candidates.length;
  if (!candidates.length) return [];
  const allowed = new Set((await israelAvailableVideos(candidates.map(c => c.videoId), key, fetchImpl)).map(v => v.id));
  health.israelAllowed = allowed.size;
  const kept = [];
  for (const video of candidates.sort((a, b) => Date.parse(b.published) - Date.parse(a.published))) {
    if (!allowed.has(video.videoId)) continue;
    const clubs = [video.club, ...opponents(video)];
    // Same match already listed: from the other club, or in Sport 5's Hebrew headline.
    if (kept.some(k => [k.club, ...opponents(k)].some(c => clubs.includes(c)))) continue;
    // Only a Sport 5 headline from the same matchday counts; the clubs meet other teams in other weeks.
    const sameNight = v => { const t = Date.parse(v.published) || Date.parse(v.firstSeen); return Number.isFinite(t) && Math.abs(t - Date.parse(video.published)) < 36 * 3600000; };
    if (existing.some(v => sameNight(v) && clubs.some(c => mentions(v.title, c.he)))) continue;
    kept.push(video);
  }
  return kept.map(v => ({id: v.videoId, videoId: v.videoId, url: `https://youtu.be/${v.videoId}`, title: v.title,
    published: new Date(v.published).toISOString(), source: `${v.club.name} · YouTube`, requiresRegistration: false}));
}
