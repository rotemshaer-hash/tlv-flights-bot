import { getDatabase } from '@netlify/database';
import { randomUUID, createHash } from 'node:crypto';
import { expandTemplate, addDays } from './template.js';
import { israelDayStart } from './alert-policy.js';
import { todayInIsrael } from './dateparse.js';
export class MonitorRepository {
 constructor(pool){this.pool=pool;}
 async transaction(fn){const c=await this.pool.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
 async createWatch(chatId,criteria,onceOnly=false){
  const id=randomUUID(),tasks=expandTemplate(criteria);
  return this.transaction(async c=>{
   await c.query('INSERT INTO flight_chat_guard(chat_id) VALUES($1) ON CONFLICT DO NOTHING',[chatId]);
   await c.query('SELECT chat_id FROM flight_chat_guard WHERE chat_id=$1 FOR UPDATE',[chatId]);
   if(!onceOnly){
    const existing=await c.query('SELECT id FROM flight_watches WHERE chat_id=$1 AND criteria=$2::jsonb AND NOT once_only',[chatId,JSON.stringify(criteria)]);
    if(existing.rows.length){await c.query('UPDATE flight_watches SET active=true WHERE id=$1',[existing.rows[0].id]);return {id:existing.rows[0].id,count:tasks.length,reused:true};}
   }
   const {rows}=await c.query('SELECT count(*)::int AS n FROM flight_watches WHERE chat_id=$1',[chatId]);
   if(rows[0].n>=10)throw Error('אפשר לשמור עד 10 מעקבים. מחק מעקב קיים לפני הוספת חדש.');
   await c.query('INSERT INTO flight_watches(id,chat_id,criteria,once_only,expires_at) VALUES($1,$2,$3,$4,$5)',[id,chatId,JSON.stringify(criteria),onceOnly,israelDayStart(new Date(addDays(criteria.end,1)+'T12:00:00Z'))]);
   // Use stable offsets to spread first-pass dates across the year before repeated polling.
   for(let i=0;i<tasks.length;i+=200){
    const batch=tasks.slice(i,i+200).map((t,j)=>({...t,rank:i+j}));
    await c.query(`INSERT INTO flight_tasks(id,query,next_run)
      SELECT x->>'id',x->'query',now()+((x->>'rank')::int * interval '1 millisecond')
      FROM jsonb_array_elements($1::jsonb) x ON CONFLICT(id) DO NOTHING`,[JSON.stringify(batch)]);
    await c.query(`INSERT INTO flight_watch_tasks(watch_id,task_id)
      SELECT $1,x->>'id' FROM jsonb_array_elements($2::jsonb) x ON CONFLICT DO NOTHING`,[id,JSON.stringify(batch)]);
   }
   return {id,count:tasks.length};
  });
 }
 async listWatches(chatId){const {rows}=await this.pool.query(`SELECT w.*,
   count(wt.task_id)::int AS total,
   count(*) FILTER(WHERE t.last_success>=w.created_at)::int AS scanned,
   count(*) FILTER(WHERE t.last_error IS NOT NULL)::int AS failures,
   count(*) FILTER(WHERE t.query->>'date'<$2 AND (t.last_success IS NULL OR t.last_success<w.created_at))::int AS expired_unscanned
   FROM flight_watches w LEFT JOIN flight_watch_tasks wt ON wt.watch_id=w.id LEFT JOIN flight_tasks t ON t.id=wt.task_id
   WHERE w.chat_id=$1 GROUP BY w.id ORDER BY w.created_at DESC`,[chatId,todayInIsrael()]);return rows;}
 async setActive(chatId,id,active){await this.pool.query('UPDATE flight_watches SET active=$1 WHERE id=$2 AND chat_id=$3',[active,id,chatId]);}
 async removeWatch(chatId,id){await this.pool.query('DELETE FROM flight_watches WHERE id=$1 AND chat_id=$2',[id,chatId]);}
 async deleteUser(chatId){await this.transaction(async c=>{await c.query('DELETE FROM flight_watches WHERE chat_id=$1',[chatId]);await c.query('DELETE FROM flight_chat_guard WHERE chat_id=$1',[chatId]);});}
 async resultsForWatch(chatId,id){
  return (await this.pool.query(`SELECT recent.* FROM (
   SELECT DISTINCT ON(o.task_id) o.task_id,o.usd,o.offer,o.observed_at,t.query,
      (w.criteria->>'budget')::numeric AS budget
   FROM flight_watches w JOIN flight_watch_tasks wt ON wt.watch_id=w.id
   JOIN flight_tasks t ON t.id=wt.task_id JOIN flight_observations o ON o.task_id=t.id
   WHERE w.chat_id=$1 AND w.id=$2 AND t.query->>'date'>=$3
   ORDER BY o.task_id,o.observed_at DESC,o.id DESC
  ) recent WHERE budget=0 OR ((offer->>'totalIls')::numeric <= budget)
  ORDER BY usd,observed_at DESC LIMIT 15`,[chatId,id,todayInIsrael()])).rows;
 }
 async saveComparison(taskId,payload,now=new Date()){
  await this.pool.query(`INSERT INTO flight_comparisons(task_id,payload,checked_at) VALUES($1,$2,$3) ON CONFLICT(task_id) DO UPDATE SET payload=EXCLUDED.payload,checked_at=EXCLUDED.checked_at`,[taskId,JSON.stringify(payload),now]);
 }
 async freeSourcesForWatch(chatId,watchId){return (await this.pool.query(`SELECT t.id AS task_id,t.query,c.payload AS comparison,c.checked_at,r.payload AS route_context,r.checked_at AS context_checked_at FROM flight_watches w JOIN flight_watch_tasks wt ON wt.watch_id=w.id JOIN flight_tasks t ON t.id=wt.task_id LEFT JOIN flight_comparisons c ON c.task_id=t.id LEFT JOIN flight_route_context r ON r.destination=t.query->>'destination' WHERE w.chat_id=$1 AND w.id=$2 AND t.query->>'date'>=$3 AND c.task_id IS NOT NULL ORDER BY c.checked_at DESC LIMIT 15`,[chatId,watchId,todayInIsrael()])).rows;}
 async claimRouteContext(destination,now=new Date()){
  return this.transaction(async c=>{
   await c.query('SELECT id FROM flight_scan_gate WHERE id=1 FOR UPDATE');
   const existing=await c.query('SELECT checked_at FROM flight_route_context WHERE destination=$1',[destination]);
   if(existing.rows.length&&new Date(existing.rows[0].checked_at)>new Date(now.getTime()-86400000))return false;
   const n=await c.query('SELECT count(*)::int AS n FROM flight_route_context WHERE checked_at>$1',[new Date(now.getTime()-86400000)]);
   if(n.rows[0].n>=20)return false;
   await c.query(`INSERT INTO flight_route_context(destination,checked_at) VALUES($1,$2) ON CONFLICT(destination) DO UPDATE SET checked_at=EXCLUDED.checked_at,payload='{"status":"pending"}'::jsonb`,[destination,now]);return true;
  });
 }
 async saveRouteContext(destination,payload){await this.pool.query('UPDATE flight_route_context SET payload=$1 WHERE destination=$2',[JSON.stringify(payload),destination]);}
 async claimTask(intervalMinutes=10,now=new Date(),today=todayInIsrael()){
  return this.transaction(async c=>{
   const gate=await c.query('SELECT * FROM flight_scan_gate WHERE id=1 FOR UPDATE SKIP LOCKED');
   if(!gate.rows.length || new Date(gate.rows[0].next_call_at)>now)return null;
   const {rows}=await c.query(`SELECT t.* FROM flight_tasks t WHERE t.next_run<=$1
     AND (t.lease_until IS NULL OR t.lease_until<$1) AND t.query->>'date'>=$2
     AND EXISTS(SELECT 1 FROM flight_watch_tasks wt JOIN flight_watches w ON w.id=wt.watch_id
       WHERE wt.task_id=t.id AND w.active AND w.chat_id=(SELECT owner_id FROM flight_private_owner WHERE id=1) AND w.expires_at>$1 AND (NOT w.once_only OR t.last_success IS NULL OR t.last_success<w.created_at))
     ORDER BY t.attempts,t.next_run,t.id FOR UPDATE SKIP LOCKED LIMIT 1`,[now,today]);
   if(!rows.length)return null;
   await c.query('UPDATE flight_scan_gate SET next_call_at=$1 WHERE id=1',[new Date(now.getTime()+intervalMinutes*60000)]);
   await c.query('UPDATE flight_tasks SET lease_until=$1 WHERE id=$2',[new Date(now.getTime()+120000),rows[0].id]);
   return rows[0];
  });
 }
 async finishTask(id,error=null,now=new Date()){
  await this.pool.query(`UPDATE flight_tasks SET lease_until=NULL,attempts=attempts+1,last_error=$1,
    next_run=$2,last_success=CASE WHEN $1::text IS NULL THEN $3 ELSE last_success END WHERE id=$4`,
    [error?String(error).slice(0,160):null,new Date(now.getTime()+(error?3600000:86400000)),now,id]);
 }
 async watchesForTask(id,now=new Date()){return (await this.pool.query(`SELECT w.* FROM flight_watches w JOIN flight_watch_tasks wt ON wt.watch_id=w.id WHERE wt.task_id=$1 AND w.active AND w.chat_id=(SELECT owner_id FROM flight_private_owner WHERE id=1) AND w.expires_at>$2`,[id,now])).rows;}
 async history(id,now=new Date(),source=null){
  return (await this.pool.query(`SELECT usd,observed_at FROM flight_observations WHERE task_id=$1 AND observed_at>=$2 AND observed_at<$3 AND ($4::text IS NULL OR offer->>'source'=$4) ORDER BY observed_at`,[id,new Date(now.getTime()-30*86400000),now,source])).rows;
 }
 async observe(id,offer,now=new Date()){await this.pool.query('INSERT INTO flight_observations(task_id,usd,offer,observed_at) VALUES($1,$2,$3,$4)',[id,offer.totalUsd,JSON.stringify(offer),now]);}
 async lastAlert(watchId,taskId){return (await this.pool.query(`SELECT * FROM flight_alerts WHERE watch_id=$1 AND task_id=$2 AND (state='sent' OR (state IN ('pending','sending') AND expires_at>now())) ORDER BY created_at DESC LIMIT 1`,[watchId,taskId])).rows[0]??null;}
 async queueAlert(watch,task,kind,offer,text,buttons,now=new Date()){
  const id=createHash('sha256').update(`${watch.id}|${task.id}|${offer.source??'legacy'}|${kind}|${now.toISOString().slice(0,10)}`).digest('hex');
  await this.pool.query(`INSERT INTO flight_alerts(id,watch_id,task_id,kind,usd,text_body,buttons,created_at,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,[id,watch.id,task.id,kind,offer.totalUsd,text,JSON.stringify(buttons),now,new Date(Math.min(Date.parse(offer.expiresAt)||Infinity,now.getTime()+15*60000))]);
 }
 async claimAlert(watchId,limit,dayStart,now=new Date()){
  return this.transaction(async c=>{
   // Lock a watch so overlapping workers cannot overrun its daily cap.
   const w=await c.query('SELECT * FROM flight_watches WHERE id=$1 AND active AND chat_id=(SELECT owner_id FROM flight_private_owner WHERE id=1) FOR UPDATE',[watchId]);
   if(!w.rows.length)return null;
   const n=await c.query(`SELECT count(*)::int AS n FROM flight_alerts WHERE watch_id=$1 AND (sent_at>=$2 OR (state='sending' AND lease_until>$3))`,[watchId,dayStart,now]);
   if(n.rows[0].n>=limit)return null;
   const {rows}=await c.query(`SELECT a.*,t.query FROM flight_alerts a JOIN flight_tasks t ON t.id=a.task_id
      WHERE a.watch_id=$1 AND (a.state='pending' OR (a.state='sending' AND a.lease_until<$2))
      AND a.send_attempts<5 AND a.expires_at>$2 AND a.created_at>$3 AND t.query->>'date'>=$4
      ORDER BY a.created_at FOR UPDATE OF a SKIP LOCKED LIMIT 1`,[watchId,now,new Date(now.getTime()-86400000),todayInIsrael()]);
   if(!rows.length)return null;
   await c.query(`UPDATE flight_alerts SET state='sending',lease_until=$1,send_attempts=send_attempts+1 WHERE id=$2`,[new Date(now.getTime()+120000),rows[0].id]);
   return {...rows[0],chat_id:w.rows[0].chat_id};
  });
 }
 async discardAlert(id){await this.pool.query("UPDATE flight_alerts SET state='discarded',lease_until=NULL WHERE id=$1",[id]);}
 async sentAlert(id,ok,now=new Date()){await this.pool.query(`UPDATE flight_alerts SET state=$1,lease_until=NULL,sent_at=$2 WHERE id=$3`,[ok?'sent':'pending',ok?now:null,id]);}
 async activeWatches(){return (await this.pool.query('SELECT * FROM flight_watches WHERE active AND chat_id=(SELECT owner_id FROM flight_private_owner WHERE id=1) AND expires_at>now() ORDER BY created_at')).rows;}
 async cleanup(now=new Date()){
  await this.pool.query('DELETE FROM flight_observations WHERE observed_at<$1',[new Date(now.getTime()-31*86400000)]);
  await this.pool.query('DELETE FROM flight_alerts WHERE created_at<$1',[new Date(now.getTime()-31*86400000)]);
  await this.pool.query('DELETE FROM flight_tasks t WHERE NOT EXISTS(SELECT 1 FROM flight_watch_tasks wt WHERE wt.task_id=t.id)');
 }
}
let repository;
export function getMonitorRepository(){return repository??=new MonitorRepository(getDatabase().pool);}
