import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyInitData} from '../lib/webapp-auth.js';
const token='123:token',now=1792843200;
function signed(extra={}){const p=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id:77,first_name:'Test'}),...extra});const data=[...p].sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>`${k}=${v}`).join('\n');const secret=createHmac('sha256','WebAppData').update(token).digest();p.set('hash',createHmac('sha256',secret).update(data).digest('hex'));return p.toString();}
test('valid Telegram Web App data resolves authenticated recipient',()=>assert.equal(verifyInitData(signed(),token,now),77));
test('tampering, expired forms and missing auth are rejected',()=>{
 assert.throws(()=>verifyInitData(signed().replace('77','78'),token,now));
 assert.throws(()=>verifyInitData(signed(),token,now+3601));
 assert.throws(()=>verifyInitData('',token,now));
 assert.throws(()=>verifyInitData(signed()+'&user=other',token,now));
});
