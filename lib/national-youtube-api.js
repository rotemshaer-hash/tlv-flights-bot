// Public, read-only YouTube Data API. No scraping proxy or account cookies.
const AGE=48*60*60*1000;
const uploads=new Map();
const responseCache=new Map();
const fresh=(date,now)=>Number.isFinite(Date.parse(date))&&Date.parse(date)<=now&&Date.parse(date)>=now-AGE;
function availabilityRejection(video){
  if(!video.status||!video.contentDetails)return 'unavailable';
  if(video.status.privacyStatus!=='public')return 'private';
  if(video.status.uploadStatus!=='processed')return 'unavailable';
  if(video.snippet?.liveBroadcastContent&&video.snippet.liveBroadcastContent!=='none')return 'live';
  if(video.contentDetails.contentRating?.ytRating==='ytAgeRestricted')return 'age-restricted';
  const r=video.contentDetails.regionRestriction||{};
  if(r.allowed!==undefined&&(!Array.isArray(r.allowed)||!r.allowed.includes('IL')))return 'region-blocked';
  if(r.blocked!==undefined&&(!Array.isArray(r.blocked)||r.blocked.includes('IL')))return 'region-blocked';
  return null;
}
export function availableInIsrael(video){return availabilityRejection(video)===null;}
// Details for up to 50 videos in one quota unit; only those viewable in Israel come back.
export async function israelAvailableVideos(ids,key,fetchImpl=fetch){
  if(!key||!ids.length)return [];
  const {items}=await api('videos',{part:'snippet,contentDetails,status',id:ids.slice(0,50).join(',')},key,fetchImpl,AbortSignal.timeout(6000));
  return items.filter(availableInIsrael);
}
async function api(resource,params,key,fetchImpl,deadline){
  const url=new URL('https://www.googleapis.com/youtube/v3/'+resource);
  for(const[k,v]of Object.entries(params))url.searchParams.set(k,String(v));
  // Keep the credential out of URLs, diagnostics and client responses.
  const res=await fetchImpl(url.href,{headers:{'x-goog-api-key':key,accept:'application/json'},signal:AbortSignal.any([AbortSignal.timeout(3500),deadline]),redirect:'error'});
  if(!res.ok)throw Error('youtube_api_unavailable');
  const reader=res.body.getReader(),chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2500000){await reader.cancel();throw Error('youtube_api_too_large');}chunks.push(Buffer.from(value));}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(data.error||!Array.isArray(data.items))throw Error('youtube_api_invalid_response');
  return data;
}
// Bound discovery work: at most 150 recent uploads per publisher, with four
// concurrent requests. Reaching a bound is reported rather than called complete.
const PAGE_LIMIT=3;
async function mapBounded(items,fn){
  const results=new Array(items.length);let cursor=0;
  await Promise.all(Array.from({length:Math.min(4,items.length)},async()=>{
    while(cursor<items.length){const index=cursor++;try{results[index]={status:'fulfilled',value:await fn(items[index])};}catch{results[index]={status:'rejected'};}}
  }));
  return results;
}
export async function fetchNationalYoutubeApi(channels,reviewed,key,accept,fetchImpl=fetch,now=Date.now(),report=()=>{}){
  if(!key)return null;
  const cacheKey=channels.map(c=>c.id).join(',');
  const old=responseCache.get(cacheKey);
  if(fetchImpl===fetch&&old?.expires>now){report(old.health);return old.videos.filter(v=>fresh(v.published,now));}
  const byChannel=new Map(channels.map(c=>[c.id,c]));
  const playlistStore=fetchImpl===fetch?uploads:new Map();
  const candidates=new Map(reviewed.filter(v=>fresh(v.published,now)).map(v=>[v.videoId,v]));
  const active=[...byChannel.values()].filter(c=>!c.reviewedOnly);
  const missing=active.filter(c=>!playlistStore.has(c.id)||playlistStore.get(c.id).expires<=now);
  const deadline=AbortSignal.timeout(20000),discoveryDeadline=AbortSignal.timeout(14000);
  const health={channels:active.length,failedChannels:[],truncatedChannels:[],failedVideoBatches:0,playlistPages:0};
  const channelBatches=[];
  for(let i=0;i<missing.length;i+=50)channelBatches.push(missing.slice(i,i+50));
  await mapBounded(channelBatches,async batch=>{
    const {items}=await api('channels',{part:'contentDetails',id:batch.map(c=>c.id).join(','),maxResults:50},key,fetchImpl,discoveryDeadline);
    for(const item of items){const playlist=item.contentDetails?.relatedPlaylists?.uploads;if(batch.some(c=>c.id===item.id)&&/^[\w-]+$/.test(playlist||''))playlistStore.set(item.id,{playlist,expires:now+86400000});}
  });
  const lists=await mapBounded(active,async channel=>{
    const playlist=playlistStore.get(channel.id)?.playlist;
    if(!playlist){health.failedChannels.push(channel.id);return [];}
    const found=[];let pageToken;const seen=new Set();
    for(let page=0;page<PAGE_LIMIT;page++){
      let data;
      try{data=await api('playlistItems',{part:'snippet,contentDetails',playlistId:playlist,maxResults:50,...(pageToken?{pageToken}:{})},key,fetchImpl,discoveryDeadline);health.playlistPages++;}
      catch{health.failedChannels.push(channel.id);break;}
      for(const item of data.items){
        const videoId=item.contentDetails?.videoId,s=item.snippet,published=item.contentDetails?.videoPublishedAt;
        if(!/^[\w-]{11}$/.test(videoId||'')||!fresh(published,now)||!accept(s?.title||'',channel))continue;
        found.push({videoId,channelId:channel.id,title:s.title,published});
      }
      // Upload playlists are newest first. A whole dated page outside the
      // window ends discovery; a mixed page may still have fresh items next.
      const allOld=data.items.length>0&&data.items.every(item=>{
        const date=Date.parse(item.contentDetails?.videoPublishedAt);
        return Number.isFinite(date)&&date<now-AGE;
      });
      if(!data.nextPageToken||allOld)break;
      if(page===PAGE_LIMIT-1||seen.has(data.nextPageToken)){health.truncatedChannels.push(channel.id);break;}
      seen.add(data.nextPageToken);pageToken=data.nextPageToken;
    }
    return found;
  });
  lists.forEach((result,i)=>{if(result.status==='rejected')health.failedChannels.push(active[i].id);});
  for(const item of lists.filter(r=>r.status==='fulfilled').flatMap(r=>r.value))if(!candidates.has(item.videoId))candidates.set(item.videoId,item);
  const ids=[...candidates.keys()],batches=[];
  for(let i=0;i<ids.length;i+=50)batches.push(ids.slice(i,i+50));
  const detailResults=await mapBounded(batches,async ids=>(await api('videos',{part:'snippet,contentDetails,status',id:ids.join(',')},key,fetchImpl,deadline)).items);
  health.failedVideoBatches=detailResults.filter(r=>r.status==='rejected').length;
  health.status=health.failedChannels.length||health.truncatedChannels.length||health.failedVideoBatches?'partial':'ok';
  health.candidates=candidates.size;health.rejected=[];
  const details=detailResults.filter(r=>r.status==='fulfilled').flatMap(r=>r.value),videos=[],seenDetails=new Set();
  const reject=(candidate,reason)=>health.rejected.push({id:candidate.videoId,title:candidate.displayTitle||candidate.title||'',reason});
  for(const video of details){
    const candidate=candidates.get(video.id),s=video.snippet,channel=byChannel.get(s?.channelId);
    if(!candidate||seenDetails.has(video.id))continue;
    seenDetails.add(video.id);
    let reason;
    if(!channel||s.channelId!==candidate.channelId)reason='mismatch';
    else if(!fresh(s.publishedAt,now))reason='stale';
    else reason=availabilityRejection(video);
    if(!reason&&!accept(s.title,channel,candidate))reason='not-recap';
    // Reviewed-only publishers contribute only exact independently checked ids.
    if(!reason&&channel.reviewedOnly&&!reviewed.some(v=>v.videoId===video.id&&v.channelId===channel.id))reason='mismatch';
    if(reason){reject(candidate,reason);continue;}
    videos.push({id:video.id,videoId:video.id,title:candidate.displayTitle||s.title,url:`https://youtu.be/${video.id}`,published:s.publishedAt,matchDate:candidate.matchDate||null,source:channel.source||`${channel.name} · YouTube`,requiresRegistration:false});
  }
  const failedIds=new Set(detailResults.flatMap((r,i)=>r.status==='rejected'?batches[i]:[]));
  for(const [id,candidate]of candidates)if(!seenDetails.has(id))reject(candidate,failedIds.has(id)?'validation-unavailable':'unavailable');
  report(health);
  // Never fall back to unchecked snapshots after a partial successful API
  // response: unavailable candidates remain unavailable until revalidated.
  if(fetchImpl===fetch&&health.status==='ok'){if(responseCache.size>4)responseCache.clear();responseCache.set(cacheKey,{videos,health,expires:now+300000});}
  return videos;
}
