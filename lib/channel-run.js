import { ensureChannelNavigation } from './channel-navigation.js';
import { NEXT_BOT_USERNAME, nextWebhookSecret } from './next-bot.js';
import { LEAGUES } from './leagues.js';
import { fetchLeagueHighlights } from './match-sources.js';
import { publishChannelHighlights } from './channel-publication.js';
import { sendMessage } from './telegram.js';
import { rememberFixtures, publishMatchday, claim, release } from './channel-matchday.js';
import { quietSource, markQuiet } from './quiet-sources.js';
import { recordPages } from './recap-pages.js';

// Keep the original database key so a username change cannot replay archives.
export const CHANNEL = '@rsfootballhighlights';
const CHANNEL_USERNAME = '@footballhighlights_rs';
const QUIET_CHECKED = new Set(['uefa-national']);

// One channel run, as the Netlify scheduled function did it, for a host
// without its 15-second limit (GitHub Actions). Returns the report and every
// league's discovery, which also feeds the app and the site.
export async function runChannel({pool, token, site, fetchImpl = fetch, deadline = Date.now() + 120000, log = console}) {
  // A Telegram failure only skips posting; the lists and pages still update.
  const telegram = async (method, body) => {
    try {
      const response = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(8000)
      });
      const data = await response.json();
      return response.ok && data.ok ? data.result : null;
    } catch { return null; }
  };
  const discoveryBudget = AbortSignal.timeout(60000);
  const boundedFetch = (url, options = {}) => fetchImpl(url, {
    ...options, signal: options.signal ? AbortSignal.any([options.signal, discoveryBudget]) : discoveryBudget
  });
  const results = await Promise.allSettled(LEAGUES.map(async league => {
    // Outside an international window the 45 national channels are checked
    // hourly, which also spares the YouTube API quota.
    if (QUIET_CHECKED.has(league.key) && await quietSource(pool, CHANNEL, league.key).catch(() => false)) return {league, videos: [], quiet: true};
    const result = await fetchLeagueHighlights(league, league.key === 'uefa-national' ? 50 : 15, boundedFetch, {pool});
    if (QUIET_CHECKED.has(league.key)) await markQuiet(pool, CHANNEL, league.key, !result.highlights.length).catch(() => {});
    return {league, videos: result.cached ? [] : result.highlights, all: result.highlights,
      fixtures: result.fixtures || [], matchday: result.cached ? [] : result.matchday || []};
  }));
  const sources = results.filter(r => r.status === 'fulfilled').map(r => r.value);
  const failed = results.map((r, i) => r.status === 'rejected' ? LEAGUES[i].key : null).filter(Boolean);

  const bot = await telegram('getMe', {});
  const bound = bot?.username?.toLowerCase() === NEXT_BOT_USERNAME && site ? await keepBotOnSite(telegram, token, site) : null;
  const chat = bot?.username?.toLowerCase() === NEXT_BOT_USERNAME ? await telegram('getChat', {chat_id: CHANNEL_USERNAME}) : null;
  const destination = chat?.type === 'channel' && Number.isSafeInteger(chat.id) ? chat.id : null;
  const member = destination ? await telegram('getChatMember', {chat_id: destination, user_id: bot.id}) : null;
  if (!member || member.status !== 'administrator' || member.can_post_messages !== true) {
    log.warn('channel_post_permission_missing');
    // The site's pages still get this run's recaps.
    const pages = await recordPages(pool, sources).catch(() => 'failed');
    return {report: {error: 'channel_post_permission_missing', failed, pages}, sources};
  }
  const send = (_channel, text, options) => sendMessage(token, destination, text, options);
  // Once: the move off Netlify baselined the weekend's Israeli recaps, which
  // the channel never got. Release the recent ones so they post now.
  if (await claim(pool, CHANNEL, 'repost-israel:v1')) {
    const keys = sources.filter(s => ['israel', 'israel-national'].includes(s.league.key)).flatMap(s => s.videos)
      .filter(v => !Number.isFinite(Date.parse(v.published)) || Date.parse(v.published) >= Date.now() - 48 * 3600e3)
      .map(v => v.publicationKey || v.url);
    if (keys.length) await pool.query("DELETE FROM football_channel_posts WHERE channel=$1 AND status='baseline' AND url = ANY($2::text[])", [CHANNEL, keys]);
  }
  // The pinned "choose a league" message predates this database: adopt it so
  // its text and button can be edited.
  const pinned = chat.pinned_message;
  if (pinned?.message_id && pinned.reply_markup?.inline_keyboard?.flat().some(b => String(b.url || '').includes('?startapp'))) {
    await pool.query('UPDATE football_channel_navigation SET message_id=$2 WHERE channel=$1 AND message_id IS NULL', [CHANNEL, pinned.message_id]);
  }
  const report = await publishChannelHighlights(pool, CHANNEL, sources, send, deadline);
  report.failed = failed;
  if (bound) report.bound = bound;
  // Every recap also gets a page on the website for search engines.
  report.pages = await recordPages(pool, sources).catch(() => 'failed');
  const ucl = sources.find(source => source.league.key === 'champions');
  if (ucl && !report.deliveryError) {
    // Private notes to the channel's creator, who already uses the bot.
    let owner;
    const notify = async text => {
      owner ??= (await telegram('getChatAdministrators', {chat_id: destination}))?.find(admin => admin.status === 'creator')?.user?.id ?? null;
      if (!owner) throw Error('owner_unknown');
      const hour = Number(new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Jerusalem', hour: 'numeric', hour12: false}).format(new Date()));
      return sendMessage(token, owner, text, {disable_notification: hour < 8});
    };
    if (await claim(pool, CHANNEL, 'owner-hello:v1')) {
      try { await notify('✅ RS Highlights: ההתראות הפרטיות פעילות.\nאחרי כל ערב של ליגת האלופות אכתוב לך כאן אם למשחק כלשהו חסר תקציר מלא.'); }
      catch { await release(pool, CHANNEL, 'owner-hello:v1').catch(() => {}); }
    }
    try {
      const fixtures = await rememberFixtures(pool, 'champions', ucl.fixtures);
      report.matchday = await publishMatchday(pool, CHANNEL, ucl.league, fixtures, ucl.matchday, {send, notify, deadline});
    } catch {
      report.matchday = 'failed';
    }
  }
  try {
    report.navigation = await ensureChannelNavigation(pool, CHANNEL, member.can_edit_messages === true, send,
      messageId => telegram('pinChatMessage', {chat_id: destination, message_id: messageId, disable_notification: true}),
      (messageId, text, options) => telegram('editMessageText', {chat_id: destination, message_id: messageId, text, ...options}));
  } catch {
    report.navigation = 'failed';
  }
  return {report, sources};
}

// Telegram must keep talking to this site: the old Netlify copy, if it ever
// runs again, moves the webhook and the menu button back to itself.
export async function keepBotOnSite(telegram, token, site) {
  const expected = new URL('/.netlify/functions/telegram-webhook', site).href;
  const result = {};
  const info = await telegram('getWebhookInfo', {});
  if (info && (info.url !== expected || !(info.allowed_updates || []).includes('inline_query'))) {
    result.webhook = await telegram('setWebhook', {url: expected, secret_token: nextWebhookSecret(token),
      allowed_updates: ['message', 'inline_query'], max_connections: 10}) ? 'restored' : 'failed';
  }
  const menu = await telegram('getChatMenuButton', {});
  const host = new URL(site).host;
  if (menu && (menu.type !== 'web_app' || new URL(menu.web_app.url).host !== host)) {
    result.menu = await telegram('setChatMenuButton', {menu_button: {type: 'web_app', text: 'תקצירים',
      web_app: {url: new URL('/leagues/', site).href}}}) ? 'restored' : 'failed';
  }
  return Object.keys(result).length ? result : null;
}
