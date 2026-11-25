import { runtimeEnv } from '../../lib/runtime-env.js';
// Administrative operation: never invoke from a public browser link.
import { sameSecret,json } from '../../lib/security.js';
export default async (req,context)=>{
 const env=runtimeEnv(context);
 if(req.method!=='POST')return json({error:'method_not_allowed'},405);
 if(!sameSecret(req.headers.get('x-setup-admin-key'),env.SETUP_ADMIN_KEY))return json({error:'forbidden'},403);
 const {TELEGRAM_BOT_TOKEN:token,WEBHOOK_SECRET:secret,URL:siteUrl,CONTEXT:deployContext}=env;
 if(deployContext!=='production')return json({error:'production_only'},403);
 if(!token || !secret || !/^[A-Za-z0-9_-]{1,256}$/.test(secret))return json({error:'missing_or_invalid_configuration'},503);
 let origin;try {origin=new URL(siteUrl);if(origin.protocol!=='https:'||origin.username||origin.password)throw Error();}catch{return json({error:'invalid_site_url'},503);}
 const webhookUrl=`${origin.origin}/.netlify/functions/telegram-webhook`;
 try {
  const res=await fetch(`https://api.telegram.org/bot${token}/setWebhook`,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(8000),body:JSON.stringify({url:webhookUrl,secret_token:secret,allowed_updates:['message','inline_query'],max_connections:10,drop_pending_updates:false})});
  const data=await res.json();
  return json({ok:res.ok&&data.ok===true,webhookUrl},res.ok&&data.ok?200:502);
 }catch{return json({error:'telegram_unavailable'},502);}
};
