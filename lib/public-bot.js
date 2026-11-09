import { LEAGUES } from './leagues.js';
import { TEAMS, matchesTeams } from './teams.js';
import { handleUpdate } from './bot.js';
import { fetchLeagueHighlights } from './match-sources.js';
import { matchMessage } from './match-card.js';
import { offerText } from './offers.js';

const keyboard = rows => ({reply_markup:{keyboard:rows.map(row=>row.map(text=>({text}))),resize_keyboard:true,is_persistent:true}});
export const MENU = keyboard([['⚽ התקצירים שלי','🏆 כל הליגות'],['✅ בחירת ליגות','👕 בחירת קבוצות'],['🔔 הפעל התראות','🔕 עצור התראות'],['⚙️ העדפות','🛍 הצעות שותפים'],['🔒 פרטיות','❓ עזרה']]);
const back = ['🏠 תפריט ראשי'];
const leagueChoices = () => keyboard(LEAGUES.map(l=>['✅ '+l.country]).concat([['👕 בחירת קבוצות'],back]));
const preferencesText = u => 'ההעדפות שלך\nליגות: '+(LEAGUES.filter(l=>u.leagues.includes(l.key)).map(l=>l.country).join(', ')||'טרם נבחרו')+'\nקבוצות: '+(TEAMS.filter(t=>u.teams.includes(t.key)).map(t=>t.name).join(', ')||'כל הקבוצות בליגות שבחרת')+'\nהתראות: '+(u.alerts?'פעילות':'כבויות')+'\n\n/leagues — בחירת ליגות\n/teams — בחירת קבוצות\n/latest — התקצירים שלי\n/alerts_on — הפעלה\n/stop — עצירה\n/delete — מחיקת הנתונים';
const help = '⚽ התקצירים שלך, ממקורות רשמיים.\nבחר ליגות ואז קבוצות. אפשר גם לכתוב את שם הליגה כדי לקבל תקצירים עם קישור ישיר למשחק.\n\n/leagues — בחירת ליגות\n/teams — בחירת קבוצות\n/latest — התקצירים שלי\n/settings — ההעדפות שלי\n/alerts_on — הרשמה להתראות\n/stop — עצירת התראות\n/privacy — פרטיות\n/delete — מחיקת נתונים\n/offers — הצעות שותפים\n\nמקורות פיד: ספרד, איטליה, גרמניה, צרפת, ארגנטינה וארה״ב. במקורות אחרים התראה תישלח רק כשיש תאריך פרסום מאומת. ייתכנו מגבלות צפייה לפי מדינה. התראות כבויות עד שתפעיל אותן.';
export async function publicReply(update, user, env, deps = {}) {
 const replies = [];
 const reply = (text, extra = {}) => replies.push({text,...extra});
 const raw = update.message.text.trim();
 const aliases = {'🏠 תפריט ראשי':'/start','התחל':'/start','Start':'/start','start':'/start','❓ עזרה':'/help','🏆 כל הליגות':'/browse','✅ בחירת ליגות':'/leagues','👕 בחירת קבוצות':'/teams','👥 כל הקבוצות':'/allteams','📋 הנתונים שלי':'/mydata','🗑 מחיקת הנתונים':'/delete','⚠️ אישור מחיקה':'/delete_confirm','⚽ התקצירים שלי':'/latest','⚙️ העדפות':'/settings','🔔 הפעל התראות':'/alerts_on','🔕 עצור התראות':'/stop','🛍 הצעות שותפים':'/offers','🔒 פרטיות':'/privacy'};
 const text = aliases[raw] || (raw.startsWith('✅ ')?'/league '+raw.slice(2).trim():raw.startsWith('👕 ')?'/team '+raw.slice(2).trim():raw);
 const [cmd,...args] = text.split(/\s+/); const arg = args.join(' ');
 let remove = false;
 switch(cmd.toLowerCase().split('@')[0]) {
 case '/start': reply('⚽ אחרי השריקה — הכל כאן בטלגרם.\n\nבחר כל הליגות לצפייה, או בחירת ליגות וקבוצות להתאמה אישית. השתמש בכפתורים למטה.',MENU); break;
 case '/help': reply(help,MENU); break;
 case '/browse': reply('בחר ליגה לקבלת תקצירי משחקים:',keyboard(LEAGUES.map(l=>[l.country]).concat([back]))); break;
 case '/settings': reply(preferencesText(user),MENU); break;
 case '/leagues':
   reply('לחץ על ליגה כדי להוסיף או להסיר אותה. הבחירה נשמרת אוטומטית.\n'+LEAGUES.map(l=>`${user.leagues.includes(l.key)?'✓':'○'} ${l.country}`).join('\n'),leagueChoices()); break;
 case '/league': {
   const l = LEAGUES.find(l=>l.key===arg || l.aliases.includes(arg.toLowerCase()));
   if (!l) { reply('הליגה לא נמצאה. /leagues'); break; }
   user.leagues = user.leagues.includes(l.key)?user.leagues.filter(x=>x!==l.key):[...user.leagues,l.key];
   user.teams = user.teams.filter(key=>TEAMS.some(t=>t.key===key && user.leagues.includes(t.league)));
   reply(preferencesText(user),leagueChoices()); break;
 }
 case '/teams': {
   const teams = TEAMS.filter(t=>user.leagues.includes(t.league));
   reply(teams.length ? 'קטלוג קבוצות ראשוני. לחץ כדי להוסיף או להסיר. ללא בחירת קבוצה בליגה, תקבל את כל קבוצותיה.\n'+teams.map(t=>`${user.teams.includes(t.key)?'✓':'○'} ${t.name} — ${t.key}`).join('\n') : 'בחר קודם ליגה עם תקצירים: /leagues',keyboard(teams.map(t=>['👕 '+t.name]).concat([['👥 כל הקבוצות','✅ בחירת ליגות'],back]))); break;
 }
 case '/team': {
   const team = TEAMS.find(t=>t.key===arg || t.name===arg);
   if (!team || !user.leagues.includes(team.league)) { reply('בחר קבוצה מתוך /teams לאחר בחירת ליגה.'); break; }
   user.teams = user.teams.includes(team.key)?user.teams.filter(x=>x!==team.key):[...user.teams,team.key]; reply(preferencesText(user),MENU); break;
 }
 case '/allteams': user.teams=[]; reply('הסינון לקבוצות בוטל. תקבל את כל הקבוצות בליגות שבחרת.',MENU); break;
 case '/alerts_on':
   if (!user.leagues.length) { reply('בחר קודם ליגה ב־/leagues.'); break; }
   if (!user.alerts) user.subscribed_at = new Date().toISOString();
   user.alerts=true; reply('נרשמת להתראות על תקצירים חדשים בליגות ובקבוצות שבחרת. /stop לעצירה. ההתראות יישלחו כשהשירות האוטומטי פעיל.',MENU); break;
 case '/stop': user.alerts=false; reply('ההתראות הופסקו. ההעדפות נשמרו; /alerts_on להפעלה מחדש.',MENU); break;
 case '/privacy': reply('נשמרים מזהה הצ׳אט בטלגרם, ליגות וקבוצות שבחרת, הסכמתך להתראות ורישומי מסירה לצורך מניעת כפילויות. איננו שומרים שם, טלפון או את טקסט ההודעות שקיבלנו. רישומי מסירה נשמרים עד 30 יום.\n/stop לעצירת התראות\n/mydata להצגת הנתונים\n/delete למחיקת החשבון והנתונים.\nהסרטונים נמצאים אצל ספקים חיצוניים והצפייה כפופה למדיניותם.',keyboard([['📋 הנתונים שלי','🗑 מחיקת הנתונים'],back])); break;
 case '/mydata': reply(JSON.stringify({chat_id:String(user.chat_id),leagues:user.leagues,teams:user.teams,alerts:user.alerts,subscribed_at:user.subscribed_at,created_at:user.created_at},null,2)); break;
 case '/delete': reply('מחיקה תסיר את ההעדפות, ההתראות והודעות ההמתנה. לחץ אישור מחיקה רק אם ברצונך למחוק.',keyboard([['⚠️ אישור מחיקה'],back])); break;
 case '/delete_confirm': remove=true; reply('הנתונים שלך נמחקו וההתראות הופסקו. /start להתחלה מחדש.'); break;
 case '/offers': reply(offerText(env)); break;
 case '/latest':
   if (!user.leagues.length) { reply('בחר קודם ליגות: /leagues'); break; }
   for (const league of LEAGUES.filter(l=>user.leagues.includes(l.key))) {
    try {
      const result=await (deps.fetchLeagueHighlights ? deps.fetchLeagueHighlights(league,15) : deps.fetchHighlights ? deps.fetchHighlights(league.channelId,15) : fetchLeagueHighlights(league,15));
      const videos=result.highlights.filter(v=>matchesTeams(v.title,league.key,user.teams)).slice(0,3);
      if(!videos.length)reply(`אין כרגע תקצירים תואמים בפיד האחרון של ${league.league}.`);
      for(const v of videos){const {text,...extra}=matchMessage(league,v);reply(text,extra);}
    } catch {reply(`המקור של ${league.league} אינו זמין כרגע. נסה שוב מאוחר יותר.`);}
   } break;
 default:
   await handleUpdate(update,env,{...deps,sendMessage:async(_token,_chat,text,extra)=>reply(text,{...extra,...MENU})});
 }
 return {user,replies,remove};
}
