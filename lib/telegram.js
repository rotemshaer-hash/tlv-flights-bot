export class TelegramError extends Error {
 constructor(code, retryAfter) { super(`telegram_${code}`); this.code=code; this.retryAfter=retryAfter; }
}
export async function sendMessage(token, chatId, text, extra = {}) {
 const res=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{
  method:'POST',headers:{'content-type':'application/json'},
  signal:AbortSignal.timeout(8000),
  body:JSON.stringify({chat_id:chatId,text,disable_web_page_preview:true,...extra}),
 });
 let data; try { data=await res.json(); } catch { throw new TelegramError(0); }
 if(!res.ok || data.ok === false) throw new TelegramError(data.error_code || res.status,data.parameters?.retry_after);
 return data;
}
