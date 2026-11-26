import { renderCard } from './match-card.js';
export class TelegramError extends Error {
 constructor(code, retryAfter) { super(`telegram_${code}`); this.code=code; this.retryAfter=retryAfter; }
}
export async function sendMessage(token, chatId, text, extra = {}) {
 const {card,...options}=extra;
 let body,headers,method='sendMessage';
 if(card){
   method='sendPhoto';
   body=new FormData();
   body.set('chat_id',String(chatId));
   body.set('caption',text.slice(0,1024));
   body.set('photo',new Blob([renderCard(card)],{type:'image/png'}),'match.png');
   if(options.reply_markup)body.set('reply_markup',JSON.stringify(options.reply_markup));
 }else{
   headers={'content-type':'application/json'};
   // A message that asks for a link preview gets one; every other message has none.
   body=JSON.stringify({chat_id:chatId,text,...(options.link_preview_options?{}:{disable_web_page_preview:true}),...options});
 }
 const res=await fetch(`https://api.telegram.org/bot${token}/${method}`,{
  method:'POST',headers,signal:AbortSignal.timeout(8000),body,
 });
 let data; try { data=await res.json(); } catch { throw new TelegramError(0); }
 if(!res.ok || data.ok === false) throw new TelegramError(data.error_code || res.status,data.parameters?.retry_after);
 return data;
}
