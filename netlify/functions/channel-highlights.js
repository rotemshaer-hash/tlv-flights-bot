import { ensureChannelNavigation } from '../../lib/channel-navigation.js';
import { runtimeEnv } from '../../lib/runtime-env.js';
import { activeBotEnv, NEXT_BOT_USERNAME } from '../../lib/next-bot.js';
import { deliveryEnabled, json } from '../../lib/security.js';
import { getPool } from '../../lib/database.js';
import { LEAGUES } from '../../lib/leagues.js';
import { fetchLeagueHighlights } from '../../lib/match-sources.js';
import { publishChannelHighlights, claimRun, releaseRun } from '../../lib/channel-publication.js';
import { sendMessage } from '../../lib/telegram.js';

// Keep the original database key so a username change cannot replay archives.
const CHANNEL = '@rsfootballhighlights';
const CHANNEL_USERNAME = '@footballhighlights_rs';

export default async (_request, context) => {
  const env = activeBotEnv(runtimeEnv(context));
  if (!deliveryEnabled(env) || !env.NEXT_BOT_ACTIVE) return json({disabled:true});
  // Finish inside the scheduler's ~15s patience so it doesn't abandon the run.
  const deadline = Date.now()+13000;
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
    const discoveryBudget = AbortSignal.timeout(11000);
    const boundedFetch = (url, options = {}) => fetch(url, {
      ...options, signal:options.signal ? AbortSignal.any([options.signal, discoveryBudget]) : discoveryBudget
    });
    const discovery = Promise.allSettled(LEAGUES.map(async league => {
      const result = await fetchLeagueHighlights(league, league.key==='uefa-national'?50:15, boundedFetch);
      return {league, videos:result.cached ? [] : result.highlights};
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
    const results = await discovery;
    const sources = results.filter(result=>result.status==='fulfilled').map(result=>result.value);
    const report = await publishChannelHighlights(pool, CHANNEL, sources, send, deadline);
    let navigation;
    try {
      navigation = await ensureChannelNavigation(pool,CHANNEL,member.can_edit_messages===true,send,
        messageId=>telegram('pinChatMessage',{chat_id:destination,message_id:messageId,disable_notification:true}),
        (messageId,text,options)=>telegram('editMessageText',{chat_id:destination,message_id:messageId,text,...options}));
    } catch {
      navigation = 'failed';
    }
    console.info('channel_publication', JSON.stringify({...report, navigation, sources:sources.length}));
    return json(report);
  } catch {
    console.error('channel_publication_failed');
    if (slot !== null) await releaseRun(pool, CHANNEL, slot).catch(() => {});
    return json({error:'channel_publication_failed'},502);
  }
};

export const config = {schedule:'*/15 * * * *'};
