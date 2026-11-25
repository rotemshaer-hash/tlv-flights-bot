const HOUR = 3600000;

// A source that came back empty is skipped until an hour has passed.
export async function quietSource(pool, channel, key, now = Date.now()) {
  const {rows} = await pool.query(
    'SELECT created_at FROM football_channel_events WHERE channel=$1 AND key=$2', [channel, 'quiet:' + key]);
  return rows.length > 0 && Date.parse(new Date(rows[0].created_at).toISOString()) > now - HOUR;
}

// Only a fresh empty result starts the hour; finding highlights clears it.
export async function markQuiet(pool, channel, key, empty) {
  if (!empty) return pool.query('DELETE FROM football_channel_events WHERE channel=$1 AND key=$2', [channel, 'quiet:' + key]);
  return pool.query(`INSERT INTO football_channel_events (channel,key) VALUES ($1,$2)
    ON CONFLICT (channel,key) DO UPDATE SET created_at=now()
    WHERE football_channel_events.created_at < now() - interval '1 hour'`, [channel, 'quiet:' + key]);
}
