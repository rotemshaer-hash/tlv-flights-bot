import { LEAGUES, leagueLabel } from './leagues.js';

// The launch recap predates storage of Telegram message IDs.
const LAUNCH_RECAP = 'https://youtu.be/MZ3PJZEqvMo';

const TAGS = new Map([
  ['spain','LaLiga'], ['italy','SerieA'], ['germany','Bundesliga'],
  ['england','PremierLeague'], ['israel','IsraeliPremierLeague'],
  ['champions','ChampionsLeague'], ['france','Ligue1'], ['argentina','LigaProfesional'],
  ['usa','MLS'], ['israel-national','LigaLeumit'],
  ['uefa-national','UEFANationalTeams'], ['fifa-national','FIFANationalTeams']
]);

export function channelLeagueTag(league) {
  return TAGS.has(league.key) ? '#' + TAGS.get(league.key) : '';
}

export async function recordLeaguePost(pool, channel, league, response) {
  const id = response?.result?.message_id;
  if (!Number.isSafeInteger(id) || id <= 0) return;
  await pool.query(`INSERT INTO football_channel_league_links VALUES ($1,$2,$3)
    ON CONFLICT (channel,league) DO UPDATE SET message_id=GREATEST(football_channel_league_links.message_id,EXCLUDED.message_id)`,
    [channel,league.key,id]);
}

export async function ensureChannelNavigation(pool, channel, canPin, send, pin, edit) {
  const {rows:[existing]} = await pool.query(
    'SELECT message_id,pinned,menu_version FROM football_channel_navigation WHERE channel=$1',[channel]);
  const {rows:links} = await pool.query(
    'SELECT league,message_id FROM football_channel_league_links WHERE channel=$1',[channel]);
  const ids = new Map(links.map(row=>[row.league,row.message_id]));
  const buttons = [];
  const pending = [];
  for (const league of LEAGUES) {
    const id = ids.get(league.key);
    const label = leagueLabel(league);
    const launchRecap = channel === '@rsfootballhighlights' && league.key === 'france' ? LAUNCH_RECAP : null;
    const url = id ? `https://t.me/${channel.slice(1)}/${id}` : launchRecap;
    if (!url) { pending.push(label); continue; }
    const button = {text:id ? label : label+' ▶ YouTube',url};
    if (!buttons.length || buttons.at(-1).length === 2) buttons.push([]);
    buttons.at(-1).push(button);
  }
  const text = ['⚽ בחרו ליגה', 'לחצו על הליגה כדי לפתוח את התקציר האחרון.',
    pending.length ? '\nבקרוב: '+pending.join(' · ') : ''].filter(Boolean).join('\n');
  const options = {reply_markup:{inline_keyboard:buttons}};
  const version = JSON.stringify([text,buttons]);
  let messageId = existing?.message_id;
  if (!existing) {
    const {rows} = await pool.query(
      'INSERT INTO football_channel_navigation (channel) VALUES ($1) ON CONFLICT DO NOTHING RETURNING channel',[channel]);
    if (!rows.length) return 'pending';
    try {
      const response = await send(channel,text,options);
      messageId = response.result.message_id;
    } catch (error) {
      if (error.code >= 400 && error.code < 500) await pool.query(
        'DELETE FROM football_channel_navigation WHERE channel=$1 AND message_id IS NULL',[channel]);
      return 'send_failed';
    }
    await pool.query('UPDATE football_channel_navigation SET message_id=$2,menu_version=$3 WHERE channel=$1',[channel,messageId,version]);
  } else if (messageId && existing.menu_version !== version) {
    if (!await edit(Number(messageId),text,options)) return 'edit_failed';
    await pool.query('UPDATE football_channel_navigation SET menu_version=$2 WHERE channel=$1',[channel,version]);
  }
  if (!messageId) return 'pending';
  if (existing?.pinned) return 'pinned';
  if (!canPin) return 'posted_without_pin_permission';
  if (!await pin(Number(messageId))) return 'pin_failed';
  await pool.query('UPDATE football_channel_navigation SET pinned=TRUE WHERE channel=$1',[channel]);
  return 'pinned';
}
