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
    // A YouTube recap plays in Telegram from the link preview, not our card image.
    assert.equal(sent[0][2].card, undefined);
    assert.deepEqual(sent[0][2].link_preview_options, {url: fresh.url, prefer_large_media: true, show_above_text: true});
    const share = new URL(sent[0][2].reply_markup.inline_keyboard[1][0].url);
    assert.equal(share.origin + share.pathname, 'https://t.me/share/url');
    assert.equal(share.searchParams.get('url'), 'https://t.me/footballhighlights_rs');
    assert.match(sent[0][1], /#SerieA$/);
    const embedded={...fresh,url:'https://sports.walla.co.il/item/12345',publicationKey:'national:walla:98765'};
    assert.equal((await run([embedded])).sent,1);
    assert.equal((await run([{...embedded,url:'https://sports.walla.co.il/item/67890'}])).sent,0);
    // A recap sent before stable keys were introduced is not posted again.
    assert.equal((await run([{...fresh,publicationKey:'national:walla:legacy'}])).sent,0);
  } finally {
    await db.close();
  }
});

test('navigation posts once and can be pinned after permissions are granted', async () => {
  const { ensureChannelNavigation } = await import('../lib/channel-navigation.js');
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL('../netlify/database/migrations/20261110133000_channel_navigation.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../netlify/database/migrations/20261110134500_channel_league_links.sql', import.meta.url), 'utf8'));
    let sends = 0, pins = 0;
    const send = async (_channel,text) => {
      sends++;
      assert.match(text, /Football & basketball highlights by league/);
      return {result:{message_id:42}};
    };
    const pin = async id => { assert.equal(id,42); pins++; return true; };
    assert.equal(await ensureChannelNavigation(db,'@channel',false,send,pin),'posted_without_pin_permission');
    assert.equal(await ensureChannelNavigation(db,'@channel',true,send,pin),'pinned');
    assert.equal(await ensureChannelNavigation(db,'@channel',true,send,pin),'pinned');
    await db.query("UPDATE football_channel_navigation SET menu_version='old' WHERE channel='@channel'");
    let edits = 0;
    const edit = async (id,text,options) => {
      edits++;
      assert.equal(id,42);
      assert.doesNotMatch(text, /Serie A/);
      assert.equal(options.reply_markup.inline_keyboard[0][0].url,'https://t.me/rsfootballhighlights_bot?startapp');
      return true;
    };
    assert.equal(await ensureChannelNavigation(db,'@channel',true,send,pin,edit),'pinned');
    assert.equal(await ensureChannelNavigation(db,'@channel',true,send,pin,edit),'pinned');
    assert.equal(edits,1);
    assert.equal(sends,1);
    assert.equal(pins,1);
  } finally {
    await db.close();
  }
});

test('only the first run in a 15-minute slot proceeds, and a failed run gives its slot back', async () => {
  const { claimRun, releaseRun } = await import('../lib/channel-publication.js');
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL('../netlify/database/migrations/20261119200000_channel_runs.sql', import.meta.url), 'utf8'));
    const pool = {query:db.query.bind(db)};
    const start = Date.parse('2026-11-19T14:45:26Z');
    const slot = await claimRun(pool, '@rsfootballhighlights', start);
    assert.notEqual(slot, null);
    // The scheduler's retries 15 and 30 seconds later land in the same slot.
    assert.equal(await claimRun(pool, '@rsfootballhighlights', start + 15000), null);
    assert.equal(await claimRun(pool, '@rsfootballhighlights', start + 30000), null);
    assert.notEqual(await claimRun(pool, '@rsfootballhighlights', start + 15 * 60 * 1000), null);
    await releaseRun(pool, '@rsfootballhighlights', slot);
    assert.equal(await claimRun(pool, '@rsfootballhighlights', start + 15000), slot);
  } finally {
    await db.close();
  }
});
