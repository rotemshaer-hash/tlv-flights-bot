import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { championsFixtures } from '../lib/ucl-fixtures.js';
import { rememberFixtures, publishMatchday } from '../lib/channel-matchday.js';
import { quietSource, markQuiet } from '../lib/quiet-sources.js';
import { cdnCache } from '../netlify/functions/mini-highlights.js';

async function database() {
  const db = new PGlite();
  const dir = new URL('../netlify/database/migrations/', import.meta.url);
  for (const name of (await readdir(dir)).filter(n => n.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(name, dir), 'utf8'));
  return {db, pool: {query: db.query.bind(db)}};
}

test('the matchday table gives each game and its kick-off in Israel time', () => {
  const html = `<div data-ajax-id="cycle-games-12290"><table class="result-table"><tr><th>משחק</th><th>יום</th><th>תאריך</th><th>שעה</th></tr>
    <tr><td><a id="x_ancHostTeam_0">סבאח</a> - <a id="x_ancGuestTeam_0">ברצלונה</a></td><td> ד’</td><td>25.11.26</td><td>19:45</td></tr>
    <tr><td><a id="x_ancHostTeam_1">ליל</a> - <a id="x_ancGuestTeam_1">באיירן מינכן</a></td><td> ד’</td><td>25.11.26</td><td>22:00</td></tr></table></div>`;
  assert.deepEqual(championsFixtures(html), [
    {home: 'סבאח', away: 'ברצלונה', day: '2026-11-25', kickoff: '2026-11-25T17:45:00.000Z'},
    {home: 'ליל', away: 'באיירן מינכן', day: '2026-11-25', kickoff: '2026-11-25T20:00:00.000Z'}]);
  const finished = `<div data-ajax-id="cycle-games-1"><table class="result-table"><tr><th>משחק</th><th>תוצאה</th><th>תאריך</th><th>סקירה</th></tr>
    <tr><td><a id="y_ancHostTeam_0">ארסנל</a> - <a id="y_ancGuestTeam_0">בורוסיה דורטמונד</a></td><td>1:1</td><td>24.11.26</td><td><a id="y_ancReview_0">סקירה</a></td></tr></table></div>`;
  assert.deepEqual(championsFixtures(finished), [{home: 'ארסנל', away: 'בורוסיה דורטמונד', day: '2026-11-24', kickoff: null}]);
});

test('a game seen only after it finished counts tonight, never on a later day', async () => {
  const {db, pool} = await database();
  try {
    const now = Date.parse('2026-11-25T20:30:00Z');
    const seen = await rememberFixtures(pool, 'champions', [
      {home: 'סבאח', away: 'ברצלונה', day: '2026-11-25', kickoff: null},
      {home: 'ארסנל', away: 'בורוסיה דורטמונד', day: '2026-11-24', kickoff: null}], now);
    assert.deepEqual(seen, [{home: 'סבאח', away: 'ברצלונה', kickoff: '2026-11-25T18:30:00.000Z'}]);
    // The upcoming-table kick-off, stored earlier, is kept.
    await rememberFixtures(pool, 'champions', [{home: 'ליל', away: 'באיירן מינכן', day: '2026-11-25', kickoff: '2026-11-25T20:00:00.000Z'}], now - 3 * 3600000);
    const later = await rememberFixtures(pool, 'champions', [{home: 'ליל', away: 'באיירן מינכן', day: '2026-11-25', kickoff: null}], now + 2 * 3600000);
    assert.equal(later.find(f => f.home === 'ליל').kickoff, '2026-11-25T20:00:00.000Z');
    // Another spelling of the same game isn't a second game.
    const again = await rememberFixtures(pool, 'champions', [{home: 'ליל', away: 'באיירן', day: '2026-11-25', kickoff: null}], now + 2 * 3600000);
    assert.equal(again.filter(f => f.home === 'ליל').length, 1);
  } finally {
    await db.close();
  }
});

test('a night ends with goal round-ups, one summary and owner alerts, each once', async () => {
  const {db, pool} = await database();
  try {
    const league = {key: 'champions', league: 'UEFA Champions League', country: 'ליגת האלופות'};
    const T0 = Date.parse('2026-11-24T20:00:00Z'), H = 3600000, at = h => new Date(T0 + h * H).toISOString();
    const fixtures = await rememberFixtures(pool, 'champions', [
      {home: 'לייפציג', away: 'לאנס', kickoff: at(0)},
      {home: 'ארסנל', away: 'דורטמונד', kickoff: at(0)},
      {home: 'קומו', away: 'א.א.ק אתונה', kickoff: at(0)}], T0 + 2.8 * H);
    assert.equal(fixtures.length, 3);
    const items = [
      {title: 'ארסנל - דורטמונד 1:1', url: 'https://watch.sport5.co.il/a', published: at(2.2)},
      {title: '⚽ שער | בדקה ה-6, לייפציג עלתה ל-0:1 על לאנס!', url: 'https://watch.sport5.co.il/g1', published: at(0.1), goalsOnly: true},
      {title: '⚽ שער | בדקה ה-9, לייפציג כבר ב-0:2 על לאנס!', url: 'https://watch.sport5.co.il/g2', published: at(0.2), goalsOnly: true},
      // Last week's meeting of the same club isn't tonight's game.
      {title: 'ארסנל ניצחה את באיירן 1:0', url: 'https://watch.sport5.co.il/old', published: at(-160)}];
    const posts = [], notes = [];
    let fail = null, id = 1;
    const send = async (_c, text, options) => { if (fail) { const e = Error('x'); e.code = fail; throw e; } posts.push({text, options}); return {result: {message_id: id++}}; };
    const notify = async text => { notes.push(text); };
    const run = h => publishMatchday(pool, '@ch', league, fixtures, items, {send, notify, now: T0 + h * H});

    assert.deepEqual(await run(2), {fixtures: 3, roundups: 0, summaries: 0, alerts: 0});
    fail = 429;
    await assert.rejects(run(2.8));
    fail = null;
    assert.deepEqual(await run(2.8), {fixtures: 3, roundups: 1, summaries: 0, alerts: 2});
    assert.deepEqual(await run(3.2), {fixtures: 3, roundups: 0, summaries: 0, alerts: 0});
    // Two of three games are covered: the summary waits four hours for the third.
    assert.deepEqual(await run(4.1), {fixtures: 3, roundups: 0, summaries: 1, alerts: 0});
    assert.deepEqual(await run(4.5), {fixtures: 3, roundups: 0, summaries: 0, alerts: 0});

    const [goals, summary] = posts;
    assert.match(goals.text, /השערים: לייפציג – לאנס/);
    assert.deepEqual(goals.options.reply_markup.inline_keyboard.slice(0, 2).map(r => r[0].url), ['https://watch.sport5.co.il/g1', 'https://watch.sport5.co.il/g2']);
    assert.match(goals.options.reply_markup.inline_keyboard[2][0].url, /^https:\/\/t\.me\/share/);
    assert.match(summary.text, /ליגת האלופות · כל תקצירי הערב · 24\.11/);
    assert.match(summary.text, /▶️ ארסנל – דורטמונד/);
    assert.match(summary.text, /⚽ לייפציג – לאנס \(שערים בלבד\)/);
    assert.match(summary.text, /⏳ קומו – א\.א\.ק אתונה/);
    assert.deepEqual(summary.options.reply_markup.inline_keyboard.slice(0, 2).map(r => r[0].url), ['https://watch.sport5.co.il/a', 'https://watch.sport5.co.il/g1']);
    // One private note covers every game still missing a recap.
    assert.equal(notes.length, 1);
    assert.match(notes[0], /ל-2 משחקים/);
    assert.match(notes[0], /לייפציג – לאנס \(פתיחה 22:00\): 2 קטעי שערים/);
    assert.match(notes[0], /קומו – א\.א\.ק אתונה \(פתיחה 22:00\): אין גם קטעי שערים/);
    // The pinned league menu links to the newest post.
    const {rows} = await db.query("SELECT message_id FROM football_channel_league_links WHERE channel='@ch' AND league='champions'");
    assert.equal(rows[0].message_id, 2);
  } finally {
    await db.close();
  }
});

test('an empty national-teams check is repeated hourly, not every run', async () => {
  const {db, pool} = await database();
  try {
    assert.equal(await quietSource(pool, '@ch', 'uefa-national'), false);
    await markQuiet(pool, '@ch', 'uefa-national', true);
    assert.equal(await quietSource(pool, '@ch', 'uefa-national'), true);
    assert.equal(await quietSource(pool, '@ch', 'uefa-national', Date.now() + 3601000), false);
    await markQuiet(pool, '@ch', 'uefa-national', false);
    assert.equal(await quietSource(pool, '@ch', 'uefa-national'), false);
  } finally {
    await db.close();
  }
});

test('quiet leagues stay cached longer; every league is served from the edge copy', () => {
  const now = Date.parse('2026-11-25T20:00:00Z'), old = '2026-11-15T20:00:00Z', fresh = '2026-11-25T18:00:00Z';
  assert.equal(cdnCache([], now), 'public, s-maxage=1800, stale-while-revalidate=86400');
  assert.equal(cdnCache([{published: old}], now), 'public, s-maxage=1800, stale-while-revalidate=86400');
  assert.equal(cdnCache([{published: old}, {published: fresh}], now), 'public, s-maxage=120, stale-while-revalidate=3600');
  assert.equal(cdnCache([{title: 'undated'}], now), 'public, s-maxage=120, stale-while-revalidate=3600');
});
