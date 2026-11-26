import { ensureChannelNavigation } from '../../lib/channel-navigation.js';
import { runtimeEnv } from '../../lib/runtime-env.js';
import { activeBotEnv, NEXT_BOT_USERNAME, nextWebhookSecret } from '../../lib/next-bot.js';
import { deliveryEnabled, json } from '../../lib/security.js';
import { getPool } from '../../lib/database.js';
import { LEAGUES } from '../../lib/leagues.js';
import { fetchLeagueHighlights } from '../../lib/match-sources.js';
import { publishChannelHighlights, claimRun, releaseRun } from '../../lib/channel-publication.js';
import { sendMessage } from '../../lib/telegram.js';
import { rememberFixtures, publishMatchday, claim, release } from '../../lib/channel-matchday.js';
import { quietSource, markQuiet } from '../../lib/quiet-sources.js';
import { recordPages, SITE } from '../../lib/recap-pages.js';

// Keep the original database key so a username change cannot replay archives.
const CHANNEL = '@rsfootballhighlights';
const CHANNEL_USERNAME = '@footballhighlights_rs';
const QUIET_CHECKED = new Set(['uefa-national']);

export default async (_request, context) => {
  const env = activeBotEnv(runtimeEnv(context));
  if (!deliveryEnabled(env) || !env.NEXT_BOT_ACTIVE) return json({disabled:true});
  // The scheduler gives up waiting after ~15s and retries, but this run keeps
  // going and the retry stops at claimRun, so posting may run to ~22s.
  const deadline = Date.now()+22000;
  const token = env.TELEGRAM_BOT_TOKEN;
  const telegram = async (method, body) => {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body),
      signal:AbortSignal.timeout(4000)
    });
    const data = await response.json();
    return response.ok && data.ok ? data.result : null;
  };
  let pool, slot = null;
  try {
    pool = await getPool();
    slot = await claimRun(pool, CHANNEL);
    if (slot === null) {
      console.info('channel_publication_skipped', JSON.stringify({reason:'duplicate_run'}));
      return json({skipped:'duplicate_run'});
    }
    // Discovery is the slow part; the permission checks run alongside it.
    const discoveryBudget = AbortSignal.timeout(14000);
    const boundedFetch = (url, options = {}) => fetch(url, {
      ...options, signal:options.signal ? AbortSignal.any([options.signal, discoveryBudget]) : discoveryBudget
    });
    const discovery = Promise.allSettled(LEAGUES.map(async league => {
      // Outside an international window the 45 national channels are checked
      // hourly instead of every 15 minutes, which also spares the API quota.
      if (QUIET_CHECKED.has(league.key) && await quietSource(pool, CHANNEL, league.key).catch(()=>false)) return {league, videos:[]};
      const result = await fetchLeagueHighlights(league, league.key==='uefa-national'?50:15, boundedFetch);
      if (QUIET_CHECKED.has(league.key)) await markQuiet(pool, CHANNEL, league.key, !result.highlights.length).catch(()=>{});
      return {league, videos:result.cached ? [] : result.highlights, fixtures:result.fixtures||[], matchday:result.cached ? [] : result.matchday||[]};
    }));
    const bot = await telegram('getMe', {});
    const chat = bot?.username?.toLowerCase() === NEXT_BOT_USERNAME
      ? await telegram('getChat', {chat_id:CHANNEL_USERNAME}) : null;
    const destination = chat?.type === 'channel' && Number.isSafeInteger(chat.id) ? chat.id : null;
    const member = destination
      ? await telegram('getChatMember', {chat_id:destination,user_id:bot.id}) : null;
    if (!member || member.status !== 'administrator' || member.can_post_messages !== true) {
      console.warn('channel_post_permission_missing');
      return json({error:'channel_post_permission_missing'},403);
    }
    const send = (_channel,text,options)=>sendMessage(token,destination,text,options);
    let webhook;
    // The webhook follows the site's address (it moved from tlv-flights-bot to
    // rs-tkzirim) and also receives inline queries ("@bot ברצלונה" in any chat).
    try {
      const expected = new URL('/.netlify/functions/telegram-webhook', env.URL);
      expected.searchParams.set('bot', 'next');
      const info = await telegram('getWebhookInfo', {});
      const current = info?.url && info.url === expected.href && (info.allowed_updates||[]).includes('inline_query');
      if (info && !current && expected.hostname === new URL(SITE).hostname) {
        webhook = await telegram('setWebhook', {url:expected.href,secret_token:nextWebhookSecret(token),
          allowed_updates:['message','inline_query'],max_connections:10}) ? 'updated' : 'failed';
      }
      // The bot's menu button opens the Mini App at the site's address too.
      const menu = await telegram('getChatMenuButton', {});
      const app = menu?.type === 'web_app' ? new URL(menu.web_app.url) : null;
      if (app && app.hostname !== expected.hostname && expected.hostname === new URL(SITE).hostname) {
        app.hostname = expected.hostname;
        await telegram('setChatMenuButton', {menu_button:{type:'web_app',text:menu.text,web_app:{url:app.href}}});
      }
    } catch {
      webhook = 'failed';
    }
    const results = await discovery;
    const sources = results.filter(result=>result.status==='fulfilled').map(result=>result.value);
    const report = await publishChannelHighlights(pool, CHANNEL, sources, send, deadline);
    // Every recap also gets a page on the website for search engines.
    report.pages = await recordPages(pool, sources).catch(()=>'failed');
    const ucl = sources.find(source=>source.league.key==='champions');
    if (ucl && !report.deliveryError) {
      // Private notes to the channel's creator, who already uses the bot.
      let owner;
      const notify = async text => {
        owner ??= (await telegram('getChatAdministrators',{chat_id:destination}))?.find(admin=>admin.status==='creator')?.user?.id ?? null;
        if (!owner) throw Error('owner_unknown');
        const hour = Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',hour:'numeric',hour12:false}).format(new Date()));
        return sendMessage(token, owner, text, {disable_notification:hour<8});
      };
      // A one-time hello confirms the private notes reach the owner.
      if (await claim(pool, CHANNEL, 'owner-hello:v1')) {
        try { await notify('✅ RS Highlights: ההתראות הפרטיות פעילות.\nאחרי כל ערב של ליגת האלופות אכתוב לך כאן אם למשחק כלשהו חסר תקציר מלא.'); }
        catch { await release(pool, CHANNEL, 'owner-hello:v1').catch(()=>{}); }
      }
      try {
        const fixtures = await rememberFixtures(pool, 'champions', ucl.fixtures);
        report.matchday = await publishMatchday(pool, CHANNEL, ucl.league, fixtures, ucl.matchday, {send, notify, deadline});
      } catch {
        report.matchday = 'failed';
      }
    }
    let navigation;
    try {
      navigation = await ensureChannelNavigation(pool,CHANNEL,member.can_edit_messages===true,send,
        messageId=>telegram('pinChatMessage',{chat_id:destination,message_id:messageId,disable_notification:true}),
        (messageId,text,options)=>telegram('editMessageText',{chat_id:destination,message_id:messageId,text,...options}));
    } catch {
      navigation = 'failed';
    }
    console.info('channel_publication', JSON.stringify({...report, navigation, webhook, sources:sources.length}));
    return json(report);
  } catch {
    console.error('channel_publication_failed');
    if (slot !== null) await releaseRun(pool, CHANNEL, slot).catch(() => {});
    return json({error:'channel_publication_failed'},502);
  }
};

export const config = {schedule:'*/15 * * * *'};
