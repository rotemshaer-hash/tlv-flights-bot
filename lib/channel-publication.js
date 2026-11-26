import { transaction } from './database.js';
import { channelLeagueTag, recordLeaguePost } from './channel-navigation.js';
import { matchMessage, playableInTelegram } from './match-card.js';

const MAX_AGE = 48 * 60 * 60 * 1000;
const SLOT = 15 * 60 * 1000;
const postKey=video=>video.publicationKey||video.url;
const SHARE_URL='https://t.me/share/url?url='+encodeURIComponent('https://t.me/footballhighlights_rs')
  +'&text='+encodeURIComponent('תקצירי כדורגל וכדורסל מכל הליגות ⚽🏀');
export const withShare=options=>({...options,reply_markup:{inline_keyboard:[
  ...options.reply_markup.inline_keyboard,[{text:'📤 Share with a friend',url:SHARE_URL}]]}});

// The scheduler abandons a run after ~15s (logged as 499) and starts it
// again while the first copy keeps going, so one slot could post three
// times over. Only the first invocation per 15-minute slot proceeds.
export async function claimRun(pool, channel, now = Date.now()) {
  const slot = Math.floor(now / SLOT);
  await pool.query('DELETE FROM football_channel_runs WHERE channel=$1 AND slot<$2', [channel, slot - 96]);
  const {rows} = await pool.query(
    'INSERT INTO football_channel_runs VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING slot', [channel, slot]);
  return rows.length ? slot : null;
}

// A run that failed outright gives the slot back so a retry can still post.
export async function releaseRun(pool, channel, slot) {
  await pool.query('DELETE FROM football_channel_runs WHERE channel=$1 AND slot=$2', [channel, slot]);
}

export async function publishChannelHighlights(pool, channel, sources, send, deadline) {
  let sent = 0;
  let baselined = 0;
  for (const {league, videos} of sources) {
    if (!videos.length) continue;
    const initial = await transaction(pool, async client => {
      const {rows} = await client.query(
        'INSERT INTO football_channel_sources VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING league',
        [channel, league.key]
      );
      if (!rows.length) return false;
      // A league added on a match night posts that night's recaps straight away.
      if (league.noBaseline) return false;
      await client.query(
        "INSERT INTO football_channel_posts SELECT $1, unnest($2::text[]), 'baseline' ON CONFLICT DO NOTHING",
        [channel, videos.map(postKey)]
      );
      return true;
    });
    if (initial) {
      baselined++;
      continue;
    }
    for (const video of videos) {
      if (sent >= 3 || Date.now() >= deadline) break;
      const published = Date.parse(video.published);
      // Goal clips stay in the app; the channel posts full recaps only.
      if (video.requiresRegistration || video.availabilityUnverified || video.goalsOnly || (Number.isFinite(published) && published < Date.now()-MAX_AGE)) continue;
      const {text, ...card} = playableInTelegram(matchMessage(league, video));
      const options = withShare(card);
      const key=postKey(video);
      // Preserve earlier URL-based history when an embedded player acquires a
      // stable key. Follow-up articles must not republish the same recap.
      if(key!==video.url)await pool.query(`INSERT INTO football_channel_posts (channel,url,status)
        SELECT channel,$2,status FROM football_channel_posts WHERE channel=$1 AND url=$3
        ON CONFLICT DO NOTHING`,[channel,key,video.url]);
      const {rows} = await pool.query(
        "INSERT INTO football_channel_posts VALUES ($1,$2,'claimed') ON CONFLICT DO NOTHING RETURNING url",
        [channel, key]
      );
      if (!rows.length) continue;
      let response;
      try {
        response = await send(channel, text+'\n'+channelLeagueTag(league), options);
      } catch (error) {
        // A rejected request can be retried. A timeout may already have posted.
        if ([403,429].includes(error.code)) {
          await pool.query("DELETE FROM football_channel_posts WHERE channel=$1 AND url=$2 AND status='claimed'", [channel, key]);
        }
        return {sent, baselined, deliveryError:true};
      }
      await pool.query("UPDATE football_channel_posts SET status='sent' WHERE channel=$1 AND url=$2", [channel, key]);
      await recordLeaguePost(pool,channel,league,response);
      sent++;
    }
  }
  if (!sent && Date.now() < deadline) {
    const latest = sources.flatMap(({league,videos})=>videos.map(video=>({league,video})))
      .filter(({video})=>!video.requiresRegistration && !video.availabilityUnverified && !video.goalsOnly && Date.parse(video.published)>=Date.now()-MAX_AGE && Date.parse(video.published)<=Date.now())
      .sort((a,b)=>Date.parse(b.video.published)-Date.parse(a.video.published))[0];
    if (latest) {
      const {league,video}=latest;
      const {text,...card}=playableInTelegram(matchMessage(league,video));
      const options=withShare(card);
      const claimed=await transaction(pool,async client=>{
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[channel]);
        const {rows}=await client.query(`UPDATE football_channel_posts SET status='claimed'
          WHERE channel=$1 AND url=$2 AND status='baseline'
          AND NOT EXISTS (SELECT 1 FROM football_channel_posts WHERE channel=$1 AND status IN ('claimed','sent'))
          RETURNING url`,[channel,postKey(video)]);
        return rows.length>0;
      });
      if (claimed) {
        let response;
        try {
          response = await send(channel,text+'\n'+channelLeagueTag(league),options);
        } catch (error) {
          if ([403,429].includes(error.code)) await pool.query(
            "UPDATE football_channel_posts SET status='baseline' WHERE channel=$1 AND url=$2 AND status='claimed'",
            [channel,postKey(video)]);
          return {sent,baselined,deliveryError:true};
        }
        await pool.query("UPDATE football_channel_posts SET status='sent' WHERE channel=$1 AND url=$2",[channel,postKey(video)]);
        await recordLeaguePost(pool,channel,league,response);
        sent++;
      }
    }
  }
  return {sent, baselined};
}
