import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cupRecaps } from '../lib/uefa-cups.js';

// Europa League, 26.11.2026.
const fixtures = [
  {home: 'בשיקטאש', away: 'הפועל באר שבע', kickoff: '2026-11-26T17:45:00.000Z'},
  {home: 'פרנצווארוש', away: 'צלייה', kickoff: '2026-11-26T20:00:00.000Z'}];
const now = Date.parse('2026-11-26T22:30:00Z');

test('a cup keeps tonight\'s recaps of its own games only', () => {
  const kept = cupRecaps([
    {title: 'בשיקטאש - הפועל באר שבע 2:1', published: '2026-11-26T19:50:00Z'},
    {title: 'הפועל באר שבע נפלה בטורקיה: 2:1 לבשיקטאש', firstSeen: '2026-11-26T19:55:00Z'},
    // Sport 5's short form for Hapoel Be\'er Sheva.
    {title: 'בשיקטאש - ב״ש 1:0', firstSeen: '2026-11-26T20:40:00Z'},
    {title: 'שער! בשיקטאש עלתה ל-1:0', published: '2026-11-26T18:05:00Z', goalsOnly: true},
    // An older round still on the page: one club of tonight's games, no date.
    {title: 'סלאח בחוץ: פרנצווארוש הביסה 0:4 את טרבזונספור', firstSeen: '2026-11-26T20:30:00Z'},
    // Another competition on the same page.
    {title: 'צמד לגורדון: 1:4 גדול לבארסה על סבאח', firstSeen: '2026-11-26T20:30:00Z'},
    // Last week's game of a club playing tonight.
    {title: 'הפועל באר שבע - בשיקטאש 0:0', published: '2026-11-19T19:50:00Z'}], fixtures, now);
  assert.deepEqual(kept.map(v => v.title), ['בשיקטאש - הפועל באר שבע 2:1', 'הפועל באר שבע נפלה בטורקיה: 2:1 לבשיקטאש', 'בשיקטאש - ב״ש 1:0', 'שער! בשיקטאש עלתה ל-1:0']);
});

test('Sport 1 Europa League videos are read from its own section only', async () => {
  const {parseMatchPage} = await import('../lib/match-sources.js');
  const a = (path, title) => `<article><a href="https://sport1.maariv.co.il/world-soccer/${path}/" aria-label="${title}">${title}</a></article>`;
  const page = parseMatchPage('europa-sport1', [
    a('europa-league/video/1990303', 'צפו בתקציר: ענאן חלאילי וקריסטל פאלאס סיימו ב-1:1 מול הופנהיים'),
    a('premier-league/video/1991363', 'צפו: מרטין אודגור העניק לארסנל 0:1 קטן על האל'),
    a('europa-league/video/2004110', 'ציון 3 עונה 1 פרק 92')].join(''), 20);
  assert.deepEqual(page.highlights.map(v => v.url.split('/').at(-2)), ['1990303']);
});

test('a club\'s YouTube highlight counts for the cup only right after its cup game', async () => {
  const {fetchClubCupHighlights} = await import('../lib/cup-clubs.js');
  const games = [{home: 'אולימפיאקוס', away: 'מילאן', kickoff: '2026-11-26T17:45:00.000Z'}, {home: 'יובנטוס', away: 'אומוניה', kickoff: '2026-11-26T17:45:00.000Z'}];
  const entry = (id, title, published) => `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><published>${published}</published></entry>`;
  const feeds = {
    'UCKcx1uK38H4AOkmfv4ywlrg': entry('milanHL0001', 'Highlights | Olympiacos-Milan 1-2', '2026-11-26T22:10:00Z')
      + entry('milanLeague', 'Highlights | Milan-Inter 2-1 | Serie A', '2026-11-23T22:10:00Z')
      + entry('milanPress1', 'Press conference | Olympiacos-Milan', '2026-11-26T21:00:00Z'),
    'UCLzKhsxrExAC6yAdtZ-BOWw': entry('juveWomen01', 'Highlights | Juventus Women 3-0 Roma', '2026-11-26T21:00:00Z')
      + entry('juveBlocked', 'HIGHLIGHTS | Juventus 2-0 Omonia', '2026-11-26T21:30:00Z')
  };
  const api = [];
  const fetchImpl = async url => {
    const u = new URL(url);
    if (u.hostname === 'www.googleapis.com') { const ids = u.searchParams.get('id').split(','); api.push(...ids);
      return Response.json({items: ids.filter(id => id !== 'juveBlocked').map(id => ({id, status: {privacyStatus: 'public', uploadStatus: 'processed', embeddable: true}, snippet: {liveBroadcastContent: 'none'}, contentDetails: {}}))}); }
    return new Response(`<feed>${feeds[u.searchParams.get('channel_id')] || ''}</feed>`);
  };
  const health = {};
  const kept = await fetchClubCupHighlights('europa', games, 'key', fetchImpl, Date.parse('2026-11-27T08:00:00Z'), health);
  assert.deepEqual(kept.map(v => v.url), ['https://youtu.be/milanHL0001']);
  assert.equal(kept[0].source, 'AC Milan · YouTube');
  // The league game, the press conference and the women's game never reach the Israel check.
  assert.deepEqual(api.sort(), ['juveBlocked', 'milanHL0001']);
});
