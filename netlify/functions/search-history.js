import {getSearchHistoryRepository,historySnapshot} from '../../lib/search-history.js';
import {getPrivateRepository} from '../../lib/private-db.js';
import {authorizeOwner} from '../../lib/private-auth.js';
import {envValue} from '../../lib/env.js';
import {todayInIsrael} from '../../lib/dateparse.js';
export function createHistoryHandler({getRepo=getSearchHistoryRepository,getOwnerRepo=getPrivateRepository,env=envValue,today=todayInIsrael}={}){return async req=>{
 const json=(d,status=200)=>Response.json(d,{status,headers:{'cache-control':'private, no-store'}});
 if(!['GET','POST'].includes(req.method))return json({error:'Method not allowed'},405);
 let ownerId;try{ownerId=authorizeOwner(req,await getOwnerRepo().getOwner(),{secret:env('WEBHOOK_SECRET'),token:env('TELEGRAM_BOT_TOKEN'),siteUrl:env('URL')}).id;}catch{return json({error:'נדרשת כניסה לאתר הפרטי.'},401);}
 if(env('CONTEXT')!=='production')return json({error:'ההיסטוריה זמינה באתר הקבוע בלבד.'},403);
 try{if(req.method==='GET')return json({searches:await getRepo().list(ownerId)});
  const raw=await req.text();if(raw.length>1000000)return json({error:'תוצאות גדולות מדי לשמירה.'},413);
  let data;try{data=historySnapshot(JSON.parse(raw),today());}catch{return json({error:'לא ניתן לשמור חיפוש לא תקין.'},400);}
  await getRepo().save(ownerId,data);return json({ok:true,id:data.id});
 }catch{return json({error:'לא ניתן לגשת להיסטוריית החיפושים כרגע.'},503);}
};}
export default createHistoryHandler();
export const config={rateLimit:{action:'rate_limit',aggregateBy:'domain',windowLimit:60,windowSize:300}};
