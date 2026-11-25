import { getPool } from '../../lib/database.js';
import { LEAGUES } from '../../lib/leagues.js';
import { SITE, CHANNEL_URL, BOT_URL, HEBREW_LEAGUE, hebrewMatch } from '../../lib/recap-pages.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const dateFormat = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', year: 'numeric'});
const when = r => r.published || r.created_at;
const leagueName = key => HEBREW_LEAGUE[key] || key;
const headers = (type = 'text/html; charset=utf-8') => ({'content-type': type, 'cache-control': 'public, max-age=300',
  'netlify-cdn-cache-control': 'public, s-maxage=600, stale-while-revalidate=86400'});

function layout({title, description, path, body, noindex = false}) {
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${SITE}${esc(path)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}<meta property="og:type" content="website"><meta property="og:url" content="${SITE}${esc(path)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${SITE}/rs-live-football.jpg">
<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/highlights.css"></head><body>
<header class="wrap"><a class="brand" href="/">◉ RS Highlights</a><nav><a href="/highlights">כל התקצירים</a><a href="${CHANNEL_URL}">הערוץ בטלגרם</a></nav></header>
<main class="wrap recaps">${body}
<aside class="join"><h2>רוצים כל תקציר ברגע שהוא עולה?</h2><p>הערוץ בטלגרם מפרסם את התקצירים הרשמיים מכל הליגות, בחינם ובלי הרשמה.</p>
<a class="button primary" href="${CHANNEL_URL}">📢 הצטרפו לערוץ התקצירים</a> <a class="button" href="${BOT_URL}">⚽ פתחו את הבוט</a></aside></main>
<footer class="wrap"><strong>RS Highlights</strong><span>שירות עצמאי. הסרטונים שייכים למפרסמים הרשמיים; האתר מקשר אליהם בלבד.</span><a href="/privacy.html">Privacy</a></footer></body></html>`;
}

// Mixed Hebrew and Latin text reads in order only when each part is isolated.
const item = r => { const match = hebrewMatch(r.title);
  return `<li><a href="/highlights/r/${esc(r.id)}"><bdi>${esc(match || r.title)}</bdi></a>${match ? `<bdi class="original">${esc(r.title)}</bdi>` : ''}
<span>${esc(leagueName(r.league))}${when(r) ? ' · ' + dateFormat.format(new Date(when(r))) : ''}</span></li>`; };
const leagueLinks = () => `<nav class="league-links" aria-label="ליגות">${LEAGUES.map(l => `<a href="/highlights/${l.key}">${esc(leagueName(l.key))}</a>`).join('')}</nav>`;

async function hub(pool) {
  const {rows} = await pool.query('SELECT * FROM football_recap_pages ORDER BY COALESCE(published, created_at) DESC LIMIT 60');
  return layout({title: 'תקצירים מכל הליגות | ליגת האלופות, ליגת העל, פרמייר ליג ו-NBA | RS Highlights', path: '/highlights',
    description: 'כל תקצירי המשחקים האחרונים מהמקורות הרשמיים: ליגת האלופות, ליגת העל, פרמייר ליג, לה ליגה, סרייה A, בונדסליגה ו-NBA.',
    body: `<h1>תקצירי המשחקים האחרונים</h1><p class="lead">התקצירים הרשמיים מכל הליגות, במקום אחד. לחצו על משחק כדי לצפות במקור.</p>${leagueLinks()}<ul class="recap-list">${rows.map(item).join('')}</ul>`});
}

async function leaguePage(pool, league) {
  const {rows} = await pool.query('SELECT * FROM football_recap_pages WHERE league=$1 ORDER BY COALESCE(published, created_at) DESC LIMIT 100', [league.key]);
  const name = leagueName(league.key);
  return layout({title: `תקצירי ${name} | כל המשחקים האחרונים | RS Highlights`, path: `/highlights/${league.key}`,
    description: `כל תקצירי ${name} מהמקור הרשמי (${league.source}). צפו בתקציר של כל משחק, וקבלו את התקצירים הבאים ישר לטלגרם.`,
    body: `<p class="crumbs"><a href="/highlights">כל התקצירים</a> › ${esc(name)}</p><h1>תקצירי ${esc(name)}</h1>${leagueLinks()}
<ul class="recap-list">${rows.map(item).join('') || '<li>עוד אין תקצירים בליגה הזו. הם יופיעו כאן אחרי המשחק הבא.</li>'}</ul>`});
}

async function recapPage(pool, id) {
  const {rows: [r]} = await pool.query('SELECT * FROM football_recap_pages WHERE id=$1', [id]);
  if (!r) return null;
  const {rows: more} = await pool.query('SELECT * FROM football_recap_pages WHERE league=$1 AND id<>$2 ORDER BY COALESCE(published, created_at) DESC LIMIT 10', [r.league, r.id]);
  const name = leagueName(r.league), match = hebrewMatch(r.title), date = when(r) ? dateFormat.format(new Date(when(r))) : '';
  const heading = match ? `תקציר ${match}` : `תקציר: ${r.title}`, headingHtml = match ? esc(heading) : `תקציר: <bdi>${esc(r.title)}</bdi>`;
  return layout({title: `${heading} | ${name}${date ? ' ' + date : ''} | RS Highlights`, path: `/highlights/r/${r.id}`,
    description: `צפו בתקציר ${match || r.title} (${name}${date ? ', ' + date : ''}) מהמקור הרשמי: ${r.source}. כל התקצירים של ${name} בערוץ הטלגרם.`,
    body: `<p class="crumbs"><a href="/highlights">כל התקצירים</a> › <a href="/highlights/${esc(r.league)}">${esc(name)}</a></p>
<article class="recap"><h1>${headingHtml}</h1>${match ? `<p class="original"><bdi>${esc(r.title)}</bdi></p>` : ''}
<p class="meta">${esc(name)}${date ? ' · ' + date : ''} · מקור: ${esc(r.source)}</p>
<a class="button primary watch" href="${esc(r.url)}" rel="nofollow noopener" target="_blank">▶ לצפייה בתקציר הרשמי</a></article>
<h2>עוד תקצירים מ${esc(name)}</h2><ul class="recap-list">${more.map(item).join('')}</ul>`});
}

async function sitemap(pool) {
  const {rows} = await pool.query('SELECT id, COALESCE(published, created_at) AS t FROM football_recap_pages ORDER BY created_at DESC LIMIT 5000');
  const urls = [['/', null], ['/highlights', null], ...LEAGUES.map(l => [`/highlights/${l.key}`, null]), ...rows.map(r => [`/highlights/r/${r.id}`, r.t])];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(([p, t]) =>
    `<url><loc>${SITE}${p}</loc>${t ? `<lastmod>${new Date(t).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`).join('')}</urlset>`;
}

export function createSite({pool = getPool} = {}) {
  return async request => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('', {status: 405});
    const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
    try {
      const db = await pool();
      if (path === '/sitemap.xml') return new Response(await sitemap(db), {headers: headers('application/xml; charset=utf-8')});
      if (path === '/highlights') return new Response(await hub(db), {headers: headers()});
      const league = LEAGUES.find(l => path === `/highlights/${l.key}`);
      if (league) return new Response(await leaguePage(db, league), {headers: headers()});
      const id = /^\/highlights\/r\/([0-9a-f]{12})$/.exec(path)?.[1];
      const page = id && await recapPage(db, id);
      if (page) return new Response(page, {headers: headers()});
    } catch {
      return new Response(layout({title: 'RS Highlights', description: 'תקצירים מכל הליגות', path: '/highlights', noindex: true,
        body: '<h1>העמוד לא זמין כרגע</h1><p>נסו שוב בעוד רגע.</p>'}), {status: 503, headers: {'content-type': 'text/html; charset=utf-8', 'retry-after': '60'}});
    }
    return new Response(layout({title: 'העמוד לא נמצא | RS Highlights', description: 'תקצירים מכל הליגות', path: '/highlights', noindex: true,
      body: '<h1>העמוד לא נמצא</h1><p><a href="/highlights">לכל התקצירים</a></p>'}), {status: 404, headers: {'content-type': 'text/html; charset=utf-8'}});
  };
}

export default createSite();
export const config = {path: ['/highlights', '/highlights/*', '/sitemap.xml']};
