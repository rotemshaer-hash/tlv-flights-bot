import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuery, matches, inlineAnswer } from '../lib/inline.js';
import { createWebhook } from '../netlify/functions/telegram-webhook.js';

const lists = {
  champions: [
    {title: 'צמד לגורדון: 1:4 גדול לבארסה על סבאח', url: 'https://watch.sport5.co.il/a'},
    {title: 'ארסנל - דורטמונד 1:1', url: 'https://watch.sport5.co.il/b', published: '2026-11-24T22:09:00Z'}],
  israel: [{title: 'מחזור 10 | תקציר: הפועל ב"ש - מכבי חיפה 1-0', url: 'https://youtu.be/abcdefghijk', published: '2026-11-22T20:00:00Z'}],
  nba: [{title: 'LAKERS at CELTICS | FULL GAME HIGHLIGHTS', url: 'https://youtu.be/zzzzzzzzzzz', published: '2026-11-25T04:00:00Z'}]
};
const list = async key => { if (key === 'spain') throw Error('slow'); return lists[key] || []; };

test('a query names a league, a club, or both', () => {
  assert.deepEqual((({league, words}) => [league.key, words])(parseQuery('ליגת האלופות ברצלונה')), ['champions', 'ברצלונה']);
  assert.equal(parseQuery('מכבי חיפה').league, null);
  assert.equal(matches('צמד לגורדון: 1:4 גדול לבארסה על סבאח', 'barcelona'), true);
  assert.equal(matches('ארסנל - דורטמונד 1:1', 'ברצלונה'), false);
  assert.equal(matches('הפועל ב"ש - מכבי חיפה 1-0', 'מכבי חיפה'), true);
  assert.equal(matches('ביוקנן ניצח לויאריאל את המשחק נגד סלאביה פראג', 'ריאל'), false);
  assert.equal(matches('בלינגהאם כבש שער אדיר, ריאל רמסה את פ.ס.וו', 'ריאל'), true);
});

test('inline results carry the recap and a link to the channel', async () => {
  const barca = await inlineAnswer('ברצלונה', list);
  assert.equal(barca.length, 1);
  assert.equal(barca[0].reply_markup.inline_keyboard[0][0].url, 'https://watch.sport5.co.il/a');
  assert.equal(barca[0].reply_markup.inline_keyboard[1][0].url, 'https://t.me/footballhighlights_rs');
  assert.match(barca[0].input_message_content.message_text, /Champions League[\s\S]*t\.me\/footballhighlights_rs/);
  // An empty query shows the newest from the main leagues; a failing league is skipped.
  const latest = await inlineAnswer('', list);
  assert.deepEqual(latest.map(r => r.reply_markup.inline_keyboard[0][0].url).slice(0, 3), ['https://watch.sport5.co.il/a', 'https://youtu.be/abcdefghijk', 'https://youtu.be/zzzzzzzzzzz']);
  assert.equal(latest.find(r => r.reply_markup.inline_keyboard[0][0].url.startsWith('https://youtu.be/abc')).thumbnail_url, 'https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg');
  // A single league keeps its own order: the undated newest recap first.
  assert.equal((await inlineAnswer('ליגת האלופות', list))[0].reply_markup.inline_keyboard[0][0].url, 'https://watch.sport5.co.il/a');
});

test('the webhook answers inline queries without touching the database', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/mini-highlights')) return Response.json({highlights: lists[u.searchParams.get('league')] || []});
    calls.push(JSON.parse(options.body));
    return Response.json({ok: true, result: true});
  };
  try {
    const env = () => ({TELEGRAM_BOT_TOKEN: '1:a', TELEGRAM_BOT_TOKEN_NEXT: '', WEBHOOK_SECRET: 's', BOT_DELIVERY_ENABLED: 'true', CONTEXT: 'production', URL: 'https://example.test'});
    const webhook = createWebhook({env, pool: async () => { throw Error('no database'); }});
    const response = await webhook(new Request('https://example.test/.netlify/functions/telegram-webhook', {method: 'POST',
      headers: {'x-telegram-bot-api-secret-token': 's', 'content-type': 'application/json'},
      body: JSON.stringify({update_id: 1, inline_query: {id: 'q1', query: 'ארסנל', from: {id: 5, is_bot: false}}})}), {});
    assert.equal(response.status, 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].inline_query_id, 'q1');
    assert.equal(calls[0].results.length, 1);
    assert.equal(calls[0].button.start_parameter, 'inline');
  } finally {
    globalThis.fetch = realFetch;
  }
});
