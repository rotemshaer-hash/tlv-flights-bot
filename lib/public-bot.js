import { LEAGUES, matchLeague, leagueLabel } from './leagues.js';
import { fetchLeagueHighlights } from './match-sources.js';
import { matchMessage } from './match-card.js';
export const MENU={reply_markup:{keyboard:LEAGUES.reduce((rows,l,i)=>{if(i%2===0)rows.push([]);rows.at(-1).push({text:leagueLabel(l)});return rows;},[]),resize_keyboard:true,one_time_keyboard:true,input_field_placeholder:'Choose a competition'}};
export async function publicReply(update,user,env,deps={}) {
 // Viewing a category never subscribes the user or saves a team preference.
 user.leagues=[];user.teams=[];user.alerts=false;user.subscribed_at=null;
 const text=update.message.text.trim();const command=text.toLowerCase().split('@')[0];
 if(command==='/delete_confirm')return {user,remove:true,replies:[{text:'Your data has been deleted. Send /start to browse again.'}]};
 if(command==='/delete')return {user,remove:false,replies:[{text:'To delete your data, send /delete_confirm. To cancel, select any competition.',...MENU}]};
 if(command==='/privacy'||command==='/mydata')return {user,remove:false,replies:[{text:'We store your Telegram chat ID and delivery records to prevent duplicate replies. No saved leagues, teams or subscriptions. Delivery records expire after 30 days. Use /delete to remove your data. Videos belong to their original publishers.',...MENU}]};
 const league=matchLeague(text);
 if(!league)return {user,remove:false,replies:[{text:'⚽🏀 RS Highlights\nChoose a competition below.\n\nEach tap loads the latest available match highlights. No saved teams or subscriptions.\n\n💡 לשתף תקציר בכל צ\'אט: כתבו @rsfootballhighlights_bot ושם קבוצה.',...MENU}]};
 const get=deps.fetchLeagueHighlights||(deps.fetchHighlights?((l,n)=>deps.fetchHighlights(l.channelId,n)):fetchLeagueHighlights);
 try {
  const result=await get(league,50);
  const videos=result.highlights.slice(0,50);
  const availabilityNote=result.checkedRegion?'\nLinks with unverified availability in Israel are marked.':'';
  if(!videos.length&&result.availabilityOmitted)return {user,remove:false,replies:[{text:`${leagueLabel(league)}\nNo highlights could be verified as available in Israel right now. Please try again later.`}]};
  if(!videos.length)return {user,remove:false,replies:[{text:`${leagueLabel(league)}\nNo match highlights are available from this source right now. Please try again later.`}]};
  return {user,remove:false,replies:[{text:`${leagueLabel(league)} · ${videos.length} highlights\n${result.cached?'Showing recently cached highlights.':'Updated from the source just now.'} Use the keyboard icon or /start to choose a competition.${availabilityNote}`},...videos.map(v=>matchMessage(league,v))]};
 }catch(error){console.warn("highlight_source_failed",league.key,error?.name,error?.message);return {user,remove:false,replies:[{text:`${leagueLabel(league)}\nThe source is temporarily unavailable. Please try again later.`}]};}
}
