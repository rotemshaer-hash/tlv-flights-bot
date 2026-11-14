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
test('successful API regional denial cannot fall back to a reviewed bot-challenge snapshot',async()=>{
 const result=await fetchNationalHighlights(50,async url=>{
  const u=new URL(url);
  if(u.hostname==='www.googleapis.com'){
   if(u.pathname.endsWith('/channels'))return json([]);
   const v=publicVideo('x-L0LGxbMIo');v.snippet.channelId='UCVoNfzLtczc_TV8-xKjcmKg';v.contentDetails.regionRestriction={blocked:['IL']};return json([v]);
  }
  if(u.hostname==='www.youtube.com')assert.fail('successful API must not recheck through scraper');
  throw Error('other source unavailable');
 },null,now,'test');
 assert.ok(!result.highlights.some(v=>v.id==='x-L0LGxbMIo'));
 assert.ok(result.sourceHealth.some(v=>v.source==='youtube-data-api'&&v.status==='ok'));
});
