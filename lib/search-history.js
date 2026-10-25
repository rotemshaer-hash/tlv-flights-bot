import {getMonitorRepository} from './monitor-db.js';
import {livePlan} from './live-search.js';
import {comparisonRows} from './comparison.js';
export function historySnapshot(body,today,now=Date.now()){
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.id??''))throw Error('Invalid search ID');
 const plan=livePlan(body.criteria,today);if(!Array.isArray(body.events)||body.events.length>60)throw Error('Invalid search results');
 const events=body.events.filter(e=>['Kiwi','Skiplagged','Soar','OctoTrip','Google Flights'].includes(e.source)).flatMap(e=>{
  const q=plan.tasks.find(t=>t.query.destination===e.query?.destination&&t.query.date===e.query?.date&&(t.query.returnDate??null)===(e.query?.returnDate??null))?.query;if(!q||Object.keys(q).some(k=>JSON.stringify(q[k])!==JSON.stringify(e.query[k])))return [];
  return [{...e,query:q,offers:Array.isArray(e.offers)?e.offers.slice(0,30):[]}];
 });
 const rows=comparisonRows(events,now).filter(r=>r.verified);
 const offers=rows.slice(0,10).map(r=>({airline:r.airline.slice(0,160),seller:r.seller.slice(0,100),source:r.source,totalUsd:r.total,rate:r.rate,destination:r.query.destination,date:r.query.date,returnDate:r.query.returnDate,passengers:r.query.passengers,checkedAt:r.checkedAt}));
 const state=['completed','cancelled','error'].includes(body.state)?body.state:'completed';
 const summary={count:rows.length,offers,sources:[...new Set(rows.map(r=>r.source))],plannedQueries:plan.tasks.length};
 return {id:body.id,criteria:body.criteria,summary,state};
}
export class SearchHistoryRepository{
 constructor(pool){this.pool=pool;}
 async list(ownerId){return (await this.pool.query('SELECT id,created_at,criteria,summary,state FROM flight_search_history WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50',[ownerId])).rows;}
 async save(ownerId,data){const c=await this.pool.connect();try{
  await c.query('BEGIN');await c.query('INSERT INTO flight_chat_guard(chat_id) VALUES($1) ON CONFLICT DO NOTHING',[ownerId]);await c.query('SELECT chat_id FROM flight_chat_guard WHERE chat_id=$1 FOR UPDATE',[ownerId]);
  const result=await c.query(`INSERT INTO flight_search_history(id,owner_id,criteria,summary,state) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET summary=EXCLUDED.summary,state=EXCLUDED.state WHERE flight_search_history.owner_id=$2 RETURNING id`,[data.id,ownerId,JSON.stringify(data.criteria),JSON.stringify(data.summary),data.state]);if(!result.rows.length)throw Error('Search belongs to another owner');
  await c.query('DELETE FROM flight_search_history WHERE owner_id=$1 AND id NOT IN (SELECT id FROM flight_search_history WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50)',[ownerId]);await c.query('COMMIT');return result.rows[0];
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
}
let repo;export function getSearchHistoryRepository(){return repo??=new SearchHistoryRepository(getMonitorRepository().pool);}
