import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cupRecaps } from '../lib/uefa-cups.js';

// Europa League, 26.11.2026.
const fixtures = [
  {home: 'בשיקטאש', away: 'הפועל באר שבע', kickoff: '2026-11-26T17:45:00.000Z'},
  {home: 'פרנצווארוש', away: 'צלייה', kickoff: '2026-11-26T20:00:00.000Z'}];
const now = Date.parse('2026-11-26T22:30:00Z');

test('a cup keeps tonight\'s recaps of its own games only', () => {
  const kept = cupRecaps([
    {title: 'בשיקטאש - הפועל באר שבע 2:1', published: '2026-11-26T19:50:00Z'},
    {title: 'הפועל באר שבע נפלה בטורקיה: 2:1 לבשיקטאש', firstSeen: '2026-11-26T19:55:00Z'},
    // Sport 5's short form for Hapoel Be\'er Sheva.
    {title: 'בשיקטאש - ב״ש 1:0', firstSeen: '2026-11-26T20:40:00Z'},
    {title: 'שער! בשיקטאש עלתה ל-1:0', published: '2026-11-26T18:05:00Z', goalsOnly: true},
    // An older round still on the page: one club of tonight's games, no date.
    {title: 'סלאח בחוץ: פרנצווארוש הביסה 0:4 את טרבזונספור', firstSeen: '2026-11-26T20:30:00Z'},
    // Another competition on the same page.
    {title: 'צמד לגורדון: 1:4 גדול לבארסה על סבאח', firstSeen: '2026-11-26T20:30:00Z'},
    // Last week's game of a club playing tonight.
    {title: 'הפועל באר שבע - בשיקטאש 0:0', published: '2026-11-19T19:50:00Z'}], fixtures, now);
  assert.deepEqual(kept.map(v => v.title), ['בשיקטאש - הפועל באר שבע 2:1', 'הפועל באר שבע נפלה בטורקיה: 2:1 לבשיקטאש', 'בשיקטאש - ב״ש 1:0', 'שער! בשיקטאש עלתה ל-1:0']);
});

test('Sport 1 Europa League videos are read from its own section only', async () => {
  const {parseMatchPage} = await import('../lib/match-sources.js');
  const a = (path, title) => `<article><a href="https://sport1.maariv.co.il/world-soccer/${path}/" aria-label="${title}">${title}</a></article>`;
  const page = parseMatchPage('europa-sport1', [
    a('europa-league/video/1990303', 'צפו בתקציר: ענאן חלאילי וקריסטל פאלאס סיימו ב-1:1 מול הופנהיים'),
    a('premier-league/video/1991363', 'צפו: מרטין אודגור העניק לארסנל 0:1 קטן על האל'),
    a('europa-league/video/2004110', 'ציון 3 עונה 1 פרק 92')].join(''), 20);
  assert.deepEqual(page.highlights.map(v => v.url.split('/').at(-2)), ['1990303']);
});


test('a cup keeps last round\'s games for two weeks, so its recaps stay listed', async () => {
  const {PGlite} = await import('@electric-sql/pglite');
  const {readFile, readdir} = await import('node:fs/promises');
  const {rememberFixtures} = await import('../lib/channel-matchday.js');
  const db = new PGlite(), dir = new URL('../netlify/database/migrations/', import.meta.url);
  try {
    for (const n of (await readdir(dir)).filter(n => n.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(n, dir), 'utf8'));
    const pool = {query: db.query.bind(db)}, kick = Date.parse('2026-11-26T17:45:00Z');
    await rememberFixtures(pool, 'europa', fixtures, kick + 3600000);
    const later = kick + 5 * 86400000;
    assert.equal((await rememberFixtures(pool, 'europa', [], later)).length, 0);
    assert.equal((await rememberFixtures(pool, 'europa', [], later, 16)).length, 2);
    // The recap first seen that night still fits its game five days on.
    assert.equal(cupRecaps([{title: 'בשיקטאש - הפועל באר שבע 2:1', firstSeen: '2026-11-26T19:55:00Z'}],
      await rememberFixtures(pool, 'europa', [], later, 16), later).length, 1);
  } finally { await db.close(); }
});
