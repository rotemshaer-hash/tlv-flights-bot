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
 assert.equal((await verifyChampionsRecaps([{url:v.url,title:v.title}],blocked,now+25*3600000,['ריאל מדריד','פ.ס.וו איינדהובן']))[0].published,undefined);
 // An unknown entry the VOD site refuses to show us stays listed, undated,
 // when its headline names two of this season's clubs.
 const teams=['קומו','א.א.ק אתונה','ריאל מדריד','אתלטיקו מדריד','ארסנל','בורוסיה דורטמונד'];
 const como={url:'https://vod.sport5.co.il/?Vc=893&Vi=999',title:'קומו ניצחה 0:2 את א.א.ק'};
 assert.deepEqual(await verifyChampionsRecaps([como],blocked,now,teams),[como]);
 // Real headlines: another league's game from the same widget, and a title naming one club only.
 assert.equal((await verifyChampionsRecaps([{url:'https://vod.sport5.co.il/?Vc=893&Vi=998',title:'בישול אדיר לגלוך: 0:3 לאייאקס על דן האג'}],blocked,now,teams)).length,0);
 assert.equal((await verifyChampionsRecaps([{url:'https://vod.sport5.co.il/?Vc=893&Vi=997',title:'ריאל ניצחה 1:2 את סלטה'}],blocked,now,teams)).length,0);
 assert.equal((await verifyChampionsRecaps([{url:v.url}],async()=>new Response('<html>not a recap</html>',{headers:{'content-type':'text/html'}}),now)).length,0);
});

test('the matchday fixture widget gives the clubs; shared name words count for neither club',async()=>{
 const {championsTeams}=await import('../lib/match-sources.js');const {championsClubsNamed}=await import('../lib/sport5-recaps.js');
 const row=(h,g)=>`<tr><td><a href="javascript:void(0);" id="x_ancHostTeam_0">${h}</a> - <a href="https://www.sport5.co.il/team.aspx?FolderID=1" id="x_ancGuestTeam_0">${g}</a></td></tr>`;
 const html='<div data-ajax-id="cycle-games-12290"><table>'+row('ריאל מדריד','פ.ס.וו איינדהובן')+row("מנצ'סטר סיטי",'נאפולי')+row('אתלטיקו מדריד','ויקינג')+'</table></div><a href="https://www.sport5.co.il/team.aspx?FolderID=9" id="other_ancHostTeam_0">not a fixture</a>';
 const teams=championsTeams(html);
 assert.deepEqual(teams,['ריאל מדריד','פ.ס.וו איינדהובן',"מנצ'סטר סיטי",'נאפולי','אתלטיקו מדריד','ויקינג']);
 assert.equal(championsClubsNamed('ממשיכה במומנטום השלילי: 2:2 בין סיטי לנאפולי',teams),2);
 assert.equal(championsClubsNamed('בלינגהאם כבש שער אדיר, ריאל רמסה את פ.ס.וו',teams),2);
 assert.equal(championsClubsNamed('דרבי מדריד',teams),0);
});

test('a Sport 5 nickname counts as the club (בארסה is Barcelona)',async()=>{
 const blocked=async()=>new Response('',{status:403});
 const v={url:'https://vod.sport5.co.il/?Vc=893&Vi=568999',title:'צמד לגורדון: 1:4 גדול לבארסה על סבאח'};
 assert.deepEqual(await verifyChampionsRecaps([v],blocked,Date.parse('2026-11-25T20:00:00Z'),['סבאח','ברצלונה']),[v]);
});

test('the title holder is PSG this season ("אלופת אירופה")', async () => {
  const {teamsIn} = await import('../lib/ucl-clubs.js');
  assert.deepEqual(teamsIn('רומא עצרה את אלופת אירופה בביתה', true), ['psg', 'roma']);
});
