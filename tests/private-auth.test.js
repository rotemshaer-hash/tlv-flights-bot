import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {hashPassword,checkPassword,issueSession,readSession,cookie,authorizeOwner,COOKIE} from '../lib/private-auth.js';
import {createAuthHandler} from '../netlify/functions/private-auth.js';
import {createPrivateSite} from '../netlify/functions/private-site.js';
const secret='a-test-only-random-secret-at-least-32-characters',token='123:test',url='https://private.example';
const owner={owner_id:77,session_version:3};
const request=(value,opts={})=>new Request(url,{...opts,headers:{cookie:`${COOKIE}=${value}`,...opts.headers}});
test('passwords are salted and verified without retaining plaintext',async()=>{
 const a=await hashPassword('a long test password'),b=await hashPassword('a long test password');
 assert.notEqual(a,b);assert.equal(await checkPassword('a long test password',a),true);
 assert.equal(await checkPassword('wrong password',a),false);assert.equal(await checkPassword(null,a),false);
 await assert.rejects(()=>hashPassword('short'));
});
test('session requires signature, owner, version, expiry and strong server secret',()=>{
 const now=Date.now(),session=issueSession(owner,secret,now),req=request(session.value);
 assert.equal(readSession(req,owner,secret,now).uid,'77');
 assert.equal(readSession(request(session.value+'x'),owner,secret,now),null);
 assert.equal(readSession(req,{...owner,owner_id:88},secret,now),null);
 assert.equal(readSession(req,{...owner,session_version:4},secret,now),null);
 assert.equal(readSession(req,owner,secret,now+13*3600000),null);
 assert.equal(readSession(req,owner,'weak',now),null);
 assert.match(cookie(session.value),/HttpOnly; Secure; SameSite=Strict/);
});
test('cookie writes require matching origin and CSRF token',()=>{
 const {value,payload}=issueSession(owner,secret),opts={secret,siteUrl:url};
 assert.equal(authorizeOwner(request(value),owner,opts).id,77);
 assert.throws(()=>authorizeOwner(request(value,{method:'POST'}),owner,opts));
 assert.throws(()=>authorizeOwner(request(value,{method:'POST',headers:{origin:'https://other.example','x-csrf-token':payload.csrf}}),owner,opts));
 assert.equal(authorizeOwner(request(value,{method:'POST',headers:{origin:url,'x-csrf-token':payload.csrf}}),owner,opts).id,77);
});
function init(id){const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})});const check=[...p].sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>`${k}=${v}`).join('\n');const key=createHmac('sha256','WebAppData').update(token).digest();p.set('hash',createHmac('sha256',key).update(check).digest('hex'));return p.toString();}
test('even valid Telegram signatures cannot authorize another account',()=>{
 const req=id=>new Request(url,{headers:{'x-telegram-init-data':init(id)}});
 assert.equal(authorizeOwner(req(77),owner,{secret,token}).id,77);
 assert.throws(()=>authorizeOwner(req(88),owner,{secret,token}));
});
test('root HTML is private on the server and fails closed if DB is unavailable',async()=>{
 const handler=createPrivateSite({getRepo:()=>({getOwner:async()=>owner}),env:k=>({WEBHOOK_SECRET:secret,CONTEXT:'production'})[k],loadPage:async name=>name==='dashboard'?'PRIVATE-FORM':'LOGIN-ONLY'});
 assert.equal(await (await handler(new Request(url))).text(),'LOGIN-ONLY');
 const res=await handler(request(issueSession(owner,secret).value));assert.equal(await res.text(),'PRIVATE-FORM');assert.match(res.headers.get('cache-control'),/no-store/);
 const failed=createPrivateSite({getRepo:()=>{throw Error('offline');},env:k=>k==='WEBHOOK_SECRET'?secret:'production',loadPage:async name=>name});
 assert.equal(await (await failed(new Request(url))).text(),'login');
});
test('login handler sets a cookie, enforces throttling and revokes sessions on logout',async()=>{
 let stored={...owner,password_hash:await hashPassword('a long test password')},tries=0,revoked=0;
 const handler=createAuthHandler({getRepo:()=>({getOwner:async()=>stored,attempt:async()=>++tries<=2,clearAttempts:async()=>{},revoke:async()=>{revoked++;stored={...stored,session_version:4};}}),env:k=>({WEBHOOK_SECRET:secret,URL:url,CONTEXT:'production',TELEGRAM_BOT_TOKEN:token})[k]});
 const post=(body,headers={})=>new Request(url,{method:'POST',headers:{origin:url,'content-type':'application/json',...headers},body:JSON.stringify(body)});
 assert.equal((await handler(post({action:'login',password:'wrong'}))).status,401);
 const ok=await handler(post({action:'login',password:'a long test password'}));assert.equal(ok.status,200);
 const body=await ok.json(),sessionCookie=ok.headers.get('set-cookie').split(';')[0];
 assert.equal((await handler(post({action:'login',password:'a long test password'}))).status,429);
 assert.equal((await handler(post({action:'logout'},{cookie:sessionCookie,'x-csrf-token':body.csrf}))).status,200);assert.equal(revoked,1);
 const status=await handler(new Request(url,{headers:{cookie:sessionCookie}}));assert.equal((await status.json()).authenticated,false);
 assert.equal((await handler(new Request(url,{method:'POST',headers:{origin:'https://other.example'},body:'{}'}))).status,403);
});
