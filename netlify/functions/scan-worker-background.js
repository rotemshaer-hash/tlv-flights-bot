import { collectFreeSources } from '../../lib/free-sources.js';
import { envValue } from '../../lib/env.js';
import { runMonitor } from '../../lib/monitor.js';
export default async (req) => {
 if(req.method!=='POST'||envValue('CONTEXT')!=='production')return;
 const secret=envValue('WEBHOOK_SECRET');
 if(!secret||req.headers.get('x-monitor-secret')!==secret)return;
 const interval=Math.max(10,Math.min(1440,Number(envValue('ALERT_SCAN_INTERVAL_MINUTES'))||10));
 const result=await runMonitor({token:envValue('TELEGRAM_BOT_TOKEN'),interval,collectSources:collectFreeSources});
 console.log('Monitor cycle',result);
};
export const config={background:true};
