import { buildComparisonLinks } from '../../lib/links.js';
import { envValue } from '../../lib/env.js';
import { authorizeOwner } from '../../lib/private-auth.js';
import { getPrivateRepository } from '../../lib/private-db.js';
import { validateTemplate, criteriaLabel } from '../../lib/template.js';
import { getMonitorRepository } from '../../lib/monitor-db.js';
export function createTemplateHandler({getRepo=getMonitorRepository,getOwnerRepo=getPrivateRepository,env=envValue}={}){return async(req)=>{
 const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
 if(!['POST','GET'].includes(req.method))return json({error:'Method not allowed'},405);
 let chatId;
 try{const owner=await getOwnerRepo().getOwner();chatId=authorizeOwner(req,owner,{token:env('TELEGRAM_BOT_TOKEN'),secret:env('WEBHOOK_SECRET'),siteUrl:env('URL')}).id;}catch{return json({error:'הגישה מוגבלת לבעל האתר. יש להיכנס מחדש.'},401);}
 if(env('CONTEXT')&&env('CONTEXT')!=='production')return json({error:'הפעלת מעקבים זמינה רק באתר הקבוע של הבוט.'},403);
 try{
  const repo=getRepo();
  if(req.method==='GET'){
   const watchId=new URL(req.url).searchParams.get('watch');
   if(watchId){const results=await repo.resultsForWatch(chatId,watchId);const externalResults=await repo.freeSourcesForWatch(chatId,watchId);return json({results:results.map(row=>({...row,comparisons:buildComparisonLinks(row.query)})),externalResults});}
   const watches=await repo.listWatches(chatId);
   return json({watches:watches.map(w=>({id:w.id,label:criteriaLabel(w.criteria),active:w.active,onceOnly:w.once_only,total:w.total,scanned:w.scanned,failures:w.failures,expiredUnscanned:w.expired_unscanned,expired:new Date(w.expires_at)<new Date(),expiresAt:w.expires_at}))});
  }
  const raw=await req.text();if(raw.length>20000)return json({error:'בקשה גדולה מדי'},413);
  let body;try{body=JSON.parse(raw);}catch{return json({error:'בקשה לא תקינה'},400);}
  if(body.action==='pause'||body.action==='resume'){await repo.setActive(chatId,String(body.id),body.action==='resume');return json({ok:true});}
  if(body.action==='delete'){await repo.removeWatch(chatId,String(body.id));return json({ok:true});}
  if(body.action!=='create')return json({error:'פעולה לא מוכרת'},400);
  let criteria;try{criteria=validateTemplate(body.criteria);}catch(e){return json({error:e.message},400);}
  const onceOnly=body.onceOnly===true;
  const created=await repo.createWatch(chatId,criteria,onceOnly);
  return json({ok:true,...created,message:onceOnly?'החיפוש נוסף לתור הסריקה. תוצאות מתאימות יישלחו בטלגרם.':'המעקב הופעל. התראות יישלחו בטלגרם לפי ההגדרות.',label:criteriaLabel(criteria)});
 }catch(e){
  if(e.message?.includes('עד 10 מעקבים'))return json({error:e.message},400);
  console.error('Monitor API unavailable');
  return json({error:'מערכת המעקב אינה זמינה כרגע. יש לבדוק את חיבור מסד הנתונים והפריסה ב־Netlify.'},503);
 }
};}
export default createTemplateHandler();
