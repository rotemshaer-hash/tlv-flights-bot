import { createHmac, timingSafeEqual } from 'node:crypto';
export function verifyInitData(raw, token, now = Math.floor(Date.now()/1000)) {
 if(!raw || raw.length>16000 || !token)throw Error('יש לפתוח את הטופס מתוך הבוט בטלגרם.');
 const params=new URLSearchParams(raw);const hash=params.get('hash');
 if(!/^[a-f0-9]{64}$/i.test(hash??''))throw Error('אימות טלגרם חסר.');
 const keys=[...params.keys()];if(new Set(keys).size!==keys.length)throw Error('אימות כפול.');
 const date=Number(params.get('auth_date'));if(!date||date>now+30||now-date>3600)throw Error('הטופס פג תוקף. פתח אותו מחדש דרך הבוט.');
 const check=[...params.entries()].filter(([k])=>k!=='hash').sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>`${k}=${v}`).join('\n');
 const secret=createHmac('sha256','WebAppData').update(token).digest();
 const expected=createHmac('sha256',secret).update(check).digest();
 if(!timingSafeEqual(expected,Buffer.from(hash,'hex')))throw Error('אימות טלגרם נכשל.');
 let user;try{user=JSON.parse(params.get('user'));}catch{throw Error('משתמש לא תקין.');}
 if(!Number.isSafeInteger(user?.id)||user.id<=0)throw Error('משתמש לא תקין.');
 return user.id;
}
