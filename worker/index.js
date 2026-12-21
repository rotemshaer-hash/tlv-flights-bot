// The bot on Cloudflare Workers (free plan). Collecting recaps, posting to the
// channel and drawing the site's pages happen in GitHub Actions
// (scripts/collect.mjs), which stores ready-made results here in KV. This
// Worker only hands them out: the Telegram webhook (replies and inline
// search), the Mini App's endpoints, the recap pages and the static site.
// Each request must stay within the free plan's 10 ms of CPU.
import { LEAGUES, leagueLabel, matchLeague } from '../lib/leagues.js';
import { inlineAnswer } from '../lib/inline.js';
import { NEXT_BOT_USERNAME } from '../lib/next-bot.js';
import { sameSecret } from '../lib/security.js';

// The Worker holds no bot secrets (only a token that can start the collector,
// see startCollector). The collector derives its secrets from the bot
// token and, on its very first call, stores their SHA-256 here ("auth"); from
// then on a request must carry a secret whose hash matches.
const sha256 = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
  .map(b => b.toString(16).padStart(2, '0')).join('');
async function authorized(env, kind, secret) {
  if (!secret || secret.length < 32) return false;
  const auth = JSON.parse(await env.DATA.get('auth') || 'null');
  return !!auth?.[kind] && sameSecret(await sha256(secret), auth[kind]);
}

const TEAM_LEAGUES = new Set(['israel', 'israel-national']);
const KV_KEY = /^(api:[a-z-]{2,30}|page:\/(?:highlights(?:\/[a-z-]{2,30}|\/r\/[0-9a-f]{12})?|sitemap\.xml))$/;
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {status,
  headers: {'content-type': 'application/json; charset=utf-8', ...headers}});

export const MENU = {reply_markup: {keyboard: LEAGUES.reduce((rows, l, i) => { if (i % 2 === 0) rows.push([]); rows.at(-1).push({text: leagueLabel(l)}); return rows; }, []),
  resize_keyboard: true, one_time_keyboard: true, input_field_placeholder: 'בחרו ליגה'}};
const GREETING = '⚽🏀 RS תקצירים\nבחרו ליגה מהכפתורים למטה.\n\nכל לחיצה מביאה את התקצירים האחרונים מהמקורות הרשמיים. בלי הרשמה ובלי מנויים.\n\n💡 לשתף תקציר בכל צ\'אט: כתבו @rsfootballhighlights_bot ושם קבוצה.';
const PRIVACY = 'הבוט לא שומר שום מידע אישי: הודעות נענות ולא נשמרות. הסרטונים שייכים למפרסמים שלהם, והבוט רק מקשר אליהם.';
const dateFormat = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'short', year: 'numeric'});

async function leagueList(env, key) {
  const raw = await env.DATA.get(`api:${key}`);
  return raw ? JSON.parse(raw).highlights || [] : [];
}

// Replies travel in the webhook's own HTTP response (Telegram runs the method
// it names), so this Worker never holds the bot's token.
const method = (name, body) => ({method: name, ...body});

// A league's recaps as one message: a numbered list with a watch button each.
export function leagueMessage(league, cards) {
  const lines = cards.map((c, i) => {
    const when = Date.parse(c.published) ? ` · ${dateFormat.format(new Date(c.published))}` : '';
    return `${i + 1}. ${c.title}${when} (${c.source})`;
  });
  return {text: `${leagueLabel(league)} · ${cards.length} תקצירים\n\n${lines.join('\n')}\n\nלבחירת ליגה אחרת: /start`,
    link_preview_options: {is_disabled: true},
    reply_markup: {inline_keyboard: cards.map((c, i) => [{text: `▶ ${i + 1}. ${c.title}`.slice(0, 60), url: c.url}])}};
}

export async function replyTo(env, message) {
  const chat_id = message.chat.id, text = message.text.trim(), command = text.toLowerCase().split('@')[0];
  if (['/privacy', '/mydata', '/delete', '/delete_confirm'].includes(command)) return method('sendMessage', {chat_id, text: PRIVACY});
  const league = matchLeague(text);
  if (!league) return method('sendMessage', {chat_id, text: GREETING, ...MENU});
  const cards = (await leagueList(env, league.key)).filter(v => !v.requiresRegistration).slice(0, 10);
  if (!cards.length) return method('sendMessage', {chat_id, text: `${leagueLabel(league)}\nאין כרגע תקצירים בליגה הזו. נסו שוב מאוחר יותר.`, ...MENU});
  return method('sendMessage', {chat_id, ...leagueMessage(league, cards)});
}

export async function answerInline(env, query) {
  const results = await inlineAnswer(query.query, key => leagueList(env, key));
  return method('answerInlineQuery', {inline_query_id: query.id, results, cache_time: 120,
    button: {text: results.length ? '⚽ כל הליגות בבוט' : 'לא נמצא. לכל הליגות בבוט', start_parameter: 'inline'}});
}

const privateText = m => m?.chat?.type === 'private' && Number.isSafeInteger(m.chat.id) && m.chat.id > 0 &&
  m.from?.id === m.chat.id && !m.from?.is_bot && typeof m.text === 'string' && m.text.length <= 4096;
const validInline = q => q && typeof q.id === 'string' && q.id.length <= 64 && typeof q.query === 'string' && q.query.length <= 256 && !q.from?.is_bot;

async function webhook(request, env) {
  if (request.method !== 'POST') return json({error: 'method_not_allowed'}, 405);
  if (!await authorized(env, 'webhook', request.headers.get('x-telegram-bot-api-secret-token'))) return json({error: 'forbidden'}, 403);
  if (Number(request.headers.get('content-length') || 0) > 1_000_000) return json({error: 'body_too_large'}, 413);
  let update;
  try { update = await request.json(); } catch { return json({error: 'invalid_body'}, 400); }
  try {
    if (update?.inline_query && validInline(update.inline_query)) return json(await answerInline(env, update.inline_query));
    if (privateText(update?.message)) return json(await replyTo(env, update.message));
  } catch {}
  return json({ok: true});
}

async function miniHighlights(url, env) {
  const key = url.searchParams.get('league');
  if (!key) return json({leagues: LEAGUES.map(l => ({key: l.key, label: leagueLabel(l)}))}, 200, {'cache-control': 'public, max-age=300'});
  if (!LEAGUES.some(l => l.key === key)) return json({error: 'unknown_league'}, 404);
  const raw = await env.DATA.get(`api:${key}`);
  const team = TEAM_LEAGUES.has(key) ? (url.searchParams.get('team') || '').slice(0, 60) : '';
  const headers = {'cache-control': 'public, max-age=60'};
  if (!raw) return json({highlights: []}, 200, headers);
  if (!team) return new Response(raw, {headers: {'content-type': 'application/json; charset=utf-8', ...headers}});
  const data = JSON.parse(raw);
  return json({...data, highlights: data.highlights.filter(h => (h.teams || []).includes(team))}, 200, headers);
}

async function page(path, env) {
  const body = await env.DATA.get(`page:${path}`);
  const type = path.endsWith('.xml') ? 'application/xml; charset=utf-8' : 'text/html; charset=utf-8';
  if (body) return new Response(body, {headers: {'content-type': type, 'cache-control': 'public, max-age=300'}});
  return new Response('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="robots" content="noindex"><title>העמוד לא נמצא | RS Highlights</title><p>העמוד לא נמצא. <a href="/highlights">לכל התקצירים</a></p></html>',
    {status: 404, headers: {'content-type': 'text/html; charset=utf-8'}});
}

// Storage the collector writes to, behind a shared secret.
async function internal(request, env, path) {
  if (path === '/internal/claim' && request.method === 'POST') {
    // Only the first claim counts: it fixes which secrets the Worker accepts.
    if (await env.DATA.get('auth')) return json({error: 'already_claimed'}, 409);
    const {ingest, webhook} = await request.json().catch(() => ({}));
    if (![ingest, webhook].every(h => /^[0-9a-f]{64}$/.test(h || ''))) return json({error: 'invalid_claim'}, 400);
    await env.DATA.put('auth', JSON.stringify({ingest, webhook}));
    return json({ok: true});
  }
  if (!await authorized(env, 'ingest', (request.headers.get('authorization') || '').replace(/^Bearer /, ''))) {
    return json({error: await env.DATA.get('auth') ? 'forbidden' : 'unclaimed'}, 403);
  }
  if (path === '/internal/state' && request.method === 'GET') {
    const state = await env.DATA.get('state', {type: 'stream'});
    return state ? new Response(state, {headers: {'content-type': 'application/octet-stream'}}) : json({error: 'no_state'}, 404);
  }
  if (path === '/internal/state' && request.method === 'PUT') {
    await env.DATA.put('state', await request.arrayBuffer());
    return json({ok: true});
  }
  if (path === '/internal/kv' && request.method === 'POST') {
    const {puts = []} = await request.json();
    if (!Array.isArray(puts) || puts.length > 50) return json({error: 'too_many'}, 400);
    for (const p of puts) if (!KV_KEY.test(p?.key) || typeof p.value !== 'string' || p.value.length > 2_000_000) return json({error: 'invalid_entry', key: p?.key}, 400);
    await Promise.all(puts.map(p => env.DATA.put(p.key, p.value)));
    return json({ok: true, written: puts.length});
  }
  return json({error: 'not_found'}, 404);
}

// GitHub's own schedule skips runs under load (twice in six hours one
// night), so this Worker's cron starts the collector instead. The token in
// GITHUB_DISPATCH_TOKEN can only start workflows in this one repository.
export async function startCollector(env, fetchImpl = fetch) {
  if (!env.GITHUB_DISPATCH_TOKEN) return 'no_token';
  const r = await fetchImpl('https://api.github.com/repos/rotemshaer-hash/tlv-flights-bot/actions/workflows/collect.yml/dispatches', {
    method: 'POST', body: JSON.stringify({ref: 'main'}),
    headers: {authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`, accept: 'application/vnd.github+json',
      'content-type': 'application/json', 'user-agent': 'rs-tkzirim-worker', 'x-github-api-version': '2022-11-28'}});
  if (r.status !== 204) console.warn('collector_dispatch_failed', r.status);
  return r.status;
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(startCollector(env));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '') || '/';
    if (path.startsWith('/internal/')) return internal(request, env, path);
    if (path === '/.netlify/functions/mini-highlights') return miniHighlights(url, env);
    if (path === '/.netlify/functions/public-config') return json({botUrl: `https://t.me/${NEXT_BOT_USERNAME}`});
    if (path === '/.netlify/functions/telegram-webhook') return webhook(request, env);
    if (path === '/highlights' || path.startsWith('/highlights/') || path === '/sitemap.xml') return page(path, env);
    if (path === '/robots.txt') return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${url.origin}/sitemap.xml\n`, {headers: {'content-type': 'text/plain'}});
    return env.ASSETS.fetch(request);
  }
};
