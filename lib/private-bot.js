import { getPrivateRepository } from './private-db.js';
import { sendMessage } from './telegram.js';
export async function authorizeBotUpdate(update,token,{repo=getPrivateRepository(),send=sendMessage}={}){
 const callback=update.callback_query,msg=callback?.message??update.message;
 const sender=callback?.from??msg?.from;
 if(!msg?.chat||msg.chat.type!=='private'||!sender||String(sender.id)!==String(msg.chat.id))return false;
 const owner=await repo.getOwner();
 if(owner?.owner_id)return String(owner.owner_id)===String(sender.id);
 const pair=String(msg.text??'').trim().match(/^\/pair\s+([a-f0-9]{32})$/i);
 if(!pair)return false;
 if(!await repo.attempt('pair:'+sender.id,new Date(),5))return false;
 if(await repo.pair(sender.id,pair[1].toLowerCase())){
  await send(token,sender.id,'🔒 חשבון הטלגרם שלך חובר לאתר הפרטי. מעכשיו רק לך יש גישה לבוט ולהתראות. אפשר לחזור לאתר ולהיכנס עם הסיסמה שבחרת.');
 }
 return false; // Pairing is handled here, never passed to the flight wizard.
}
