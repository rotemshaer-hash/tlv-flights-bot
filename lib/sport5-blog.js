import { load } from 'cheerio';
import { teamsIn } from './ucl-clubs.js';

const clean = s => String(s || '').replace(/\s+/g, ' ').trim();

// The matchday fixture table links each played game to Sport 5's live blog
// ("דקה אחר דקה"), which embeds the evening's recaps and goal clips. The
// morning after, the table moves to the next matchday; the page's article
// list ("חגיגת שערים: צפו בתקצירי ליגת האלופות") still links the blogs.
export function blogLinks(html) {
  const $ = load(html), out = new Set();
  const add = href => {
    try {
      const u = new URL(href, 'https://www.sport5.co.il/');
      if (u.origin === 'https://www.sport5.co.il' && u.pathname.toLowerCase() === '/dayevents.aspx' && /^\d+$/.test(u.searchParams.get('docID') || '')) out.add(u.href);
    } catch {}
  };
  $('[data-ajax-id^="cycle-games-"] a[id*="ancReview"]').each((_i, e) => add($(e).attr('href')));
  $('a[href*="dayevents.aspx"]').each((_i, e) => add($(e).attr('href')));
  return [...out].slice(0, 6);
}

// "25.11.26 - 00:04", Israel time.
export function israelTime(text) {
  const m = /(\d\d)\.(\d\d)\.(\d\d)\s*-\s*(\d\d):(\d\d)/.exec(text || '');
  if (!m) return null;
  const naive = Date.UTC(2000 + +m[3], +m[2] - 1, +m[1], +m[4], +m[5]);
  const local = new Date(new Date(naive).toLocaleString('en-US', {timeZone: 'Asia/Jerusalem'}));
  const utc = new Date(new Date(naive).toLocaleString('en-US', {timeZone: 'UTC'}));
  return new Date(naive - (local - utc)).toISOString();
}

function playerUrl(src) {
  try {
    const u = new URL(src), media = new URL(u.searchParams.get('src'));
    const name = /^\/Redirector\/sport5\/manifest\/([\w-]+)\/HLS\/playlist\.m3u8$/.exec(media.pathname)?.[1];
    if (u.protocol !== 'https:' || u.hostname !== 'watch.sport5.co.il' || media.hostname !== 'sport5api.akamaized.net' || !name) return null;
    return {url: u.href, name};
  } catch { return null; }
}

// `teamsOf` names the clubs in a text: the Champions League table by default,
// a cup's own fixture list for the Europa and Conference Leagues.
const uclTeams = text => teamsIn(text, true);
export function parseBlog(html, teamsOf = uclTeams) {
  const $ = load(html), posts = [];
  $('div.table_cont_daka > div > div').filter((_i, e) => ($(e).attr('style') || '').includes('font-size:14px')).each((_i, e) => {
    const post = $(e), player = playerUrl(post.find('iframe[src^="https://watch.sport5.co.il"]').first().attr('src'));
    if (!player) return;
    const heading = clean(post.find('strong').first().text());
    const body = clean(post.clone().find('script,iframe,blockquote').remove().end().text());
    const published = israelTime(post.find('.dakadate').text());
    // The heading names the game; the body only when the heading doesn't ("כבר בדקה ה-2, שער ראשון!").
    const named = teamsOf(heading), teams = named.length ? named : teamsOf(body);
    // A recap's heading is the scoreline ("אינטר - שטוטגרט 0:2"). Its file was
    // "…_VO_TAK_…" on 24.11 and "…_VO_INTER_…" on 25.11; goal files say "GOAL".
    const recap = !/GOAL/i.test(player.name) && /\S\s+-\s+\S.*\d+:\d+$/.test(heading);
    if (published && teams.length) posts.push({kind: recap ? 'recap' : 'goal', title: heading, url: player.url, name: player.name, published, teams: recap ? teamsOf(heading) : teams});
  });
  // Sport 5 has reused one recap file under another game's heading; a file
  // used twice stays only where its name matches the game.
  const counts = new Map(posts.filter(p => p.kind === 'recap').map(p => [p.name, 0]));
  for (const p of posts) if (p.kind === 'recap') counts.set(p.name, counts.get(p.name) + 1);
  return posts.filter(p => p.kind !== 'recap' || counts.get(p.name) === 1 || teamsIn(p.name.replace(/_/g, ' ')).some(t => p.teams.includes(t)));
}

const sameNight = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) < 36 * 3600000;

// Full blog recaps for games the VOD list lacks; failing that, the game's goal clips.
export function blogFill(existing, posts, teamsOf = uclTeams) {
  const listed = existing.map(v => ({teams: teamsOf(v.title), when: v.published || v.firstSeen}));
  const covered = (teams, when) => listed.some(l => l.when && sameNight(l.when, when) && l.teams.some(t => teams.includes(t)));
  const added = [];
  for (const p of posts.filter(p => p.kind === 'recap').sort((a, b) => Date.parse(b.published) - Date.parse(a.published))) {
    if (p.teams.length < 2 || covered(p.teams, p.published)) continue;
    listed.push({teams: p.teams, when: p.published});
    added.push({id: p.url, url: p.url, title: p.title, published: p.published, source: 'Sport 5', requiresRegistration: false});
  }
  for (const p of posts.filter(p => p.kind === 'goal').sort((a, b) => Date.parse(a.published) - Date.parse(b.published))) {
    if (covered(p.teams, p.published)) continue;
    added.push({id: p.url, url: p.url, title: `⚽ שער | ${p.title}`, published: p.published, source: 'Sport 5 · Goal clip', requiresRegistration: false, goalsOnly: true});
  }
  return added;
}
