import { LEAGUES } from './leagues.js';
import { matchKey } from './youtube.js';
import { fetchLeagueHighlights } from './match-sources.js';
import { matchMessage } from './match-card.js';
import { matchesTeams } from './teams.js';
import { transaction, enqueue } from './database.js';
import { createHash } from 'node:crypto';
export function notificationKey(league,v) {
 // Match/title + publication day also deduplicates alternate language uploads.
 const match=matchKey(v.title)||v.id||v.videoId||v.url;
 return createHash('sha256').update(`${league}:${match}:${v.published.slice(0,10)}`).digest('hex');
}
export async function queueNotifications(pool,{fetchFeed,fetchLeague=fetchLeagueHighlights,now=Date.now()}={}) {
 const feeds=await Promise.all(LEAGUES.map(async l=>{
  try {return {league:l,videos:(await (fetchFeed ? fetchFeed(l.channelId,15) : fetchLeague(l,15))).highlights};}
  catch {return {league:l,videos:[],failed:true};}
 }));
 return transaction(pool,async c=>{
  const {rows:state}=await c.query('SELECT cursor FROM football_worker_state WHERE id=1 FOR UPDATE SKIP LOCKED');
  if(!state.length)return {busy:true};
  const {rows:users}=await c.query('SELECT * FROM football_users WHERE alerts AND NOT blocked AND NOT suspended AND chat_id>$1 ORDER BY chat_id LIMIT 100 FOR UPDATE SKIP LOCKED',[state[0].cursor]);
  for(const u of users)for(const {league,videos} of feeds) {
   if(!u.leagues.includes(league.key))continue;
   for(const v of videos) {
    const published=Date.parse(v.published);
    if(!Number.isFinite(published)||published<=Date.parse(u.subscribed_at)||published<now-48*3600000||published>now)continue;
    if(!matchesTeams(v.title,league.key,u.teams))continue;
    await enqueue(c,u.chat_id,`alert:${u.chat_id}:${notificationKey(league.key,v)}`,matchMessage(league,v),'alert');
   }
  }
  await c.query('UPDATE football_worker_state SET cursor=$1 WHERE id=1',[users.length===100?users.at(-1).chat_id:0]);
  return {users:users.length,failedFeeds:feeds.filter(f=>f.failed).length};
 });
}
export async function cleanup(pool) {
 await pool.query("UPDATE football_outbox SET status='uncertain',updated_at=now() WHERE status='sending' AND updated_at<now()-interval '5 minutes'");
 await pool.query("DELETE FROM football_outbox WHERE created_at<now()-interval '30 days'");
 await pool.query("DELETE FROM football_updates WHERE created_at<now()-interval '7 days'");
}
