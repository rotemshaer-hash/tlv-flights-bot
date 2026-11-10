import { transaction } from './database.js';
import { sendMessage } from './telegram.js';
import { deliveryEnabled } from './security.js';
// Claim before sending. A crash/time-out after claim is ambiguous: never blindly
// retry it, since Telegram sendMessage has no idempotency key.
export async function drain(pool,env,{chatId=null,limit=20,send=sendMessage,deadline=Date.now()+20000}={}) {
 if(!deliveryEnabled(env)) return {disabled:true,sent:0};
 const keyPattern=env.NEXT_BOT_ACTIVE?'update:-%':null;
 let sent=0;
 for(let i=0;i<limit && Date.now()<deadline;i++) {
  const outcome=await transaction(pool,async c=>{
   // Same user lock as /stop and /delete: these commands cannot race a send.
   const {rows:users}=await c.query(`SELECT u.chat_id,u.alerts,u.blocked,u.suspended FROM football_users u
    WHERE ($1::bigint IS NULL OR u.chat_id=$1) AND EXISTS
    (SELECT 1 FROM football_outbox o WHERE o.chat_id=u.chat_id AND o.status='pending' AND o.available_at<=now() AND ($2::text IS NULL OR o.dedupe_key LIKE $2))
    ORDER BY u.chat_id FOR UPDATE SKIP LOCKED LIMIT 1`,[chatId,keyPattern]);
   if(!users.length)return null;
   const u=users[0];
   const {rows}=await c.query(`UPDATE football_outbox SET status='sending',attempts=attempts+1,updated_at=now()
    WHERE id=(SELECT id FROM football_outbox WHERE chat_id=$1 AND status='pending' AND available_at<=now() AND ($2::text IS NULL OR dedupe_key LIKE $2) ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,[u.chat_id,keyPattern]);
   const item=rows[0]; if(!item)return null;
   if(u.blocked || (item.kind==='alert' && (!u.alerts || u.suspended))) {await c.query("UPDATE football_outbox SET status='failed',updated_at=now() WHERE id=$1",[item.id]);return {skip:true};}
   return {item};
  });
  if(!outcome)break;
  if(outcome.skip)continue;
  const item=outcome.item;
  // Re-lock/check after the durable claim; hold through the bounded API call.
  await transaction(pool,async c=>{
   const {rows}=await c.query('SELECT * FROM football_users WHERE chat_id=$1 FOR UPDATE',[item.chat_id]);
   const u=rows[0]; if(!u)return;
   if(u.blocked || (item.kind==='alert'&&(!u.alerts || u.suspended))) {await c.query("UPDATE football_outbox SET status='failed',updated_at=now() WHERE id=$1",[item.id]);return;}
   let status='sent',delay=0;
   try {const {text,...extra}=item.payload; await send(env.TELEGRAM_BOT_TOKEN,item.chat_id,text,extra); sent++;}
   catch(e) {
    if(e.code===403) {await c.query('UPDATE football_users SET blocked=true,alerts=false,updated_at=now() WHERE chat_id=$1',[item.chat_id]);status='failed';}
    else if(e.code===429 && item.attempts<4) {status='pending';delay=Math.min(3600,Math.max(1,Number(e.retryAfter)||60));}
    else status=e.code>=400 && e.code<500?'failed':'uncertain';
   }
   await c.query("UPDATE football_outbox SET status=$2,available_at=now()+($3 * interval '1 second'),updated_at=now() WHERE id=$1",[item.id,status,delay]);
  });
 }
 return {sent};
}
