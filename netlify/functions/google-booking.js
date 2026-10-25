import {authorizeOwner} from '../../lib/private-auth.js';
import {getPrivateRepository} from '../../lib/private-db.js';
import {getGoogleRepository} from '../../lib/google-db.js';
import {envValue} from '../../lib/env.js';
export function createGoogleBooking({getOwnerRepo=getPrivateRepository,getRepo=getGoogleRepository,env=envValue}={}){return async req=>{
 const headers={'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action https:; frame-ancestors 'none'; base-uri 'none'"};
 const fail=(message,status)=>new Response(message,{status,headers});if(req.method!=='GET')return fail('Method not allowed',405);
 if(env('CONTEXT')!=='production')return fail('זמין באתר הקבוע בלבד.',403);
 let id;try{id=authorizeOwner(req,await getOwnerRepo().getOwner(),{secret:env('WEBHOOK_SECRET'),token:env('TELEGRAM_BOT_TOKEN'),siteUrl:env('URL')}).id;}catch{return fail('נדרשת כניסה לאתר הפרטי.',401);}
 const key=new URL(req.url).searchParams.get('id');if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(key??''))return fail('קישור לא תקין.',400);
 try{const p=await getRepo().getCheckout(key,id);if(!p)return fail('תוקף ההצעה חלף. חזור לאתר ובצע חיפוש חדש.',410);
  if(p.url!=='https://www.google.com/travel/clk/f'||!Array.isArray(p.fields)||p.fields.length>20)return fail('קישור לא תקין.',400);
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return new Response(`<!doctype html><html lang="he" dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1"><title>מעבר להצעה</title><style>body{font:16px Arial;background:#f1f6f7;color:#163b48;padding:24px;line-height:1.7}main{max-width:440px;background:white;padding:24px;border-radius:16px;margin:20px auto}button{background:#0b6e74;color:white;padding:14px;border:0;border-radius:8px;font-size:16px;width:100%}a{color:#0b6e74}</style><main><h2>המשך להצעה אצל ${esc(p.seller)}</h2><p>מחיר שנצפה: $${esc(Number(p.totalUsd).toFixed(2))} לכל ${esc(p.passengers)} הנוסעים.</p><p>גוגל תעביר אותך לאתר המוכר. לפני תשלום בדוק שוב את המחיר, התאריכים, הנוסעים והטרולי. הלחיצה אינה מבצעת רכישה.</p><form method="post" action="https://www.google.com/travel/clk/f">${p.fields.map(([k,v])=>`<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('')}<button>המשך ל־${esc(p.seller)}</button></form><p><a href="/">חזרה לחיפוש</a></p></main></html>`,{headers:{...headers,'content-type':'text/html; charset=utf-8'}});
 }catch{return fail('הקישור אינו זמין כרגע. נסה לחפש מחדש.',503);}
};}
export default createGoogleBooking();
