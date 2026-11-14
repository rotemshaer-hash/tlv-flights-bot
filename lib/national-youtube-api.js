// Public, read-only YouTube Data API. No scraping proxy or account cookies.
const AGE=48*60*60*1000;
const uploads=new Map();
const responseCache=new Map();
const fresh=(date,now)=>Number.isFinite(Date.parse(date))&&Date.parse(date)<=now&&Date.parse(date)>=now-AGE;
export function availableInIsrael(video){
  if(video.status?.privacyStatus!=='public'||video.status?.uploadStatus!=='processed'||!video.contentDetails)return false;
  if(video.snippet?.liveBroadcastContent&&video.snippet.liveBroadcastContent!=='none')return false;
  if(video.contentDetails.contentRating?.ytRating==='ytAgeRestricted')return false;
  const r=video.contentDetails.regionRestriction||{};
  if(r.allowed!==undefined&&(!Array.isArray(r.allowed)||!r.allowed.includes('IL')))return false;
  if(r.blocked!==undefined&&(!Array.isArray(r.blocked)||r.blocked.includes('IL')))return false;
  return true;
}
async function api(resource,params,key,fetchImpl){
  const url=new URL('https://www.googleapis.com/youtube/v3/'+resource);
  for(const[k,v]of Object.entries(params))url.searchParams.set(k,String(v));
  // Keep the credential out of URLs, diagnostics and client responses.
  const res=await fetchImpl(url.href,{headers:{'x-goog-api-key':key,accept:'application/json'},signal:AbortSignal.timeout(3500),redirect:'error'});
  if(!res.ok)throw Error('youtube_api_unavailable');
  const reader=res.body.getReader(),chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2500000){await reader.cancel();throw Error('youtube_api_too_large');}chunks.push(Buffer.from(value));}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(data.error||!Array.isArray(data.items))throw Error('youtube_api_invalid_response');
  return data.items;
}
export async function fetchNationalYoutubeApi(channels,reviewed,key,accept,fetchImpl=fetch,now=Date.now()){
  if(!key)return null;
  const cacheKey=channels.map(c=>c.id).join(',');
  const old=responseCache.get(cacheKey);
  if(fetchImpl===fetch&&old?.expires>now)return old.videos.filter(v=>fresh(v.published,now));
  const byChannel=new Map(channels.map(c=>[c.id,c]));
  const playlistStore=fetchImpl===fetch?uploads:new Map();
  const candidates=new Map(reviewed.filter(v=>fresh(v.published,now)).map(v=>[v.videoId,v]));
  const active=channels.filter(c=>!c.reviewedOnly);
  const missing=active.filter(c=>!playlistStore.has(c.id)||playlistStore.get(c.id).expires<=now);
  if(missing.length){
    const items=await api('channels',{part:'contentDetails',id:missing.map(c=>c.id).join(','),maxResults:50},key,fetchImpl);
    for(const item of items){const playlist=item.contentDetails?.relatedPlaylists?.uploads;if(missing.some(c=>c.id===item.id)&&/^[\w-]+$/.test(playlist||''))playlistStore.set(item.id,{playlist,expires:now+86400000});}
  }
  const lists=await Promise.allSettled(active.map(async channel=>{
    const playlist=playlistStore.get(channel.id)?.playlist;if(!playlist)return [];
    const items=await api('playlistItems',{part:'snippet,contentDetails',playlistId:playlist,maxResults:50},key,fetchImpl);
    return items.flatMap(item=>{
      const videoId=item.contentDetails?.videoId,s=item.snippet,published=item.contentDetails?.videoPublishedAt;
      if(!/^[\w-]{11}$/.test(videoId||'')||!fresh(published,now)||!accept(s?.title||'',channel))return [];
      return [{videoId,channelId:channel.id,title:s.title,published}];
    }).slice(0,10);
  }));
  if(lists.length&&!lists.some(r=>r.status==='fulfilled'))throw Error('youtube_api_unavailable');
  for(const item of lists.filter(r=>r.status==='fulfilled').flatMap(r=>r.value))if(!candidates.has(item.videoId))candidates.set(item.videoId,item);
  const ids=[...candidates.keys()],batches=[];
  for(let i=0;i<ids.length;i+=50)batches.push(ids.slice(i,i+50));
  const details=(await Promise.all(batches.map(ids=>api('videos',{part:'snippet,contentDetails,status',id:ids.join(',')},key,fetchImpl)))).flat();
  const videos=[];
  for(const video of details){
    const candidate=candidates.get(video.id),s=video.snippet,channel=byChannel.get(s?.channelId);
    if(!candidate||!channel||s.channelId!==candidate.channelId||!fresh(s.publishedAt,now)||!availableInIsrael(video))continue;
    if(!accept(s.title,channel,candidate))continue;
    // Reviewed-only publishers contribute only exact independently checked ids.
    if(channel.reviewedOnly&&!reviewed.some(v=>v.videoId===video.id&&v.channelId===channel.id))continue;
    videos.push({id:video.id,videoId:video.id,title:candidate.displayTitle||s.title,url:`https://youtu.be/${video.id}`,published:s.publishedAt,matchDate:candidate.matchDate||null,source:channel.source||`${channel.name} · YouTube`,requiresRegistration:false});
  }
  if(fetchImpl===fetch){if(responseCache.size>4)responseCache.clear();responseCache.set(cacheKey,{videos,expires:now+300000});}
  return videos;
}
