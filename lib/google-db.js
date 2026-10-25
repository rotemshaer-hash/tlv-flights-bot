import {createHash,randomUUID} from 'node:crypto';
import {getMonitorRepository} from './monitor-db.js';
export class GoogleRepository{
 constructor(pool){this.pool=pool;}
 async cached(key,now=new Date()){return (await this.pool.query('SELECT payload FROM flight_google_cache WHERE cache_key=$1 AND expires_at>$2',[key,now])).rows[0]?.payload??null;}
 async reserve(account,now=new Date()){
  const c=await this.pool.connect();try{await c.query('BEGIN');await c.query('SELECT id FROM flight_google_guard WHERE id=1 FOR UPDATE');const {rows}=await c.query(`SELECT count(*)::int AS month,count(*) FILTER(WHERE created_at>$3)::int AS hour FROM flight_google_requests WHERE account_key=$1 AND created_at>$2`,[account,new Date(now-32*86400000),new Date(now-3600000)]);if(rows[0].month>=230||rows[0].hour>=45){await c.query('COMMIT');return false;}await c.query('INSERT INTO flight_google_requests(id,account_key,created_at) VALUES($1,$2,$3)',[randomUUID(),account,now]);await c.query('DELETE FROM flight_google_requests WHERE created_at<$1',[new Date(now-40*86400000)]);await c.query('COMMIT');return true;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 async cache(key,payload,now=new Date()){await this.pool.query(`INSERT INTO flight_google_cache(cache_key,payload,expires_at) VALUES($1,$2,$3) ON CONFLICT(cache_key) DO UPDATE SET payload=EXCLUDED.payload,expires_at=EXCLUDED.expires_at`,[key,JSON.stringify(payload),new Date(+now+5*60000)]);await this.pool.query('DELETE FROM flight_google_cache WHERE expires_at<$1',[now]);}
 async checkout(ownerId,payload,now=new Date()){const id=randomUUID();await this.pool.query('INSERT INTO flight_google_checkout(id,owner_id,payload,expires_at) VALUES($1,$2,$3,$4)',[id,ownerId,JSON.stringify(payload),new Date(+now+10*60000)]);await this.pool.query('DELETE FROM flight_google_checkout WHERE expires_at<$1',[now]);return '/.netlify/functions/google-booking?id='+id;}
 async getCheckout(id,ownerId,now=new Date()){return (await this.pool.query('SELECT payload FROM flight_google_checkout WHERE id=$1 AND owner_id=$2 AND expires_at>$3',[id,ownerId,now])).rows[0]?.payload??null;}
}
let repo;export function getGoogleRepository(){return repo??=new GoogleRepository(getMonitorRepository().pool);}
export const googleHash=value=>createHash('sha256').update(value).digest('hex');
