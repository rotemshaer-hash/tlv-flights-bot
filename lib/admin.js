import { transaction } from './database.js';
export async function manageUser(pool,{chatId,action}) {
 if(!Number.isSafeInteger(chatId)||chatId<=0||!['suspend','resume'].includes(action))throw new Error('invalid_action');
 return transaction(pool,async c=>{
  const {rows}=await c.query('SELECT chat_id FROM football_users WHERE chat_id=$1 FOR UPDATE',[chatId]);
  if(!rows.length)return false;
  await c.query('UPDATE football_users SET suspended=$2,alerts=false,updated_at=now() WHERE chat_id=$1',[chatId,action==='suspend']);
  await c.query("DELETE FROM football_outbox WHERE chat_id=$1 AND status='pending'",[chatId]);
  return true;
 });
}
