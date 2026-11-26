import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blogLinks, parseBlog, blogFill } from '../lib/sport5-blog.js';
import { teamsIn } from '../lib/ucl-clubs.js';

const player = name => `https://watch.sport5.co.il?src=https://sport5api.akamaized.net/Redirector/sport5/manifest/${name}/HLS/playlist.m3u8&amp;live=False`;
const post = (time, heading, body, name) => `<div style="font-size:14px;width:98%"><div class="tblRtColumn"><div class="dakadate"><h2>${time}</h2></div></div>
  <div><p><strong>${heading}</strong>${body}</p>${name ? `<div class="video-div day-events"><iframe src="${player(name)}"></iframe></div>` : ''}</div></div>`;
// Real headlines and file names from Sport 5's live blog of 24.11.2026.
const BLOG = `<div class="table_cont_daka"><div>
 ${post('25.11.26 - 00:08', "מנצ'סטר סיטי - נאפולי 2:2", 'זה היה משחק של מחצית אחת', '14-06N_VO_TAK_CITY_241126')}
 ${post('25.11.26 - 00:07', 'קומו - א.א.ק אתונה 0:1', 'החבורה של ססק פברגאס', '14-09N_VO_TAK_COMO_241126')}
 ${post('25.11.26 - 00:04', 'פיינורד - פורטו 1:0', 'שער אחד קיבלנו ברוטרדם', '14-12N_VO_TAK_FEYENOORD_241126')}
 ${post('25.11.26 - 00:03', 'לייפציג - לאנס 1:3', 'גם הפגרה הארוכה לא עזרה', '14-12N_VO_TAK_FEYENOORD_241126')}
 ${post('24.11.26 - 22:14', 'בדקה ה-9, לייפציג כבר ב-0:2 על לאנס!', 'אחרי התשיעייה שספגה מקומו', '20_RBL_241126')}
 ${post('24.11.26 - 22:03', 'כבר בדקה ה-2, שער ראשון!', 'פורטו עלתה ל-0:1 על פיינורד.', '10_PROTO_241126')}
 ${post('24.11.26 - 21:00', 'כל התוצאות', 'ארסנל - בורוסיה דורטמונד 1:1', '')}
</div></div>`;

test('live-blog posts become dated recaps and goal clips; a recap file reused under another game is dropped', () => {
  const posts = parseBlog(BLOG);
  assert.deepEqual(posts.map(p => [p.kind, p.title, p.teams.join('+')]), [
    ['recap', "מנצ'סטר סיטי - נאפולי 2:2", 'man-city+napoli'],
    ['recap', 'קומו - א.א.ק אתונה 0:1', 'como+aek'],
    ['recap', 'פיינורד - פורטו 1:0', 'feyenoord+porto'],
    ['goal', 'בדקה ה-9, לייפציג כבר ב-0:2 על לאנס!', 'leipzig+lens'],
    ['goal', 'כבר בדקה ה-2, שער ראשון!', 'feyenoord+porto'],
  ]);
  assert.equal(posts[1].published, '2026-11-24T22:07:00.000Z');
  assert.ok(new URL(posts[1].url).hostname === 'watch.sport5.co.il');
});

test('a recap is told by its scoreline heading, whatever Sport 5 names the file (25.11.2026)', () => {
  const night = `<div class="table_cont_daka"><div>
 ${post('26.11.26 - 00:05', "קלאב ברוז' - ליברפול 3:0", 'ערב גדול בבלגיה', '13-04N_VO_LIVERPOOL_251126')}
 ${post('26.11.26 - 00:01', 'אינטר - שטוטגרט 0:2', 'הפתעה בסן סירו', '13-09N_VO_INTER_251126')}
 ${post('25.11.26 - 23:31', 'צפו בשער >>>', 'ליל - באיירן מינכן 1:2', 'GOAL_21_LILLE')}
 ${post('25.11.26 - 23:30', 'ליל - באיירן מינכן 1:2', 'השער של באיירן', 'GOAL_21_BAYERN')}
</div></div>`;
  assert.deepEqual(parseBlog(night).map(p => [p.kind, p.teams.join('+')]), [
    ['recap', 'brugge+liverpool'], ['recap', 'inter+stuttgart'], ['goal', 'lille+bayern'], ['goal', 'lille+bayern']]);
});

test('blog fills only games the VOD list lacks: recaps first, otherwise goal clips', () => {
  const existing = [{title: 'ממשיכה במומנטום השלילי: 2:2 בין סיטי לנאפולי', published: '2026-11-24T22:13:57Z'}];
  const added = blogFill(existing, parseBlog(BLOG));
  assert.deepEqual(added.map(v => [v.title, !!v.goalsOnly]), [
    ['קומו - א.א.ק אתונה 0:1', false], ['פיינורד - פורטו 1:0', false], ['⚽ שער | בדקה ה-9, לייפציג כבר ב-0:2 על לאנס!', true]]);
});

test('longer club names win, so Real Betis is not also Real Madrid', () => {
  assert.deepEqual(teamsIn('בדקה ה-44, ריאל בטיס עלתה ל-0:1 על סלובן ברטיסלבה!', true), ['betis', 'slovan']);
  assert.deepEqual(teamsIn('בלינגהאם כבש שער אדיר, ריאל רמסה את פ.ס.וו', true), ['real-madrid', 'psv']);
});

test('only Sport 5 live-blog links are taken from the fixture table', () => {
  const html = `<div data-ajax-id="cycle-games-1"><a id="x_ancReview_0" href="https://www.sport5.co.il/dayevents.aspx?FolderID=5374&amp;docID=568868">סקירה</a>
   <a id="x_ancReview_1" href="https://www.sport5.co.il/articles.aspx?FolderID=398&amp;docID=568855">סקירה</a><a id="x_ancReview_2" href="https://evil.test/dayevents.aspx?docID=1">x</a></div>`;
  assert.deepEqual(blogLinks(html), ['https://www.sport5.co.il/dayevents.aspx?FolderID=5374&docID=568868']);
});

test('blog links come from the fixture table and, once it moves on, from the article list', () => {
  const page = `<div data-ajax-id="cycle-games-1"><a id="x_ancReview_0" href="https://www.sport5.co.il/dayevents.aspx?FolderID=5374&docID=1">סקירה</a></div>
    <ul class="article-list"><li><a href="https://www.sport5.co.il/dayevents.aspx?FolderID=5374&docID=2">חגיגת שערים: צפו בתקצירי ליגת האלופות</a></li>
    <li><a href="https://evil.example/dayevents.aspx?docID=3">x</a></li><li><a href="/dayevents.aspx?FolderID=5374&docID=1">again</a></li></ul>`;
  assert.deepEqual(blogLinks(page).map(u => new URL(u).searchParams.get('docID')), ['1', '2']);
});
