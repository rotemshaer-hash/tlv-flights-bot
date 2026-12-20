import { createHash } from 'node:crypto';
import { LEAGUES, leagueLabel } from './leagues.js';
import { teamsIn } from './ucl-clubs.js';

export const CHANNEL_URL = 'https://t.me/footballhighlights_rs';
const SITE = (globalThis.process?.env?.SITE_URL || 'https://rs-tkzirim.rotemshaer.workers.dev').replace(/\/$/, '');
const DEFAULT_LEAGUES = ['champions', 'israel', 'england', 'spain', 'nba'];
const fold = s => String(s || '').toLowerCase().replace(/[’‘`׳]/g, "'").replace(/\s+/g, ' ').trim();
const dateFormat = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric'});
const clubs = s => [...new Set([...teamsIn(s, true), ...teamsIn(s, false)])];

// "ליגת האלופות ברצלונה" → the Champions League, filtered to "ברצלונה".
export function parseQuery(query) {
  let text = fold(query);
  const names = LEAGUES.flatMap(league => [...league.aliases, league.league, league.country].map(name => ({league, name: fold(name)})))
    .filter(n => n.name).sort((a, b) => b.name.length - a.name.length);
  const hit = names.find(n => (' ' + text + ' ').includes(' ' + n.name + ' '));
  if (hit) text = fold((' ' + text + ' ').replace(' ' + hit.name + ' ', ' '));
  return {league: hit?.league || null, words: text};
}

// Whole words only ("ריאל" isn't inside "ויאריאל"); a Hebrew prefix letter is allowed.
const word = w => new RegExp(`(^|[^\\p{L}])[והבלמשכ]?${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'u');
// `wanted` (the query's clubs) and `titleClubs` can be passed in already
// worked out: the Worker gets each title's clubs ready-made in its lists.
export function matches(title, words, wanted = clubs(words || ''), titleClubs) {
  if (!words) return true;
  const t = fold(title);
  if (wanted.length && (titleClubs || clubs(title)).some(c => wanted.includes(c))) return true;
  return word(words).test(t) || words.split(' ').filter(w => w.length > 1).every(w => word(w).test(t));
}

function thumbnail(url) {
  const id = /^https:\/\/youtu\.be\/([\w-]{6,20})$/.exec(url)?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : `${SITE}/rs-live-football.jpg`;
}

export function inlineResult(league, video) {
  const when = Date.parse(video.published) ? ' · ' + dateFormat.format(new Date(video.published)) : '';
  return {
    type: 'article',
    id: createHash('sha256').update(video.url).digest('hex').slice(0, 32),
    title: video.title.slice(0, 120),
    description: `${leagueLabel(league)}${when}`,
    thumbnail_url: thumbnail(video.url),
    input_message_content: {
      message_text: `${leagueLabel(league)}\n${video.title}\n\n▶ ${video.url}\n\n📢 כל התקצירים בערוץ: ${CHANNEL_URL}`,
      link_preview_options: {url: video.url, prefer_large_media: true}
    },
    reply_markup: {inline_keyboard: [[{text: '▶ צפו בתקציר', url: video.url}], [{text: '📢 לערוץ התקצירים', url: CHANNEL_URL}]]}
  };
}

// list(leagueKey) returns that league's current highlights (the Mini App
// endpoint, cached at the edge); a league that fails or is slow is skipped.
export async function inlineAnswer(query, list) {
  const {league, words} = parseQuery(query);
  const keys = league ? [league.key] : words ? LEAGUES.map(l => l.key) : DEFAULT_LEAGUES;
  const lists = await Promise.allSettled(keys.map(async key => ({league: LEAGUES.find(l => l.key === key), videos: await list(key)})));
  const wanted = clubs(words || '');
  const found = lists.filter(r => r.status === 'fulfilled').flatMap(r => r.value.videos
    .filter(v => !v.requiresRegistration && !v.availabilityUnverified && matches(v.title, words, wanted, v.clubs))
    .map(v => ({league: r.value.league, video: v})));
  // One league keeps its own order (undated recaps can be the newest). A search
  // across leagues is ordered by date; the opening list takes turns between leagues.
  if (keys.length > 1 && words) found.sort((a, b) => (Date.parse(b.video.published) || 0) - (Date.parse(a.video.published) || 0));
  if (!league && !words) {
    const rank = new Map();
    found.forEach(f => { const n = rank.get(f.league.key) || 0; rank.set(f.league.key, n + 1); f.turn = n * keys.length + keys.indexOf(f.league.key); });
    found.sort((a, b) => a.turn - b.turn);
  }
  const seen = new Set();
  return found.filter(({video}) => !seen.has(video.url) && seen.add(video.url)).slice(0, 20).map(({league: l, video}) => inlineResult(l, video));
}
