import { teamsIn } from './ucl-clubs.js';
import { channelLeagueTag, recordLeaguePost } from './channel-navigation.js';
import { withShare } from './channel-publication.js';

const H = 3600000;
// 45 minutes after the final whistle (a game runs about two hours): Sport 5's
// recaps arrived 10-35 minutes after it on 24-25.11.
export const AFTER_KICKOFF = 2.75 * H;
const when = v => Date.parse(v.published) || Date.parse(v.firstSeen) || 0;
const clubs = text => [...new Set([...teamsIn(text, true), ...teamsIn(text, false)])];
const dayFormat = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit'});
const timeFormat = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false});
const israelDay = iso => dayFormat.format(new Date(iso)).replace('/', '.');
const label = f => `${f.home} – ${f.away}`;
const fixtureKey = f => `${new Date(f.kickoff).toISOString().slice(0, 10)}:${f.home}-${f.away}`;

// Every club plays once per matchday, so one named club on the night is enough.
export function fixtureContent(fixture, items) {
  const teams = [...clubs(fixture.home), ...clubs(fixture.away)];
  const k = Date.parse(fixture.kickoff);
  const mine = items.filter(v => {
    const t = when(v);
    return teams.length && t >= k - H && t <= k + 30 * H && clubs(v.title).some(x => teams.includes(x));
  });
  // A recap naming both clubs wins over one naming one: Sport 5 headed Sporting–United's
  // recap "ספורטינג ליסבון - באיירן מינכן" on 25.11, while Lille–Bayern had its own.
  const both = v => teams.filter(x => clubs(v.title).includes(x)).length >= 2;
  return {recap: mine.find(v => !v.goalsOnly && both(v)) || mine.find(v => !v.goalsOnly) || null,
    goals: mine.filter(v => v.goalsOnly).sort((a, b) => when(a) - when(b))};
}

const israelDate = ms => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Jerusalem'}).format(new Date(ms));

// A game is stored while it is still upcoming, with its kick-off. One first
// seen already finished (tonight only) is dated about two hours back, which
// is close enough for the four-hour wait.
// `days`: how far back games are returned. The matchday posts need two; a cup's
// list keeps the last round's recaps until the next round, about two weeks.
export async function rememberFixtures(pool, league, fixtures, now = Date.now(), days = 2) {
  const today = israelDate(now);
  const rows = fixtures.map(f => f.kickoff ? f : f.day === today ? {...f, kickoff: new Date(now - 2 * H).toISOString()} : null).filter(Boolean);
  if (rows.length) await pool.query(
    `INSERT INTO football_fixtures (league,home,away,day,kickoff)
     SELECT $1, h, a, d, k FROM unnest($2::text[], $3::text[], $4::date[], $5::timestamptz[]) AS x(h,a,d,k) ON CONFLICT DO NOTHING`,
    [league, rows.map(f => f.home), rows.map(f => f.away), rows.map(f => f.day || israelDate(Date.parse(f.kickoff))), rows.map(f => f.kickoff)]);
  await pool.query('DELETE FROM football_fixtures WHERE kickoff < $1', [new Date(now - 21 * 24 * H)]);
  const {rows: stored} = await pool.query(
    'SELECT home, away, kickoff FROM football_fixtures WHERE league=$1 AND kickoff >= $2 AND kickoff <= $3 ORDER BY kickoff, home',
    [league, new Date(now - days * 24 * H), new Date(now)]);
  // The two tables can spell a club differently ("דורטמונד", "בורוסיה דורטמונד").
  const kept = [];
  for (const r of stored) {
    const f = {home: r.home, away: r.away, kickoff: new Date(r.kickoff).toISOString()}, teams = [...clubs(f.home), ...clubs(f.away)];
    if (!kept.some(k => israelDate(Date.parse(k.kickoff)) === israelDate(Date.parse(f.kickoff)) && [...clubs(k.home), ...clubs(k.away)].some(t => teams.includes(t)))) kept.push(f);
  }
  return kept;
}

export async function claim(pool, channel, key) {
  const {rows} = await pool.query(
    'INSERT INTO football_channel_events (channel,key) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING key', [channel, key]);
  return rows.length > 0;
}
export const release = (pool, channel, key) => pool.query('DELETE FROM football_channel_events WHERE channel=$1 AND key=$2', [channel, key]);

export function goalsMessage(league, fixture, goals) {
  const text = `🏆 ${league.country}\n⚽ השערים: ${label(fixture)}\nלמשחק הזה לא עלה תקציר מלא, אז הנה כל השערים.\n${channelLeagueTag(league)}`;
  const buttons = goals.slice(0, 8).map(g => [{text: ('⚽ ' + g.title.replace(/^⚽\s*שער\s*\|\s*/, '')).slice(0, 60), url: g.url}]);
  return {text, options: withShare({disable_web_page_preview: true, reply_markup: {inline_keyboard: buttons}})};
}

export function summaryMessage(league, day, rows) {
  const lines = rows.map(({fixture, recap, goals}) =>
    recap ? `▶️ ${label(fixture)}` : goals.length ? `⚽ ${label(fixture)} (שערים בלבד)` : `⏳ ${label(fixture)} (התקציר עוד לא עלה)`);
  const buttons = rows.filter(r => r.recap || r.goals.length).slice(0, 12).map(({fixture, recap, goals}) =>
    [{text: `${recap ? '▶️' : '⚽'} ${label(fixture)}`.slice(0, 60), url: (recap || goals[0]).url}]);
  const text = `🏆 ${league.country} · כל תקצירי הערב · ${day}\n\n${lines.join('\n')}\n\n${channelLeagueTag(league)}`;
  return {text, options: withShare({disable_web_page_preview: true, reply_markup: {inline_keyboard: buttons}})};
}

export function alertMessage(league, missing) {
  return `⚠️ RS Highlights · בדיקה עצמית\n${league.country}: אין עדיין תקציר מלא ל-${missing.length} ${missing.length === 1 ? 'משחק' : 'משחקים'}:\n`
    + missing.map(({fixture, goals}) => `• ${label(fixture)} (פתיחה ${timeFormat.format(new Date(fixture.kickoff))}): `
      + (goals.length ? `${goals.length} קטעי שערים עלו לערוץ` : 'אין גם קטעי שערים')).join('\n');
}

// Goal round-ups and the evening summary go to the channel; a game still
// without a full recap is reported privately to the channel's owner.
export async function publishMatchday(pool, channel, league, fixtures, items, {send, notify, now = Date.now(), deadline = Infinity}) {
  const report = {fixtures: fixtures.length, roundups: 0, summaries: 0, alerts: 0};
  const due = fixtures.filter(f => now >= Date.parse(f.kickoff) + AFTER_KICKOFF);
  const post = async (key, {text, options}) => {
    if (Date.now() >= deadline || !await claim(pool, channel, key)) return false;
    try {
      const response = await send(channel, text, options);
      await recordLeaguePost(pool, channel, league, response);
      return true;
    } catch (error) {
      // A rejected request can be retried next run; a timeout may already have posted.
      if ([403, 429].includes(error.code)) await release(pool, channel, key);
      throw error;
    }
  };

  for (const f of due) {
    if (report.roundups >= 3) break;
    const {recap, goals} = fixtureContent(f, items);
    if (!recap && goals.length && await post(`goals:${fixtureKey(f)}`, goalsMessage(league, f, goals))) report.roundups++;
  }

  const days = new Map();
  for (const f of fixtures) days.set(israelDay(f.kickoff), [...(days.get(israelDay(f.kickoff)) || []), f]);
  for (const [day, games] of days) {
    const last = Math.max(...games.map(f => Date.parse(f.kickoff)));
    if (now < last + AFTER_KICKOFF || now > last + 30 * H) continue;
    const rows = games.map(fixture => ({fixture, ...fixtureContent(fixture, items)}));
    // Wait for every game, or four hours after the last kick-off for half of them.
    const ready = rows.filter(r => r.recap || r.goals.length).length;
    if (ready < 2 || (ready < rows.length && (now < last + 4 * H || ready * 2 < rows.length))) continue;
    const date = new Date(last).toISOString().slice(0, 10);
    if (await post(`summary:${date}`, summaryMessage(league, day, rows))) report.summaries++;
  }

  const missing = [];
  for (const f of due) {
    if (now > Date.parse(f.kickoff) + 24 * H) continue;
    const {recap, goals} = fixtureContent(f, items);
    if (!recap && await claim(pool, channel, `alert:${fixtureKey(f)}`)) missing.push({fixture: f, goals});
  }
  if (missing.length) try { await notify(alertMessage(league, missing)); report.alerts = missing.length; } catch {}
  return report;
}
