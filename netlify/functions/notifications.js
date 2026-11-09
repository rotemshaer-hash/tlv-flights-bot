import { runtimeEnv } from '../../lib/runtime-env.js';
import { getPool } from '../../lib/database.js';
import { deliveryEnabled, json } from '../../lib/security.js';
import { queueNotifications, cleanup } from '../../lib/notifications.js';
import { drain } from '../../lib/delivery.js';
export default async (_req,context)=>{
 const env=runtimeEnv(context);
 if(!deliveryEnabled(env))return json({disabled:true});
 const db=await getPool();
 await cleanup(db);
 const report=env.NOTIFICATIONS_ENABLED==='true'?await queueNotifications(db):{alertsDisabled:true};
 return json({...report,...await drain(db,env,{limit:40,deadline:Date.now()+10000})});
};
export const config={schedule:'*/5 * * * *'};
