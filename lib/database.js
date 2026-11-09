let pool;
export async function getPool() {
  if (!pool) { const { getDatabase } = await import('@netlify/database'); pool = getDatabase().pool; }
  return pool;
}
export async function transaction(pool, work) {
 const client = await pool.connect();
 try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
 catch (error) { await client.query('ROLLBACK'); throw error; }
 finally { client.release(); }
}
export async function enqueue(client, userId, key, payload, kind = 'reply') {
 await client.query(`INSERT INTO football_outbox (chat_id,dedupe_key,payload,kind) VALUES ($1,$2,$3,$4) ON CONFLICT (dedupe_key) DO NOTHING`, [userId,key,JSON.stringify(payload),kind]);
}
