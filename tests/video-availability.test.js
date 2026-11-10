import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAvailability,videoAvailability} from '../lib/video-availability.js';
import {fetchHighlights} from '../lib/youtube.js';
import {matchMessage} from '../lib/match-card.js';
const player=(id,countries)=>'var ytInitialPlayerResponse = '+JSON.stringify({videoDetails:{videoId:id,title:'Quotes " and braces }'},microformat:{playerMicroformatRenderer:{availableCountries:countries}}})+';';
test('availability is bound to the exact video and explicit country metadata',()=>{
 assert.equal(parseAvailability(player('gdRtRsSLbOU',['IT']),'gdRtRsSLbOU'),'blocked');
 assert.equal(parseAvailability(player('5b4BaFzojaI',['IT','IL']),'5b4BaFzojaI'),'allowed');
 assert.equal(parseAvailability(player('other',['IL']),'gdRtRsSLbOU'),'unknown');
 assert.equal(parseAvailability('captcha','gdRtRsSLbOU'),'unknown');
 assert.equal(parseAvailability(player('gdRtRsSLbOU',undefined),'gdRtRsSLbOU'),'unknown');
});
test('timeouts and oversized pages never count as available',async()=>{
 assert.equal(await videoAvailability('gdRtRsSLbOU',async()=>{throw Error('timeout');}),'unknown');
 assert.equal(await videoAvailability('gdRtRsSLbOU',async()=>new Response('x'.repeat(2500001))),'unknown');
});
const feed=items=>'<feed>'+items.map(([id,title])=>`<entry><yt:videoId>${id}</yt:videoId><title>${title}</title></entry>`).join('')+'</feed>';
test('region checking precedes deduplication, retaining the available version',async()=>{
 const xml=feed([['blocked0001','Italian | GENOA-MILAN | HIGHLIGHTS'],['allowed0001','English | GENOA-MILAN | HIGHLIGHTS']]);
 const fake=async url=>url.includes('/feeds/')?new Response(xml):new Response(player(new URL(url).searchParams.get('v'),url.includes('allowed')?['IL']:['IT']));
 const r=await fetchHighlights('test',50,fake,{checkRegion:'IL'});
 assert.deepEqual(r.highlights.map(v=>v.videoId),['allowed0001']);assert.equal(r.availabilityOmitted,1);
});
test('reported fixture uses only its verified club replacement and correct attribution',async()=>{
 const xml=feed([['gdRtRsSLbOU','Due Reti | FIORENTINA-JUVENTUS | HIGHLIGHTS']]);
 const fake=async url=>url.includes('/feeds/')?new Response(xml):new Response(player(new URL(url).searchParams.get('v'),url.includes('5b4BaFzojaI')?['IL']:['IT']));
 const r=await fetchHighlights('test',50,fake,{checkRegion:'IL'});
 assert.equal(r.highlights[0].videoId,'5b4BaFzojaI');
 assert.equal(matchMessage({key:'italy',league:'Serie A'},r.highlights[0]).card.source,'ACF Fiorentina · YouTube');
 const unknown=await fetchHighlights('test',50,async url=>new Response(url.includes('/feeds/')?xml:'consent required'),{checkRegion:'IL'});
 assert.equal(unknown.highlights.length,0);assert.equal(unknown.availabilityOmitted,1);
});

test('missing region metadata keeps unverified clips without restoring a known blocked link',async()=>{
 const xml=feed([['allowed0001','English | GENOA-MILAN | HIGHLIGHTS'],['gdRtRsSLbOU','Due Reti | FIORENTINA-JUVENTUS | HIGHLIGHTS']]);
 const result=await fetchHighlights('test',50,async url=>new Response(url.includes('/feeds/')?xml:'consent required'),{checkRegion:'IL'});
 assert.deepEqual(result.highlights.map(v=>v.videoId),['allowed0001']);
 assert.equal(result.highlights[0].availabilityUnverified,true);
 assert.match(matchMessage({league:'Serie A'},result.highlights[0]).text,/Availability in Israel is unverified/);
});
