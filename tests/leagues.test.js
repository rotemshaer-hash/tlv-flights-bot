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
  assert.equal(matchLeague("צרפת"), null);
  assert.equal(matchLeague("ligue 1"), null);
});

test("every YouTube league has a channel id in the expected format", () => {
  for (const l of YOUTUBE_LEAGUES) {
    assert.match(l.channelId, /^UC[\w-]{22}$/);
  }
});

test("link leagues point at the rights holder's https video page and name it", () => {
  assert.deepEqual(
    LINK_LEAGUES.map((l) => l.key),
    ["england", "israel"]
  );
  for (const l of LINK_LEAGUES) {
    assert.match(l.url, /^https:\/\/sport1\.maariv\.co\.il\/.+\/video\/$/);
    assert.ok(l.source);
  }
});

test("every league is exactly one kind: YouTube channel or link", () => {
  for (const l of LEAGUES) {
    assert.ok(Boolean(l.channelId) !== Boolean(l.url), `${l.key} must have channelId xor url`);
  }
});
