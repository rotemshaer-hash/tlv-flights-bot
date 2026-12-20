import { createHash } from 'node:crypto';
import { LEAGUES } from './leagues.js';
import { cardData } from './match-card.js';
import { recapTeams } from './match-sources.js';
import { teamsIn } from './ucl-clubs.js';
import { createSite } from '../netlify/functions/site-highlights.js';

const TEAM_LEAGUES = new Set(['israel', 'israel-national']);
const sha = s => createHash('sha256').update(s).digest('hex');
const clubsOf = title => [...new Set([...teamsIn(title, true), ...teamsIn(title, false)])];

// What the Mini App endpoint returned for a league, computed once per run so
// the Cloudflare Worker only hands it out. Each card also carries what the
// bot needs to search it (clubs) and filter it by team (teams) without
// running the matchers itself, which the Worker's free CPU budget can't afford.
export function leagueApi(league, videos) {
  const highlights = videos.flatMap(video => {
    try {
      return [{...cardData(league, video), availabilityUnverified: !!video.availabilityUnverified,
        clubs: clubsOf(video.title), ...(TEAM_LEAGUES.has(league.key) ? {teams: recapTeams(video.title)} : {})}];
    } catch { return []; }
  });
  const teams = TEAM_LEAGUES.has(league.key)
    ? [...new Set(highlights.flatMap(h => h.teams))].sort((a, b) => a.localeCompare(b, 'he')) : undefined;
  return {highlights, ...(teams ? {teams} : {})};
}

// Every key the Worker serves: one per league list and one per site page.
export async function snapshotEntries(pool, sources) {
  const entries = [];
  for (const {league, all, videos, quiet} of sources) {
    // A skipped (quiet) or failed source keeps the list it had.
    if (quiet) continue;
    entries.push({key: `api:${league.key}`, value: JSON.stringify(leagueApi(league, all || videos))});
  }
  const site = createSite({pool: async () => pool});
  const page = async path => {
    const response = await site(new Request('https://site.invalid' + path));
    return response.status === 200 ? response.text() : null;
  };
  const paths = ['/highlights', '/sitemap.xml', ...LEAGUES.map(l => `/highlights/${l.key}`)];
  const {rows} = await pool.query('SELECT id FROM football_recap_pages');
  paths.push(...rows.map(r => `/highlights/r/${r.id}`));
  for (const path of paths) {
    const html = await page(path);
    if (html) entries.push({key: `page:${path}`, value: html});
  }
  return entries;
}

// Only keys whose content changed since the last run are sent: the Worker's
// free plan allows 1,000 storage writes a day.
export async function changedEntries(pool, entries) {
  await pool.query('CREATE TABLE IF NOT EXISTS football_kv_hashes (key TEXT PRIMARY KEY, hash TEXT NOT NULL)');
  const {rows} = await pool.query('SELECT key, hash FROM football_kv_hashes');
  const known = new Map(rows.map(r => [r.key, r.hash]));
  return entries.map(e => ({...e, hash: sha(e.value)})).filter(e => known.get(e.key) !== e.hash);
}
export async function rememberEntries(pool, entries) {
  for (const e of entries) await pool.query(
    'INSERT INTO football_kv_hashes (key, hash) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET hash = EXCLUDED.hash', [e.key, e.hash]);
}
