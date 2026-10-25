import { envValue } from '../../lib/env.js';
export default async () => {
 // Scheduled functions run only on production published deploys. Keep the guard too.
 if(envValue('CONTEXT')!=='production')return new Response('Production only');
 const url=envValue('URL'),secret=envValue('WEBHOOK_SECRET');
 if(!url||!secret)throw Error('Missing monitor configuration');
 const res=await fetch(`${url}/.netlify/functions/scan-worker-background`,{method:'POST',headers:{'x-monitor-secret':secret},signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error(`Monitor dispatch failed: ${res.status}`);
 return new Response('Queued');
};
export const config={schedule:'*/10 * * * *'}; // Every 10 minutes, UTC, independent of DST.
