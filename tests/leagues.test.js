import { test } from "node:test";
import assert from "node:assert/strict";
import { matchLeague, YOUTUBE_LEAGUES, LINK_LEAGUES, LEAGUES } from "../lib/leagues.js";

test("matchLeague matches the Hebrew country button text", () => {
  assert.equal(matchLeague("ספרד").key, "spain");
  assert.equal(matchLeague("איטליה").key, "italy");
  assert.equal(matchLeague("גרמניה").key, "germany");
  assert.equal(matchLeague("אנגליה").key, "england");
  assert.equal(matchLeague("ישראל").key, "israel");
});

test("matchLeague matches English and league names case-insensitively", () => {
  assert.equal(matchLeague("LaLiga").key, "spain");
  assert.equal(matchLeague("Serie A").key, "italy");
  assert.equal(matchLeague(" bundesliga ").key, "germany");
  assert.equal(matchLeague("Premier League").key, "england");
});

test("matchLeague returns null for leagues that aren't offered", () => {
  assert.equal(matchLeague("יפן"), null);
  assert.equal(matchLeague("j league"), null);
});

test("every YouTube league has a channel id in the expected format", () => {
  for (const l of YOUTUBE_LEAGUES) {
    assert.match(l.channelId, /^UC[\w-]{22}$/);
  }
});

test("link leagues use the verified official or broadcaster HTTPS destination", () => {
  const expected = { 'uefa-national':'www.uefa.com', england: 'sport1.maariv.co.il', champions: 'www.sport5.co.il', europa: 'www.sport5.co.il', conference: 'www.sport5.co.il' };
  assert.equal(LINK_LEAGUES.length, Object.keys(expected).length);
  for (const l of LINK_LEAGUES) {
    const url = new URL(l.url);
    assert.equal(url.protocol, 'https:'); assert.equal(url.hostname, expected[l.key]); assert.ok(l.source);
  }
});

test("every league is exactly one kind: YouTube channel or link", () => {
  for (const l of LEAGUES) {
    assert.ok(Boolean(l.channelId) !== Boolean(l.url), `${l.key} must have channelId xor url`);
  }
});


test('all five requested additions resolve in Hebrew and English, without confusing Israeli divisions', () => {
  for(const [name,key] of [['ליגת אלופות','champions'],['ליגה צרפתית ראשונה','france'],['ליגה ארגנטינאית','argentina'],['ליגה ארה"ב','usa'],['ליגה לאומית ישראל','israel-national'],['Ligue 1','france'],['MLS','usa']])assert.equal(matchLeague(name)?.key,key,name);
  assert.equal(matchLeague('ישראל').key,'israel'); assert.equal(matchLeague('לאומית').key,'israel-national');
  assert.equal(new Set(LEAGUES.map(l=>l.key)).size,LEAGUES.length);
});

test('NBA resolves in Hebrew and English and keeps only full-game highlights', () => {
  for (const name of ['NBA','נבא','כדורסל']) assert.equal(matchLeague(name)?.key,'nba',name);
  const nba=LEAGUES.find(l=>l.key==='nba');
  const keep=t=>nba.include.test(t)&&!nba.exclude.test(t);
  assert.equal(keep('KNICKS at TIMBERWOLVES | FULL GAME HIGHLIGHTS | November 19, 2026'),true);
  assert.equal(keep('EXTENDED: KNICKS at TIMBERWOLVES | FULL GAME HIGHLIGHTS | November 19, 2026'),false);
  assert.equal(keep('HEAT at RAPTORS | NBA PRESEASON FULL GAME HIGHLIGHTS | October 3, 2026'),false);
  assert.equal(keep("Giannis, Bam, Klay & The Heat Are ROLLING | 6-Game Win Streak Highlights"),false);
});

test('LaLiga drops round-playlist promos but keeps match recaps', () => {
  const spain=LEAGUES.find(l=>l.key==='spain');
  assert.equal(spain.exclude.test('The Highlight Hattrick of MD13 by Goalitos LALIGA!'),true);
  assert.equal(spain.exclude.test('LEVANTE UD 1 - 1 ELCHE CF | RESUMEN LALIGA EA SPORTS'),false);
});
