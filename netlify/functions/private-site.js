import { destinationNames } from '../../lib/destinations.js';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { getPrivateRepository } from '../../lib/private-db.js';
import { readSession } from '../../lib/private-auth.js';
import { envValue } from '../../lib/env.js';
export function createPrivateSite({getRepo=getPrivateRepository,env=envValue,loadPage=name=>readFile(resolve('lib/pages',`${name}.html`),'utf8'),loadComparison=()=>readFile(resolve('lib/comparison.js'),'utf8')}={}){return async(req)=>{
 if(req.method!=='GET')return new Response('Method not allowed',{status:405});
 let allowed=false;
 if(!env('CONTEXT')||env('CONTEXT')==='production'){
  try{allowed=Boolean(readSession(req,await getRepo().getOwner(),env('WEBHOOK_SECRET')));}catch{/* Fail closed to the login page. */}
 }
 const page=await loadPage(allowed?'dashboard':'login');
 const comparisonCode=allowed&&page.includes('/* COMPARISON_MODEL */')?(await loadComparison()).replace('export function comparisonRows','function comparisonRows'):'';
 const body=allowed?page.replace('/* COMPARISON_MODEL */',()=>comparisonCode).replace('<!-- CITY_OPTIONS -->',destinationNames.map(name=>`<option value="${name.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')}"></option>`).join('')):page;
 return new Response(body,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'private, no-store, max-age=0','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
  'content-security-policy':"default-src 'self'; script-src 'self' 'unsafe-inline' https://telegram.org; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'self' https://web.telegram.org https://*.telegram.org; base-uri 'none'; form-action 'self'"}});
};}
export default createPrivateSite();
export const config={path:['/','/index.html','/index','/index/','/app','/app/'],method:'GET'};
