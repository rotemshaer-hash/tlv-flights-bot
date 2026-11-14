import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fetchNationalYoutubeApi} from '../lib/national-youtube-api.js';
test('checks all recent playlist candidates before rejecting blocked videos',async()=>{
 const now=Date.parse('2026-11-14T19:30:00Z'),published='2026-11-14T12:00:00Z';
 const ids=Array.from({length:15},(_,i)=>'video'+String(i).padStart(6,'0'));
 const result=await fetchNationalYoutubeApi([{id:'owner',name:'Federation'}],[],'test',()=>true,async url=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/channels'))return Response.json({items:[{id:'owner',contentDetails:{relatedPlaylists:{uploads:'UUowner'}}}]});
  if(u.pathname.endsWith('/playlistItems'))return Response.json({items:ids.map(videoId=>({snippet:{title:'Highlights'},contentDetails:{videoId,videoPublishedAt:published}}))});
  const requested=u.searchParams.get('id').split(',');
  return Response.json({items:requested.map(id=>({id,snippet:{channelId:'owner',title:'Highlights',publishedAt:published,liveBroadcastContent:'none'},status:{privacyStatus:'public',uploadStatus:'processed'},contentDetails:ids.indexOf(id)<10?{regionRestriction:{blocked:['IL']}}:{duration:'PT3M'}}))});
 },now);
 assert.deepEqual(result.map(v=>v.id),ids.slice(10));
});
