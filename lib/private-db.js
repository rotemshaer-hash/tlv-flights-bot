import { getMonitorRepository } from './monitor-db.js';
import { digest } from './private-auth.js';
export class PrivateRepository {
 constructor(pool){this.pool=pool;}
 async getOwner(){return (await this.pool.query('SELECT * FROM flight_private_owner WHERE id=1')).rows[0]??null;}
 async configure(passwordHash,pairCode,now=new Date()){
  // Existing owner binding is preserved when an administrator resets the password.
  return (await this.pool.query(`INSERT INTO flight_private_owner(id,password_hash,pair_hash,pair_expires_at)
    VALUES(1,$1,$2,$3) ON CONFLICT(id) DO UPDATE SET password_hash=$1,
      session_version=flight_private_owner.session_version+1,
      pair_hash=CASE WHEN flight_private_owner.owner_id IS NULL THEN $2 ELSE NULL END,
      pair_expires_at=CASE WHEN flight_private_owner.owner_id IS NULL THEN $3 ELSE NULL END,
      updated_at=now() RETURNING *`,[passwordHash,digest(pairCode),new Date(now.getTime()+10*60000)])).rows[0];
 }
 async pair(chatId,code,now=new Date()){
  if(!Number.isSafeInteger(chatId)||chatId<=0||!/^[a-f0-9]{32}$/.test(code))return false;
  const result=await this.pool.query(`UPDATE flight_private_owner SET owner_id=$1,pair_hash=NULL,pair_expires_at=NULL,
    session_version=session_version+1,updated_at=now() WHERE id=1 AND owner_id IS NULL AND pair_hash=$2
    AND pair_expires_at>$3 RETURNING owner_id`,[chatId,digest(code),now]);
  return result.rows.length===1;
 }
 async attempt(key,now=new Date(),limit=8){
  const result=await this.pool.query(`INSERT INTO flight_login_attempts(key,tries,window_start) VALUES($1,1,$2)
    ON CONFLICT(key) DO UPDATE SET tries=CASE WHEN flight_login_attempts.window_start<$3 THEN 1 ELSE flight_login_attempts.tries+1 END,
    window_start=CASE WHEN flight_login_attempts.window_start<$3 THEN $2 ELSE flight_login_attempts.window_start END
    RETURNING tries`,[digest(key),now,new Date(now.getTime()-15*60000)]);
  return result.rows[0].tries<=limit;
 }
 async clearAttempts(key){await this.pool.query('DELETE FROM flight_login_attempts WHERE key=$1',[digest(key)]);}
 async revoke(){await this.pool.query('UPDATE flight_private_owner SET session_version=session_version+1 WHERE id=1');}
}
let repo;
export function getPrivateRepository(){return repo??=new PrivateRepository(getMonitorRepository().pool);}
