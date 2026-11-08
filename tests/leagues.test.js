import { test } from "node:test";
import assert from "node:assert/strict";
import { matchLeague, LEAGUES } from "../lib/leagues.js";

test("matchLeague matches the Hebrew country button text", () => {
  assert.equal(matchLeague("ספרד").key, "spain");
  assert.equal(matchLeague("איטליה").key, "italy");
  assert.equal(matchLeague("גרמניה").key, "germany");
});

test("matchLeague matches English and league names case-insensitively", () => {
  assert.equal(matchLeague("LaLiga").key, "spain");
  assert.equal(matchLeague("Serie A").key, "italy");
  assert.equal(matchLeague(" bundesliga ").key, "germany");
});

test("matchLeague returns null for leagues that aren't offered", () => {
  assert.equal(matchLeague("אנגליה"), null);
  assert.equal(matchLeague("ישראל"), null);
});

test("every league has a YouTube channel id in the expected format", () => {
  for (const l of LEAGUES) {
    assert.match(l.channelId, /^UC[\w-]{22}$/);
  }
});
