import { createHash } from 'node:crypto';
import { cardData } from './match-card.js';
import { UCL_TEAMS, teamsIn } from './ucl-clubs.js';

// The site's address: Netlify until the move, then the Cloudflare Worker's (SITE_URL).
export const SITE = (globalThis.process?.env?.SITE_URL || 'https://rs-tkzirim.rotemshaer.workers.dev').replace(/\/$/, '');
export const CHANNEL_URL = 'https://t.me/footballhighlights_rs';
export const BOT_URL = 'https://t.me/rsfootballhighlights_bot';
// Hebrew names people search with.
export const HEBREW_LEAGUE = {
  spain: 'לה ליגה', italy: 'סרייה A', germany: 'בונדסליגה', england: 'פרמייר ליג', westham: 'ווסטהאם', israel: 'ליגת העל',
  champions: 'ליגת האלופות', europa: 'הליגה האירופית', france: 'ליגה 1', argentina: 'הליגה הארגנטינאית', usa: 'MLS',
  'israel-national': 'הליגה הלאומית', 'uefa-national': 'נבחרות אירופה', 'fifa-national': 'נבחרות העולם', nba: 'NBA'
};
export const pageId = url => createHash('sha256').update(url).digest('hex').slice(0, 12);

// Recaps only: goal clips, sign-up pages and unverified links get no page.
export async function recordPages(pool, sources) {
  const rows = sources.flatMap(({league, videos}) => videos
    .filter(v => !v.goalsOnly && !v.requiresRegistration && !v.availabilityUnverified)
    .flatMap(v => { try { const c = cardData(league, v); return [{id: pageId(c.url), league: league.key, title: c.title, url: c.url, source: c.source, published: c.published}]; } catch { return []; } }));
  if (!rows.length) return 0;
  const {rows: added} = await pool.query(
    `INSERT INTO football_recap_pages (id,league,title,url,source,published)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[]) ON CONFLICT DO NOTHING RETURNING id`,
    [rows.map(r => r.id), rows.map(r => r.league), rows.map(r => r.title), rows.map(r => r.url), rows.map(r => r.source),
     rows.map(r => Number.isFinite(Date.parse(r.published)) ? new Date(r.published).toISOString() : null)]);
  return added.length;
}

// "FC BARCELONA 3 - 2 VILLARREAL CF" → "ברצלונה – ויאריאל" for clubs the
// Champions League table knows, in the names people search with.
const FULL_NAME = {
  'real-madrid': 'ריאל מדריד', psv: 'פ.ס.וו איינדהובן', 'man-city': "מנצ'סטר סיטי", slovan: 'סלובן ברטיסלבה',
  bodo: 'בודו גלימט', lask: 'לאסק לינץ', villa: 'אסטון וילה', aek: 'א.א.ק אתונה', atletico: 'אתלטיקו מדריד',
  bayern: 'באיירן מינכן', slavia: 'סלביה פראג', sporting: 'ספורטינג ליסבון', 'man-utd': "מנצ'סטר יונייטד",
  brugge: "קלאב ברוז'", shakhtar: 'שחטאר דונייצק', fenerbahce: "פנרבחצ'ה", dortmund: 'בורוסיה דורטמונד'
};
export function hebrewMatch(title) {
  const keys = [...new Set([...teamsIn(title, true), ...teamsIn(title, false)])];
  if (keys.length !== 2) return null;
  const he = k => FULL_NAME[k] || UCL_TEAMS.find(t => t.key === k)?.he?.[0];
  // Home side first: the club named first in the title.
  const lower = title.toLowerCase(), at = k => Math.min(...UCL_TEAMS.find(t => t.key === k).he.concat(UCL_TEAMS.find(t => t.key === k).latin)
    .map(n => lower.indexOf(n.toLowerCase())).filter(i => i >= 0), Infinity);
  return keys.every(he) ? keys.sort((a, b) => at(a) - at(b)).map(he).join(' – ') : null;
}
