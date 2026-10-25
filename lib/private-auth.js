import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { verifyInitData } from './webapp-auth.js';
const scrypt=promisify(scryptCallback);
export const COOKIE='__Host-flight-session';
export const digest=value=>createHash('sha256').update(String(value)).digest('hex');
export function secretEqual(a,b){return Boolean(a&&b)&&timingSafeEqual(Buffer.from(digest(a),'hex'),Buffer.from(digest(b),'hex'));}
export async function hashPassword(password){
 if(typeof password!=='string'||password.length<12||password.length>128)throw Error('בחר סיסמה באורך 12–128 תווים.');
 const salt=randomBytes(16).toString('hex');const hash=await scrypt(password,salt,64);
 return `scrypt:${salt}:${hash.toString('hex')}`;
}
export async function checkPassword(password,stored){
 if(typeof password!=='string'||password.length>128)return false;
 const [algorithm,salt,hash]=String(stored).split(':');
 if(algorithm!=='scrypt'||!/^[a-f0-9]{32}$/.test(salt??'')||!/^[a-f0-9]{128}$/.test(hash??''))return false;
 const actual=await scrypt(password,salt,64);return timingSafeEqual(actual,Buffer.from(hash,'hex'));
}
export function issueSession(owner,secret,now=Date.now()){
 if(!secret||!owner.owner_id)throw Error('Owner is not configured');
 const payload={uid:String(owner.owner_id),v:owner.session_version,exp:now+12*3600000,csrf:randomBytes(24).toString('base64url')};
 const encoded=Buffer.from(JSON.stringify(payload)).toString('base64url');
 const signature=createHmac('sha256',secret).update(encoded).digest('base64url');
 return {value:encoded+'.'+signature,payload};
}
export function readSession(req,owner,secret,now=Date.now()){
 if(!owner?.owner_id||!secret||secret.length<32)return null;
 const raw=(req.headers.get('cookie')??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 if(!raw||raw.length>2000)return null;
 const [encoded,signature,extra]=raw.split('.');if(!encoded||!signature||extra)return null;
 const expected=createHmac('sha256',secret).update(encoded).digest('base64url');
 if(!secretEqual(signature,expected))return null;
 try{const value=JSON.parse(Buffer.from(encoded,'base64url').toString());
  return value.exp>now&&value.exp<=now+12*3600000&&value.uid===String(owner.owner_id)&&value.v===owner.session_version&&typeof value.csrf==='string'?value:null;
 }catch{return null;}
}
export function cookie(value,clear=false){return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${clear?0:43200}`;}
export function sameOrigin(req,siteUrl){
 try{return req.headers.get('origin')===new URL(siteUrl||req.url).origin;}catch{return false;}
}
export function authorizeOwner(req,owner,{secret,token,siteUrl,now=Date.now()}={}){
 if(!owner?.owner_id)throw Error('יש להשלים את ההגדרה הפרטית וחיבור הטלגרם.');
 const init=req.headers.get('x-telegram-init-data');
 if(init){const id=verifyInitData(init,token,Math.floor(now/1000));if(String(id)!==String(owner.owner_id))throw Error('הגישה מוגבלת לבעל האתר.');return {id,csrf:null};}
 const session=readSession(req,owner,secret,now);if(!session)throw Error('נדרשת כניסה לאתר הפרטי.');
 if(req.method!=='GET'&&(!sameOrigin(req,siteUrl)||!secretEqual(req.headers.get('x-csrf-token'),session.csrf)))throw Error('אימות הבקשה נכשל. יש להיכנס מחדש.');
 return {id:Number(owner.owner_id),csrf:session.csrf};
}
