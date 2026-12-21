import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import worker from '../worker/index.js';

const HOOK = 'h'.repeat(40), SECRET = 'i'.repeat(40);
function setup() {
  const store = new Map(), waits = [], calls = [];
  const env = { ASSETS: {fetch: async () => new Response('asset')},
    DATA: {get: async (k, o) => store.has(k) ? (o?.type === 'stream' ? new Blob([store.get(k)]).stream() : store.get(k)) : null,
      put: async (k, v) => store.set(k, typeof v === 'string' ? v : new Uint8Array(v))}};
  const hash = v => createHash('sha256').update(v).digest('hex');
  store.set('auth', JSON.stringify({ingest: hash(SECRET), webhook: hash(HOOK)}));
  const ctx = {waitUntil: p => waits.push(p)};
  const call = (path, init) => worker.fetch(new Request('https://bot.example' + path, init), env, ctx);
  return {store, env, call, waits, calls};
}
const card = (title, url, extra = {}) => ({competition: 'champions', title, league: 'UEFA Champions League', source: 'Sport 5', url, published: null, ...extra});

test('the first claim fixes the secrets; a second claim is refused', async () => {
  const {call, store} = setup();
  store.delete('auth');
  assert.equal((await (await call('/internal/state', {headers: {authorization: `Bearer ${SECRET}`}})).json()).error, 'unclaimed');
  const claim = body => call('/internal/claim', {method: 'POST', body: JSON.stringify(body)});
  assert.equal((await claim({ingest: 'short', webhook: 'x'})).status, 400);
  const h = createHash('sha256').update(SECRET).digest('hex');
  assert.equal((await claim({ingest: h, webhook: h})).status, 200);
  assert.equal((await claim({ingest: h, webhook: h})).status, 409);
  assert.equal((await call('/internal/state', {headers: {authorization: `Bearer ${SECRET}`}})).status, 404);
});

test('the collector writes lists and pages behind the shared secret only', async () => {
  const {call, store} = setup();
  const post = (body, secret = SECRET) => call('/internal/kv', {method: 'POST', headers: {authorization: `Bearer ${secret}`}, body: JSON.stringify(body)});
  assert.equal((await post({puts: [{key: 'api:champions', value: '{}'}]}, 'wrong')).status, 403);
  assert.equal((await post({puts: [{key: 'state', value: 'x'}]})).status, 400);
  assert.equal((await post({puts: [{key: 'api:champions', value: '{"highlights":[]}'}, {key: 'page:/highlights/r/0123456789ab', value: '<p>x</p>'}]})).status, 200);
  assert.equal(store.get('page:/highlights/r/0123456789ab'), '<p>x</p>');
  const auth = {authorization: `Bearer ${SECRET}`};
  assert.equal((await call('/internal/state', {headers: auth})).status, 404);
  await call('/internal/state', {method: 'PUT', headers: auth, body: new Uint8Array([1, 2, 3])});
  assert.deepEqual([...new Uint8Array(await (await call('/internal/state', {headers: auth})).arrayBuffer())], [1, 2, 3]);
});

test('the Mini App and the site are served from the stored lists and pages', async () => {
  const {call, store} = setup();
  store.set('api:israel', JSON.stringify({highlights: [card('מכבי חיפה - בני סכנין 0:1', 'https://vod.sport5.co.il/?Vc=1&Vi=2', {teams: ['מכבי חיפה', 'בני סכנין']}),
    card('הפועל ב"ש - הפועל ת"א 1-0', 'https://youtu.be/abcdefghijk', {teams: ['הפועל ב"ש', 'הפועל ת"א']})], teams: ['בני סכנין']}));
  store.set('page:/highlights', '<html>hub</html>');
  const list = await (await call('/.netlify/functions/mini-highlights?league=israel&team=' + encodeURIComponent('מכבי חיפה'))).json();
  assert.deepEqual(list.highlights.map(h => h.url), ['https://vod.sport5.co.il/?Vc=1&Vi=2']);
  assert.equal((await (await call('/.netlify/functions/mini-highlights?league=nope')).json()).error, 'unknown_league');
  assert.ok((await (await call('/.netlify/functions/mini-highlights')).json()).leagues.some(l => l.key === 'westham'));
  assert.equal(await (await call('/highlights/')).text(), '<html>hub</html>');
  assert.equal((await call('/highlights/r/ffffffffffff')).status, 404);
  assert.match(await (await call('/robots.txt')).text(), /Sitemap: https:\/\/bot\.example\/sitemap\.xml/);
  assert.equal(await (await call('/index.html')).text(), 'asset');
});

test('the webhook checks Telegram\'s secret and replies in its own response, without the bot token', async () => {
  const {call, store} = setup();
  store.set('api:champions', JSON.stringify({highlights: [card('ארסנל - דורטמונד 1:1', 'https://watch.sport5.co.il/a', {clubs: ['arsenal', 'dortmund']}),
    card('ריאל - פ.ס.וו 5:1', 'https://youtu.be/abcdefghijk', {clubs: ['real-madrid', 'psv'], published: '2026-11-24T22:12:00Z'})]}));
  const hook = async (update, secret = HOOK) => {
    const r = await call('/.netlify/functions/telegram-webhook',
      {method: 'POST', headers: {'x-telegram-bot-api-secret-token': secret, 'content-type': 'application/json'}, body: JSON.stringify(update)});
    return {status: r.status, body: await r.json()};
  };
  const from = {id: 7, is_bot: false}, chat = {id: 7, type: 'private'};
  assert.equal((await hook({message: {chat, from, text: '/start'}}, 'wrong')).status, 403);
  const menu = (await hook({message: {chat, from, text: '/start'}})).body;
  assert.equal(menu.method, 'sendMessage');
  assert.ok(menu.reply_markup.keyboard.flat().some(b => /ליגת האלופות/.test(b.text)));
  const league = (await hook({message: {chat, from, text: 'ליגת האלופות'}})).body;
  assert.match(league.text, /ליגת האלופות · 2 תקצירים[\s\S]*1\. ארסנל - דורטמונד 1:1 \(Sport 5\)/);
  assert.deepEqual(league.reply_markup.inline_keyboard.map(r => r[0].url), ['https://watch.sport5.co.il/a', 'https://youtu.be/abcdefghijk']);
  const inline = (await hook({inline_query: {id: 'q1', query: 'arsenal', from}})).body;
  assert.equal(inline.method, 'answerInlineQuery');
  assert.equal(inline.results.length, 1);
  // Group chats and other updates get a plain acknowledgement.
  assert.deepEqual((await hook({message: {chat: {id: -5, type: 'group'}, from, text: '/start'}})).body, {ok: true});
  assert.equal((await hook({message: {chat, from, text: '/delete'}})).body.text.startsWith('הבוט לא שומר שום מידע אישי'), true);
});

test('the cron starts the collector in GitHub Actions, and only with a token', async () => {
  const {startCollector} = await import('../worker/index.js');
  assert.equal(await startCollector({}), 'no_token');
  const calls = [];
  const status = await startCollector({GITHUB_DISPATCH_TOKEN: 'github_pat_x'}, async (url, init) => { calls.push([url, init]); return new Response(null, {status: 204}); });
  assert.equal(status, 204);
  assert.equal(calls[0][0], 'https://api.github.com/repos/rotemshaer-hash/tlv-flights-bot/actions/workflows/collect.yml/dispatches');
  assert.equal(calls[0][1].headers.authorization, 'Bearer github_pat_x');
  assert.deepEqual(JSON.parse(calls[0][1].body), {ref: 'main'});
});
