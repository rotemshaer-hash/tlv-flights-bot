import { LEAGUES, leagueLabel } from './leagues.js';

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

export async function ensureChannelNavigation(pool, channel, canPin, send, pin) {
  const {rows:[existing]} = await pool.query(
    'SELECT message_id,pinned FROM football_channel_navigation WHERE channel=$1',[channel]);
  let messageId = existing?.message_id;
  if (existing?.pinned) return 'pinned';
  if (!existing) {
    const {rows} = await pool.query(
      'INSERT INTO football_channel_navigation (channel) VALUES ($1) ON CONFLICT DO NOTHING RETURNING channel',[channel]);
    if (!rows.length) return 'pending';
    const text = ['⚽ בחרו ליגה', 'לחצו על תגית כדי למצוא את התקצירים של הליגה בערוץ.', '',
      ...LEAGUES.map(league=>leagueLabel(league)+' · '+channelLeagueTag(league))].join('\n');
    try {
      const response = await send(channel,text);
      messageId = response.result.message_id;
    } catch (error) {
      // An explicit rejection can be retried; an ambiguous send cannot.
      if (error.code >= 400 && error.code < 500) await pool.query(
        'DELETE FROM football_channel_navigation WHERE channel=$1 AND message_id IS NULL',[channel]);
      return 'send_failed';
    }
    await pool.query('UPDATE football_channel_navigation SET message_id=$2 WHERE channel=$1',[channel,messageId]);
  }
  if (!messageId) return 'pending';
  if (!canPin) return 'posted_without_pin_permission';
  if (!await pin(Number(messageId))) return 'pin_failed';
  await pool.query('UPDATE football_channel_navigation SET pinned=TRUE WHERE channel=$1',[channel]);
  return 'pinned';
}
