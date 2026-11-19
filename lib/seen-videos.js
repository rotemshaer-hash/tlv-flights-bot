import { createHash } from 'node:crypto';

const KEEP = 10 * 24 * 60 * 60 * 1000;
const hash = s => createHash('sha256').update(s).digest('hex');

// Sport 5's league pages only ever show the three newest recaps, so most of a
// round scrolls off within hours. The 5-minute notification job and every
// other caller record what they see; readers get everything seen recently.
export async function rememberAndRecall(pool, league, videos, now = Date.now()) {
  if (videos.length) await pool.query(
    `INSERT INTO football_seen_videos (league,url,title,first_seen)
     SELECT $1, u, t, to_timestamp((($4::bigint) - ord + 1) / 1000.0)
     FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS x(u,t,ord)
     ON CONFLICT DO NOTHING`,
    [league, videos.map(v => v.url), videos.map(v => v.title), now]);
  await pool.query('DELETE FROM football_seen_videos WHERE first_seen < $1', [new Date(now - 3 * KEEP)]);
  const {rows} = await pool.query(
    `SELECT url, title FROM football_seen_videos WHERE league=$1 AND first_seen >= $2
     ORDER BY first_seen DESC LIMIT 30`, [league, new Date(now - KEEP)]);
  // Pages give no date and first sight isn't one, so these stay undated.
  return rows.map(r => ({id: hash(r.url), url: r.url, title: r.title, published: null}));
}
