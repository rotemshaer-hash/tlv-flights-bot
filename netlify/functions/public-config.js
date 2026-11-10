import { runtimeEnv } from '../../lib/runtime-env.js';
import { NEXT_BOT_USERNAME } from '../../lib/next-bot.js';
import { json } from '../../lib/security.js';
export default async (req,context)=>{
 if(req.method!=='GET')return json({error:'method_not_allowed'},405);
 const username=runtimeEnv(context).TELEGRAM_BOT_TOKEN_NEXT ? NEXT_BOT_USERNAME : process.env.TELEGRAM_BOT_USERNAME || '';
 return json({botUrl:/^[A-Za-z0-9_]{5,32}bot$/i.test(username)?`https://t.me/${username}`:null});
};
