import { json } from '../../lib/security.js';
export default async req=>{
 if(req.method!=='GET')return json({error:'method_not_allowed'},405);
 const username=process.env.TELEGRAM_BOT_USERNAME || '';
 return json({botUrl:/^[A-Za-z0-9_]{5,32}bot$/i.test(username)?`https://t.me/${username}`:null});
};
