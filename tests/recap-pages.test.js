import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { recordPages, pageId, hebrewMatch } from '../lib/recap-pages.js';
import { createSite } from '../netlify/functions/site-highlights.js';
import { LEAGUES } from '../lib/leagues.js';

test('club names become the Hebrew match people search for, home side first', () => {
  assert.equal(hebrewMatch('FC BARCELONA 3 - 2 VILLARREAL CF | RESUMEN LALIGA'), 'ברצלונה – ויאריאל');
  assert.equal(hebrewMatch('VILLARREAL CF 1 - 0 FC BARCELONA'), 'ויאריאל – ברצלונה');
  assert.equal(hebrewMatch('מחזור 10 | תקציר: הפועל ב"ש - הפועל ת"א 1-0'), null);
});

test('each recap gets one page; the hub, league pages and sitemap list them', async () => {
  const db = new PGlite();
  try {
    const dir = new URL('../netlify/database/migrations/', import.meta.url);
    for (const name of (await readdir(dir)).filter(n => n.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(name, dir), 'utf8'));
    const pool = {query: db.query.bind(db)};
    const champions = LEAGUES.find(l => l.key === 'champions'), spain = LEAGUES.find(l => l.key === 'spain');
    const sources = [
      {league: champions, videos: [
        {title: 'ארסנל - דורטמונד 1:1', url: 'https://watch.sport5.co.il/a', published: '2026-11-24T22:09:00Z'},
        {title: '⚽ שער | בדקה ה-9', url: 'https://watch.sport5.co.il/g', goalsOnly: true},
        {title: 'Not an allowed host', url: 'https://example.com/x'}]},
      {league: spain, videos: [{title: 'FC BARCELONA 3 - 2 <script>alert(1)</script>', url: 'https://youtu.be/abcdefghijk', published: '2026-11-23T20:00:00Z'}]}];
    assert.equal(await recordPages(pool, sources), 2);
    assert.equal(await recordPages(pool, sources), 0);

    const site = createSite({pool: async () => pool});
    const get = async path => { const r = await site(new Request('https://rs-tkzirim.rotemshaer.workers.dev' + path)); return {status: r.status, text: await r.text(), type: r.headers.get('content-type')}; };

    const hub = await get('/highlights');
    assert.equal(hub.status, 200);
    assert.match(hub.text, /<html lang="he" dir="rtl">/);
    assert.match(hub.text, new RegExp(`/highlights/r/${pageId('https://watch.sport5.co.il/a')}`));
    assert.doesNotMatch(hub.text, /<script>alert/);
    assert.doesNotMatch(hub.text, /בדקה ה-9/);

    const page = await get('/highlights/r/' + pageId('https://watch.sport5.co.il/a'));
    assert.equal(page.status, 200);
    assert.match(page.text, /<title>תקציר ארסנל – בורוסיה דורטמונד \| ליגת האלופות/);
    assert.match(page.text, /href="https:\/\/watch\.sport5\.co\.il\/a" rel="nofollow noopener"/);
    assert.match(page.text, /href="https:\/\/t\.me\/footballhighlights_rs"/);

    const league = await get('/highlights/spain');
    assert.match(league.text, /תקצירי לה ליגה/);
    assert.match(league.text, /&lt;script&gt;/);

    const map = await get('/sitemap.xml');
    assert.match(map.type, /application\/xml/);
    assert.match(map.text, /<loc>https:\/\/rs-tkzirim\.rotemshaer\.workers\.dev\/highlights\/champions<\/loc>/);
    assert.equal((map.text.match(/\/highlights\/r\//g) || []).length, 2);

    assert.equal((await get('/highlights/r/000000000000')).status, 404);
    assert.equal((await get('/highlights/nope')).status, 404);
  } finally {
    await db.close();
  }
});
