import{test}from'node:test';
import assert from'node:assert/strict';
import{parseMatchPage,fetchLeagueHighlights}from'../lib/match-sources.js';
import{parseChampionsRecap,verifyChampionsRecaps,recapHeadline}from'../lib/sport5-recaps.js';
const now=Date.parse('2026-11-25T00:00:00Z');
const url='https://vod.sport5.co.il/?Vc=893&Vi=568817';
const fixture=(keywords='כדורגל עולמי, ליגת האלופות',extra={})=>'<meta name="keywords" content="'+keywords+'"><script type="application/ld+json">'+JSON.stringify({'@type':'VideoObject',name:'ריאל רמסה את פ.ס.וו',description:'תקציר: ריאל מדריד - פ.ס.וו',uploadDate:'2026-11-25 00:12:30 +02:00',contentUrl:'https://playern.sport5.co.il/vidclean/sportsvid/player.html',...extra})+'</script>';
test('scoreless recap titles survive discovery; image alt does not replace the per-video headline',()=>{
 const html='<div class="video-holder"><a href="'+url+'"><img alt="wrong reused title"></a><div class="descHomepageLeftSide"><a href="'+url+'">ריאל רמסה את פ.ס.וו</a></div></div>';
 assert.equal(parseMatchPage('champions',html).highlights[0].title,'ריאל רמסה את פ.ס.וו');
 assert.equal(parseChampionsRecap(fixture(),{url},now).published,'2026-11-24T22:12:30.000Z');
});
test('rejects other competitions, old clips, undated news and arbitrary players',()=>{
 for(const html of [fixture('כדורגל עולמי, ליגה צרפתית'),fixture('כדורסל, ליגת האלופות'),fixture(undefined,{uploadDate:'2026-11-10T12:00:00Z'}),fixture(undefined,{description:'ראיון עם המאמן'}),fixture(undefined,{contentUrl:'https://example.com/player'}),fixture(undefined,{uploadDate:null})])assert.equal(parseChampionsRecap(html,{url},now),null);
});
test('one failed VOD page does not erase another valid recap',async()=>{
 const good={url},bad={url:'https://vod.sport5.co.il/?Vc=893&Vi=1'};
 const result=await verifyChampionsRecaps([bad,good],async u=>{if(u===bad.url)throw Error('offline');return new Response(fixture(),{headers:{'content-type':'text/html'}})},now);
 assert.deepEqual(result.map(v=>v.url),[url]);
});
test('recalled wrong-league entries are filtered before serving Champions League',async()=>{
 const wrong='https://vod.sport5.co.il/?Vc=893&Vi=2';
 const pool={query:async()=>({rows:[{url,title:'ריאל',published:null},{url:wrong,title:'פריז אנזה',published:null}]})};
 const fetchImpl=async u=>new Response(u.includes('liga.aspx')?'<a href="'+url+'">ריאל רמסה את פ.ס.וו</a>':fixture(u===wrong?'כדורגל עולמי, ליגה צרפתית':undefined),{headers:{'content-type':'text/html'}});
 const result=await fetchLeagueHighlights({key:'champions'},15,fetchImpl,{pool,now});
 assert.deepEqual(result.highlights.map(v=>v.url),[url]);
});

test('Hebrew win headlines use an unambiguous isolated winner-first score',()=>{
 assert.equal(recapHeadline('0:2 לבטיס על סלובן ברטיסלאבה'),'בטיס ניצחה את סלובן ברטיסלאבה \u20662–0\u2069');
 assert.equal(recapHeadline('ממשיכה במומנטום השלילי: 2:2 בין סיטי לנאפולי'),'ממשיכה במומנטום השלילי: 2:2 בין סיטי לנאפולי');
});


test('reviewed publisher metadata bridges only a temporary 403 and expires',async()=>{
 const {REVIEWED}=await import('../lib/sport5-reviewed.js');
 const v=REVIEWED[0],now=Date.parse(v.verifiedAt)+1000;
 const blocked=async()=>new Response('',{status:403});
 assert.equal((await verifyChampionsRecaps([{url:v.url}],blocked,now)).length,1);
 assert.equal((await verifyChampionsRecaps([{url:v.url}],blocked,now+25*3600000))[0].published,undefined);
 // An unknown entry the VOD site refuses to show us stays listed, undated.
 assert.deepEqual(await verifyChampionsRecaps([{url:'https://vod.sport5.co.il/?Vc=893&Vi=999',title:'קומו ניצחה 2:0'}],blocked,now),[{url:'https://vod.sport5.co.il/?Vc=893&Vi=999',title:'קומו ניצחה 2:0'}]);
 assert.equal((await verifyChampionsRecaps([{url:v.url}],async()=>new Response('<html>not a recap</html>',{headers:{'content-type':'text/html'}}),now)).length,0);
});
