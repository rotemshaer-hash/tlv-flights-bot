import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { publishChannelHighlights } from '../lib/channel-publication.js';

test('channel skips its initial archive and posts each new verified URL once', async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL('../netlify/database/migrations/20261110130000_channel_publication.sql', import.meta.url), 'utf8'));
    const pool = {query:db.query.bind(db),connect:async()=>({query:db.query.bind(db),release(){}})};
    const league = {key:'italy',league:'Serie A'};
    const original = {title:'Initial archive',url:'https://youtu.be/archive'};
    const fresh = {title:'New match',url:'https://youtu.be/fresh',published:new Date().toISOString()};
    const sent = [];
    const run = videos => publishChannelHighlights(pool, '@rsfootballhighlights', [{league,videos}],
      async (...args) => {sent.push(args);}, Date.now()+5000);
    assert.deepEqual(await run([original]), {sent:0,baselined:1});
    assert.equal((await run([original,fresh,{...fresh,url:'https://youtu.be/unverified',availabilityUnverified:true}])).sent, 1);
    assert.equal((await run([fresh])).sent, 0);
    const seed = videos => publishChannelHighlights(pool, '@seed', [{league,videos}],
      async (...args) => {sent.push(args);}, Date.now()+5000);
    assert.equal((await seed([original,fresh])).sent,1);
    assert.equal((await seed([original,fresh])).sent,0);
    assert.equal(sent[0][2].reply_markup.inline_keyboard[0][0].url, fresh.url);
  } finally {
    await db.close();
  }
});
