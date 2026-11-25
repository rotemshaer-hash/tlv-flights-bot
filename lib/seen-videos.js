import { createHash } from 'node:crypto';

const KEEP = 10 * 24 * 60 * 60 * 1000;
const hash = s => createHash('sha256').update(s).digest('hex');

// Some sources only ever show their newest few recaps: Sport 5's league pages
// list three, and the NBA's 15-item feed is crowded out by clips on a busy
// night. The 5-minute notification job and every other caller record what
// they see; readers get everything seen recently.
export async function rememberAndRecall(pool, league, videos, now = Date.now()) {
  if (videos.length) await pool.query(
    `INSERT INTO football_seen_videos (league,url,title,first_seen,published)
     SELECT $1, u, t, to_timestamp((($4::bigint) - ord + 1) / 1000.0), p
     FROM unnest($2::text[], $3::text[], $5::timestamptz[]) WITH ORDINALITY AS x(u,t,p,ord)
     ON CONFLICT DO NOTHING`,
    [league, videos.map(v => v.url), videos.map(v => v.title), now,
     videos.map(v => (Number.isFinite(Date.parse(v.published)) ? new Date(v.published).toISOString() : null))]);
  await pool.query('DELETE FROM football_seen_videos WHERE first_seen < $1', [new Date(now - 3 * KEEP)]);
  const {rows} = await pool.query(
    `SELECT url, title, published, first_seen FROM football_seen_videos WHERE league=$1 AND first_seen >= $2
     ORDER BY COALESCE(published, first_seen) DESC, first_seen DESC LIMIT 30`, [league, new Date(now - KEEP)]);
  // Only the source's own date is passed on; first sight isn't a publish date.
  // firstSeen only orders undated entries; it is never shown as a date.
  return rows.map(r => ({id: hash(r.url), url: r.url, title: r.title, published: r.published ? new Date(r.published).toISOString() : null,
    firstSeen: new Date(r.first_seen).toISOString()}));
}
