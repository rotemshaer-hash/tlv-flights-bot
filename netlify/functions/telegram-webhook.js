import { activeBotEnv } from '../../lib/next-bot.js';
import { runtimeEnv } from '../../lib/runtime-env.js';
import { sameSecret, limitedJson, privateMessage, json, deliveryEnabled } from '../../lib/security.js';
import { getPool } from '../../lib/database.js';
import { processUpdate } from '../../lib/process-update.js';
import { drain } from '../../lib/delivery.js';
import { sendMessage } from '../../lib/telegram.js';
export function createWebhook({pool=getPool,process=processUpdate,dispatch=drain,send=sendMessage,env=runtimeEnv}={}) {
 return async (req,context)=>{
  if(req.method!=='POST')return json({error:'method_not_allowed'},405);
  const original=env(context);
  const config=activeBotEnv(original);
  const isNext=new URL(req.url).searchParams.get('bot')==='next';
  if(config.NEXT_BOT_ACTIVE && !isNext && sameSecret(req.headers.get('x-telegram-bot-api-secret-token'),original.WEBHOOK_SECRET))return json({ok:true,ignored:true});
  if(isNext!==!!config.NEXT_BOT_ACTIVE)return json({error:'forbidden'},403);
  if(!config.TELEGRAM_BOT_TOKEN || !sameSecret(req.headers.get('x-telegram-bot-api-secret-token'),config.WEBHOOK_SECRET))return json({error:'forbidden'},403);
  if(!deliveryEnabled(config))return json({error:'delivery_disabled'},503);
  let update; try {update=await limitedJson(req);} catch(e){return json({error:'invalid_body'},e.message==='body_too_large'?413:400);}
  if(!privateMessage(update))return json({ok:true,ignored:true});
  try {
   const db=await pool();
   const result=await process(db,update,config);
   // Reply delivery is durable and independently retried by the worker.
   try {
    if(result.deleted)await send(config.TELEGRAM_BOT_TOKEN,update.message.chat.id,result.confirmation.text);
    else await dispatch(db,config,{chatId:update.message.chat.id,limit:60,deadline:Date.now()+45000});
   } catch { console.error('reply_dispatch_failed'); }
   return json({ok:true});
  } catch {console.error('update_transaction_failed');return json({error:'temporarily_unavailable'},503);}
 };
}
export default createWebhook();
