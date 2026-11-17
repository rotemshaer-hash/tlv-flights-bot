import {test} from 'node:test';
import assert from 'node:assert/strict';
import {availableInIsrael,fetchNationalYoutubeApi} from '../lib/national-youtube-api.js';
import {fetchNationalHighlights} from '../lib/national-highlights.js';
const now=Date.parse('2026-11-14T19:30:00Z');
const owner='UCnationalOwner';
const publicVideo=id=>({id,snippet:{channelId:owner,title:'England 2-1 Croatia | Highlights',publishedAt:'2026-11-14T12:00:00Z',liveBroadcastContent:'none'},status:{privacyStatus:'public',uploadStatus:'processed'},contentDetails:{duration:'PT3M'}});
const json=items=>Response.json({items});
test('API region rules reject genuine blocks, private uploads, live and age-restricted content',()=>{
 const v=publicVideo('openvideo01');assert.ok(availableInIsrael(v));
 for(const change of [{regionRestriction:{allowed:[]}},{regionRestriction:{allowed:['GB']}},{regionRestriction:{blocked:['IL']}},{contentRating:{ytRating:'ytAgeRestricted'}}])assert.equal(availableInIsrael({...v,contentDetails:{...v.contentDetails,...change}}),false);
 assert.ok(availableInIsrael({...v,contentDetails:{regionRestriction:{blocked:[]}}}));
 assert.equal(availableInIsrael({...v,status:{...v.status,privacyStatus:'private'}}),false);
 assert.equal(availableInIsrael({...v,snippet:{...v.snippet,liveBroadcastContent:'upcoming'}}),false);
});
test('API discovers uploads and batches details without putting the credential in URLs',async()=>{
 const ids=['openvideo01','blocked0001','private0001','wrongchan01','oldvideo001'];let details=0;
 const fetcher=async(url,options)=>{
  const u=new URL(url);assert.equal(u.origin,'https://www.googleapis.com');assert.ok(!u.searchParams.has('key'));assert.equal(options.headers['x-goog-api-key'],'test-credential');
  if(u.pathname.endsWith('/channels'))return json([{id:owner,contentDetails:{relatedPlaylists:{uploads:'UUuploads'}}}]);
  if(u.pathname.endsWith('/playlistItems'))return json(ids.map(id=>({snippet:{title:'England 2-1 Croatia | Highlights'},contentDetails:{videoId:id,videoPublishedAt:'2026-11-14T12:00:00Z'}})));
  assert.ok(u.pathname.endsWith('/videos'));details++;
  return json(ids.map(id=>{const v=publicVideo(id);if(id==='blocked0001')v.contentDetails.regionRestriction={allowed:['GB']};if(id==='private0001')v.status.privacyStatus='private';if(id==='wrongchan01')v.snippet.channelId='untrusted';if(id==='oldvideo001')v.snippet.publishedAt='2026-10-01';return v;}));
 };
 const result=await fetchNationalYoutubeApi([{id:owner,name:'National team'}],[],'test-credential',()=>true,fetcher,now);
 assert.deepEqual(result.map(v=>v.id),['openvideo01']);assert.equal(details,1);
 assert.equal(await fetchNationalYoutubeApi([],[],'',()=>true,()=>assert.fail('no-key request'),now),null);
});
test('API never crawls reviewed-only publishers or admits another video from their channel',async()=>{
 const video=publicVideo('openvideo01');const reviewed=[{videoId:video.id,channelId:owner,title:video.snippet.title,published:video.snippet.publishedAt}];
 const result=await fetchNationalYoutubeApi([{id:owner,name:'Reviewed publisher',reviewedOnly:true}],reviewed,'test',()=>true,async url=>{
  assert.ok(new URL(url).pathname.endsWith('/videos'));return json([video,publicVideo('notreviewed')]);
 },now);
 assert.deepEqual(result.map(v=>v.id),[video.id]);
});
for(const missingChannels of [false,true])test(`${missingChannels?'partial':'complete'} API regional denial cannot fall back to a reviewed bot-challenge snapshot`,async()=>{
 let scraped=false;
 const result=await fetchNationalHighlights(50,async url=>{
  const u=new URL(url);
  if(u.hostname==='www.googleapis.com'){
   if(u.pathname.endsWith('/channels'))return json(missingChannels?[]:u.searchParams.get('id').split(',').map(id=>({id,contentDetails:{relatedPlaylists:{uploads:'UU'+id}}})));
   if(u.pathname.endsWith('/playlistItems'))return json([]);
   const v=publicVideo('x-L0LGxbMIo');v.snippet.channelId='UCVoNfzLtczc_TV8-xKjcmKg';v.contentDetails.regionRestriction={blocked:['IL']};return json([v]);
  }
  if(u.hostname==='www.youtube.com')scraped=true;
  throw Error('other source unavailable');
 },null,now,'test');
 assert.equal(scraped,false,'API results must not be retried through scraper snapshots');
 assert.ok(!result.highlights.some(v=>v.id==='x-L0LGxbMIo'));
 const health=result.sourceHealth.find(v=>v.source==='youtube-data-api');
 assert.equal(health.status,missingChannels?'partial':'ok');
 assert.equal(health.failedChannels.length>0,missingChannels);
});

test('discovery follows recent upload pages and keeps earlier candidates when a later page fails',async()=>{
 let pages=0,health;
 const result=await fetchNationalYoutubeApi([{id:owner,name:'Team'}],[],'test',()=>true,async url=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/channels'))return json([{id:owner,contentDetails:{relatedPlaylists:{uploads:'UUuploads'}}}]);
  if(u.pathname.endsWith('/playlistItems')){
   pages++;
   if(pages===3)return new Response('',{status:503});
   const id=pages===1?'openvideo01':'openvideo02';
   return Response.json({items:[{snippet:{title:'Highlights'},contentDetails:{videoId:id,videoPublishedAt:'2026-11-14T12:00:00Z'}}],nextPageToken:'page'+pages});
  }
  return json(u.searchParams.get('id').split(',').map(publicVideo));
 },now,h=>health=h);
 assert.deepEqual(result.map(v=>v.id),['openvideo01','openvideo02']);
 assert.equal(pages,3);assert.equal(health.status,'partial');assert.deepEqual(health.failedChannels,[owner]);
});

test('discovery bounds pagination and reports truncation without discarding verified videos',async()=>{
 let pages=0,health;
 const result=await fetchNationalYoutubeApi([{id:owner,name:'Team'}],[],'test',()=>true,async url=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/channels'))return json([{id:owner,contentDetails:{relatedPlaylists:{uploads:'UUuploads'}}}]);
  if(u.pathname.endsWith('/playlistItems')){
   pages++;return Response.json({items:[{snippet:{title:'Highlights'},contentDetails:{videoId:'openvideo01',videoPublishedAt:'2026-11-14T12:00:00Z'}}],nextPageToken:'page'+pages});
  }
  return json([publicVideo('openvideo01')]);
 },now,h=>health=h);
 assert.equal(result.length,1);assert.equal(pages,3);assert.deepEqual(health.truncatedChannels,[owner]);assert.equal(health.status,'partial');
});

test('channel lookup batches above 50 and a failed batch does not erase another channel',async()=>{
 const channels=Array.from({length:51},(_,i)=>({id:i?'UCchannel'+i:owner,name:'Team'}));let lookups=0,health;
 const result=await fetchNationalYoutubeApi(channels,[],'test',()=>true,async url=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/channels')){
   lookups++;const ids=u.searchParams.get('id').split(',');assert.ok(ids.length<=50);
   if(ids.length===1)return new Response('',{status:503});
   return json(ids.map(id=>({id,contentDetails:{relatedPlaylists:{uploads:'UU'+id}}})));
  }
  if(u.pathname.endsWith('/playlistItems'))return json(u.searchParams.get('playlistId')==='UU'+owner?[{snippet:{title:'Highlights'},contentDetails:{videoId:'openvideo01',videoPublishedAt:'2026-11-14T12:00:00Z'}}]:[]);
  return json([publicVideo('openvideo01')]);
 },now,h=>health=h);
 assert.equal(lookups,2);assert.equal(result.length,1);assert.deepEqual(health.failedChannels,['UCchannel50']);assert.equal(health.status,'partial');
});

test('a failed video detail batch preserves independently validated batches',async()=>{
 const ids=Array.from({length:51},(_,i)=>String(i).padStart(11,'0'));let health;
 const reviewed=ids.map(videoId=>({videoId,channelId:owner,published:'2026-11-14T12:00:00Z'}));
 const result=await fetchNationalYoutubeApi([{id:owner,name:'Team',reviewedOnly:true}],reviewed,'test',()=>true,async url=>{
  const batch=new URL(url).searchParams.get('id').split(',');
  return batch.length===1?new Response('',{status:503}):json(batch.map(publicVideo));
 },now,h=>health=h);
 assert.equal(result.length,50);assert.equal(health.failedVideoBatches,1);assert.equal(health.status,'partial');
});

test('a wholly old page ends pagination without labeling normal window completion partial',async()=>{
 let pages=0,health;
 await fetchNationalYoutubeApi([{id:owner,name:'Team'}],[],'test',()=>true,async url=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/channels'))return json([{id:owner,contentDetails:{relatedPlaylists:{uploads:'UUuploads'}}}]);
  assert.ok(u.pathname.endsWith('/playlistItems'));pages++;
  return Response.json({items:[{snippet:{title:'Highlights'},contentDetails:{videoId:'openvideo01',videoPublishedAt:'2026-10-14T12:00:00Z'}}],nextPageToken:'oldpage'});
 },now,h=>health=h);
 assert.equal(pages,1);assert.equal(health.status,'ok');
});

test('diagnostics explain candidate rejection without exposing credentials or raw API errors',async()=>{
 const changes={
  openvideo01:()=>{},
  blocked0001:v=>v.contentDetails.regionRestriction={blocked:['IL']},
  private0001:v=>v.status.privacyStatus='private',
  agevideo001:v=>v.contentDetails.contentRating={ytRating:'ytAgeRestricted'},
  livevideo01:v=>v.snippet.liveBroadcastContent='live',
  wrongchan01:v=>v.snippet.channelId='untrusted',
  oldvideo001:v=>v.snippet.publishedAt='2026-10-01',
  notrecap001:v=>v.snippet.title='Post match interview',
  unready0001:v=>v.status.uploadStatus='uploaded',
  missing0001:()=>{},
 };
 const ids=Object.keys(changes);let health;
 const result=await fetchNationalYoutubeApi([{id:owner,name:'Team'}],[],'never-expose-key',(title)=>title.includes('Highlights'),async url=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/channels'))return json([{id:owner,contentDetails:{relatedPlaylists:{uploads:'UUuploads'}}}]);
  if(u.pathname.endsWith('/playlistItems'))return json(ids.map(videoId=>({snippet:{title:'Public Highlights'},contentDetails:{videoId,videoPublishedAt:'2026-11-14T12:00:00Z'}})));
  return json(ids.filter(id=>id!=='missing0001').map(id=>{const v=publicVideo(id);changes[id](v);return v;}));
 },now,h=>health=h);
 assert.deepEqual(result.map(v=>v.id),['openvideo01']);assert.equal(health.candidates,10);
 assert.deepEqual(Object.fromEntries(health.rejected.map(v=>[v.id,v.reason])),{
  blocked0001:'region-blocked',private0001:'private',agevideo001:'age-restricted',livevideo01:'live',wrongchan01:'mismatch',oldvideo001:'stale',notrecap001:'not-recap',unready0001:'unavailable',missing0001:'unavailable',
 });
 assert.ok(health.rejected.every(v=>v.title==='Public Highlights'));
 assert.ok(!JSON.stringify(health).includes('never-expose-key'));
 let failureHealth;
 await fetchNationalYoutubeApi([{id:owner,name:'Team',reviewedOnly:true}],[{videoId:'openvideo01',channelId:owner,title:'Public Highlights',published:'2026-11-14T12:00:00Z'}],'never-expose-key',()=>true,async()=>{throw Error('API rejected never-expose-key raw detail');},now,h=>failureHealth=h);
 assert.deepEqual(failureHealth.rejected,[{id:'openvideo01',title:'Public Highlights',reason:'validation-unavailable'}]);
 assert.ok(!JSON.stringify(failureHealth).includes('never-expose-key'));
 assert.ok(!JSON.stringify(failureHealth).includes('raw detail'));
});
