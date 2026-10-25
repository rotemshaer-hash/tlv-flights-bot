import { randomBytes } from 'node:crypto';
import { getPrivateRepository } from '../../lib/private-db.js';
import { envValue } from '../../lib/env.js';
import { hashPassword,checkPassword,issueSession,readSession,cookie,secretEqual,sameOrigin,authorizeOwner } from '../../lib/private-auth.js';
export function createAuthHandler({getRepo=getPrivateRepository,env=envValue}={}){return async(req,context={})=>{
 const json=(v,status=200,headers={})=>Response.json(v,{status,headers:{'cache-control':'no-store',...headers}});
 if(!['GET','POST'].includes(req.method))return json({error:'Method not allowed'},405);
 if(env('CONTEXT')&&env('CONTEXT')!=='production')return json({error:'הכניסה הפרטית זמינה רק בכתובת הייצור.'},403);
 const secret=env('WEBHOOK_SECRET');if(!secret||secret.length<32)return json({error:'יש להגדיר ב־Netlify ערך WEBHOOK_SECRET אקראי באורך 32 תווים לפחות, ולרשום מחדש את חיבור הבוט.'},503);
 try{
  const repo=getRepo(),owner=await repo.getOwner();
  if(req.method==='GET'){
   const session=readSession(req,owner,secret);
   return json({authenticated:Boolean(session),csrf:session?.csrf??null,configured:Boolean(owner),paired:Boolean(owner?.owner_id)});
  }
  if(!sameOrigin(req,env('URL')))return json({error:'בקשה לא מורשית.'},403);
  const raw=await req.text();if(raw.length>4000)return json({error:'בקשה גדולה מדי.'},413);
  let body;try{body=JSON.parse(raw);}catch{return json({error:'בקשה לא תקינה.'},400);}
  const ip=context.ip??'unknown';
  if(body.action==='setup'){
   if(!secretEqual(body.adminSecret,secret))return json({error:'קוד ההגדרה שגוי.'},403);
   let passwordHash;try{passwordHash=await hashPassword(body.password);}catch(e){return json({error:e.message},400);}
   const pairCode=randomBytes(16).toString('hex');
   const configured=await repo.configure(passwordHash,pairCode);
   return json({ok:true,paired:Boolean(configured.owner_id),pairCode:configured.owner_id?null:pairCode,
    message:configured.owner_id?'הסיסמה עודכנה. חיבור הטלגרם הקיים נשמר.':'הסיסמה נשמרה. שלח לבוט את פקודת החיבור המוצגת. הקוד תקף לעשר דקות.'});
  }
  if(body.action==='logout'){
   try{authorizeOwner(req,owner,{secret,token:env('TELEGRAM_BOT_TOKEN'),siteUrl:env('URL')});}catch{return json({error:'נדרשת כניסה.'},401);}
   await repo.revoke();return json({ok:true},200,{'set-cookie':cookie('',true)});
  }
  if(!['login','telegram'].includes(body.action))return json({error:'פעולה לא מוכרת.'},400);
  if(!await repo.attempt('login:'+ip))return json({error:'יותר מדי ניסיונות כניסה. נסה שוב בעוד רבע שעה.'},429);
  if(!owner?.owner_id)return json({error:'יש להשלים הגדרה וחיבור טלגרם לפני הכניסה.'},409);
  let allowed=false;
  if(body.action==='telegram'){
   try{authorizeOwner(req,owner,{secret,token:env('TELEGRAM_BOT_TOKEN'),siteUrl:env('URL')});allowed=true;}catch{}
  }else allowed=await checkPassword(body.password,owner.password_hash);
  if(!allowed)return json({error:'פרטי הכניסה אינם תקינים.'},401);
  await repo.clearAttempts('login:'+ip);
  const session=issueSession(owner,secret);
  return json({ok:true,csrf:session.payload.csrf},200,{'set-cookie':cookie(session.value)});
 }catch(error){console.error('Private authentication unavailable',{name:error?.name,code:error?.code});return json({error:'הכניסה אינה זמינה. יש לבדוק את מסד הנתונים והפריסה.'},503);}
};}
export default createAuthHandler();
export const config={rateLimit:{action:'rate_limit',aggregateBy:'ip',windowSize:300,windowLimit:30}};
