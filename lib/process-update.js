import { transaction, enqueue } from './database.js';
import { publicReply } from './public-bot.js';
export async function processUpdate(pool,update,env,deps={}) {
 const updateId=env.NEXT_BOT_ACTIVE ? -BigInt(update.update_id)-1n : update.update_id;
 return transaction(pool,async c=>{
  const {rows:claimed}=await c.query('INSERT INTO football_updates (update_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING update_id',[String(updateId)]);
  if(!claimed.length)return {duplicate:true};
  const id=update.message.chat.id;
  await c.query('INSERT INTO football_users (chat_id) VALUES ($1) ON CONFLICT DO NOTHING',[id]);
  const {rows}=await c.query('SELECT * FROM football_users WHERE chat_id=$1 FOR UPDATE',[id]);
  const command=update.message.text.trim().split(/\s+/)[0].split('@')[0].toLowerCase();
  if(rows[0].suspended && !['/stop','/delete','/delete_confirm','/privacy','/mydata'].includes(command))return {suspended:true};
  const {rows:rate}=await c.query(`INSERT INTO football_rate_limits (chat_id) VALUES ($1)
    ON CONFLICT (chat_id) DO UPDATE SET
    requests=CASE WHEN football_rate_limits.window_start < now()-interval '1 minute' THEN 1 ELSE football_rate_limits.requests+1 END,
    window_start=CASE WHEN football_rate_limits.window_start < now()-interval '1 minute' THEN now() ELSE football_rate_limits.window_start END RETURNING requests`,[id]);
  // Always allow opt-out and erasure, even at the rate limit.
  if(rate[0].requests>12 && !['/stop','/delete','/delete_confirm'].includes(command) && update.message.text.trim()!=='🔕 עצור התראות') {
   if(rate[0].requests===13)await enqueue(c,id,`update:${updateId}:rate`,{text:'Too many requests. Please try again in one minute.'});
   return {limited:true};
  }
  const result=await publicReply(update,rows[0],env,deps);
  if(result.remove) {
   await c.query('DELETE FROM football_users WHERE chat_id=$1',[id]);
   // No outbox recreation after erasure. The confirmation is best-effort only.
   return {deleted:true,confirmation:result.replies[0]};
  }
  const u=result.user;
  await c.query('UPDATE football_users SET leagues=$2,teams=$3,alerts=$4,subscribed_at=$5,blocked=false,updated_at=now() WHERE chat_id=$1',[id,JSON.stringify(u.leagues),JSON.stringify(u.teams),u.alerts,u.subscribed_at]);
  if(!u.alerts)await c.query("DELETE FROM football_outbox WHERE chat_id=$1 AND kind='alert' AND status='pending'",[id]);
  for(const [i,payload] of result.replies.entries())await enqueue(c,id,`update:${updateId}:${i}`,payload);
  return {queued:result.replies.length};
 });
}
