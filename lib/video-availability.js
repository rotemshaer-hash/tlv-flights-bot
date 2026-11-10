// Public player metadata is advisory, not a playback guarantee. Never infer
// the viewer's region from the server IP or accept metadata for another video.
const cache=new Map();
export function parseAvailability(html,id,region='IL') {
 const marker=/(?:var\s+)?ytInitialPlayerResponse\s*=\s*/.exec(html);
 if(!marker)return 'unknown';
 const start=marker.index+marker[0].length;
 let depth=0,quoted=false,escaped=false,end=-1;
 for(let i=start;i<html.length;i++){
  const c=html[i];
  if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;continue;}
  if(c==='"')quoted=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0){end=i+1;break;}
 }
 try{
  const p=JSON.parse(html.slice(start,end));
  if(p.videoDetails?.videoId!==id)return 'unknown';
  const countries=p.microformat?.playerMicroformatRenderer?.availableCountries;
  if(!Array.isArray(countries)||!countries.every(c=>/^[A-Z]{2}$/.test(c)))return 'unknown';
  return countries.includes(region)?'allowed':'blocked';
 }catch{return 'unknown';}
}
export async function videoAvailability(id,fetchImpl=fetch,region='IL'){
 if(!/^[\w-]{11}$/.test(id))return 'unknown';
 const key=region+':'+id,old=cache.get(key);
 if(fetchImpl===fetch&&old&&old.expires>Date.now())return old.status;
 let status='unknown';
 try{
  const res=await fetchImpl(`https://www.youtube.com/watch?v=${id}&hl=en&gl=${region}`,{signal:AbortSignal.timeout(4500),redirect:'error'});
  if(!res.ok)throw Error('unavailable');
  const reader=res.body.getReader();const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2500000){await reader.cancel();throw Error('too_large');}chunks.push(Buffer.from(value));}
  status=parseAvailability(Buffer.concat(chunks).toString('utf8'),id,region);
 }catch{}
 if(fetchImpl===fetch){if(cache.size>=300)cache.delete(cache.keys().next().value);cache.set(key,{status,expires:Date.now()+(status==='unknown'?30000:300000)});}
 return status;
}
