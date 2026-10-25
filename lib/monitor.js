import { getMonitorRepository } from './monitor-db.js';
import { searchKiwi,kiwiBookingUrl } from './kiwi.js';
import { getUsdToIls } from './fx.js';
import { selectOffers, providerPayload } from './offers.js';
import { sendMessage } from './telegram.js';
import { alertDecision, inQuietHours, israelDayStart } from './alert-policy.js';
import { buildComparisonLinks } from './links.js';
export async function runMonitor({repo=getMonitorRepository(),search=searchKiwi,fx=getUsdToIls,send=sendMessage,token,interval=10,collectSources=null,now=new Date()}={}) {
 if(!token)throw Error('Missing Telegram configuration');
 const task=await repo.claimTask(interval,now);
 let status='idle',rate=null;
 if(task){
  if(collectSources){try{await collectSources(repo,task,{now});}catch{/* Independent comparison must not block the primary provider. */}}
  try {
   const result=await search({...task.query,background:true});
   let offers;
   if(result?.source==='Kiwi'){
    if(!['ok','no-matches'].includes(result.status)||!Array.isArray(result.offers))throw Error('Kiwi did not return usable search data');
    offers=result.offers.filter(o=>o.totalUsd>0&&kiwiBookingUrl(o.checkoutUrl)&&Date.parse(o.expiresAt)>now.getTime());
   }else{
    const payload=providerPayload(result);if(result?.isError||!payload||payload.error||payload.mode==='test'||!Array.isArray(payload.offers))throw Error('Provider did not return production data');
    offers=selectOffers(result,{...task.query,budget:0,strictBag:task.query.needsBag},null,now.getTime()).filter(o=>o.totalUsd!==null&&kiwiBookingUrl(o.checkoutUrl));
   }
   offers.sort((a,b)=>a.totalUsd-b.totalUsd);
   const best=offers[0];
   if(best){
    const history=await repo.history(task.id,now,best.source??null);
    try{rate=await fx();}catch{/* No false ILS budget comparisons. */}
    for(const watch of await repo.watchesForTask(task.id,now)){
     if(inQuietHours(watch.criteria,now))continue;
     let last=await repo.lastAlert(watch.id,task.id);if(best.source==='Kiwi'&&last&&!last.buttons?.some(row=>row.some(b=>kiwiBookingUrl(b.url))))last=null;
     const decision=alertDecision({criteria:watch.criteria,offer:best,history,last,rate,now,onceOnly:watch.once_only});
     if(!decision)continue;
     const {text,buttons}=alertMessage(task,best,watch.criteria,decision,rate,now);
     await repo.queueAlert(watch,task,decision.kind,best,text,buttons,now);
    }
    await repo.observe(task.id,{...best,totalIls:rate?best.totalUsd*rate:null},now);
   }
   await repo.finishTask(task.id,null,now);status=best?'observed':'no-matches';
  }catch{await repo.finishTask(task.id,'Provider or scan failed; retry later',now);status='retry';}
 }
 let delivered=0;
 // Send only fresh queued quotes; quiet-hour discoveries are recorded, not replayed stale.
 for(const watch of await repo.activeWatches()){
  if(delivered>=10)break;
  if(inQuietHours(watch.criteria,now))continue;
  const alert=await repo.claimAlert(watch.id,watch.criteria.dailyLimit,israelDayStart(now),now);
  if(!alert)continue;
  if(!alert.buttons.some(row=>row.some(b=>kiwiBookingUrl(b.url)))){await repo.discardAlert(alert.id);continue;}
  try{await send(token,alert.chat_id,alert.text_body,{reply_markup:{inline_keyboard:alert.buttons.map(row=>row.filter(button=>{try{return !/(^|\.)rift\.co$/i.test(new URL(button.url).hostname);}catch{return false;}})).filter(row=>row.length)}});await repo.sentAlert(alert.id,true,now);delivered++;}
  catch{await repo.sentAlert(alert.id,false,now);}
 }
 await repo.cleanup(now);
 return {status,delivered};
}
function alertMessage(task,offer,c,decision,rate,now){
 const q=task.query,price=`$${offer.totalUsd.toFixed(2)}${rate?` ≈ ₪${Math.round(offer.totalUsd*rate)}`:''}`;
 const heading=decision.kind==='rare'?`🔥 מחיר נמוך ב־${decision.discount}% מחציון התצפיות ההיסטוריות`:
 decision.kind==='budget'?'🎯 נמצאה טיסה במסגרת התקציב':decision.kind==='drop'?'📉 ירידת מחיר של לפחות 10%':'✈️ נמצאה טיסה המתאימה לחיפוש';
 const baseline=decision.baseline?`\nההשוואה: חציון $${decision.baseline.median.toFixed(2)}, מתוך ${decision.baseline.days} ימי תצפית לאותו מסלול, תאריכים והרכב. מקור אחד בלבד; זה אינו מחיר השוק כולו.`:'';
 const text=`${heading}\nTLV → ${q.destination}\n${q.date} → ${q.returnDate||'כיוון אחד'}\n${q.passengers} נוסעים · ${offer.airline}\nמקור ההצעה: ${offer.source??'לא נמסר'}\nמחיר כולל לפי הבקשה: ${price}\n${offer.itinerary}\nכבודה: ${offer.baggage??('מזוודות רשומות לפי הספק: '+(offer.checkedBags??'לא ידוע'))}${baseline}\nנבדק: ${now.toLocaleString('he-IL',{timeZone:'Asia/Jerusalem'})}\nקישורי ההשוואה פותחים מסלול ותאריכים; יש להתאים בהם נוסעים, ישירות, מחלקה וכבודה.\nהמחיר והזמינות עשויים להשתנות. ההמרה לשקל להמחשה; יש לאמת נוסעים, כבודה ומחיר לפני תשלום.`;
 const comparisons=buildComparisonLinks(q);
 const buttons=[...(offer.checkoutUrl?[[{text:'פתיחת ההצעה אצל הספק',url:offer.checkoutUrl}]]:[]),
  ...comparisons.map(link=>[{text:'השוואה ב־'+link.name,url:link.url}])];
 return {text,buttons};
}
