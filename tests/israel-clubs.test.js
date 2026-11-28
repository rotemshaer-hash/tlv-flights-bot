import { test } from 'node:test';
import assert from 'node:assert/strict';
import { israeliTeams, gameOf, gameKey } from '../lib/israel-clubs.js';

// Sport 5's Ligat HaAl table, 28.11.2026.
const clubs = ['מכבי נתניה', 'הפועל באר שבע', 'מכבי פתח תקוה', 'הפועל תל אביב', 'בני סכנין', 'מכבי חיפה', 'הפועל רמת גן',
  'הפועל קרית שמונה', 'הפועל חיפה', 'עירוני טבריה', 'מכבי תל אביב', 'הפועל פתח תקווה', "בית''ר ירושלים", 'הפועל ירושלים'];
const teamsOf = israeliTeams(clubs);

test('Israeli clubs are recognised by every name headlines use', () => {
  assert.deepEqual(teamsOf('שוב בפסגה: 1:3 למכבי ת"א על הפועל פ"ת').sort(), ['הפועל פתח תקוה', 'מכבי תל אביב']);
  assert.deepEqual(teamsOf('שוב איכזבה: מכבי חיפה נכנעה 0:1 לסכנין').sort(), ['בני סכנין', 'מכבי חיפה']);
  assert.deepEqual(teamsOf('חזרה לליגה: בית"ר ניצחה את הפועל י-ם 1:3 בדרבי').sort(), ['בית"ר ירושלים', 'הפועל ירושלים']);
  assert.deepEqual(teamsOf("צפו: אגאדה הציל נקודה להפ' חיפה מול טבריה, שסיימה ב-1:1").sort(), ['הפועל חיפה', 'עירוני טבריה']);
  assert.deepEqual(teamsOf('מחזור 10 | תקציר: הפועל ב"ש - הפועל ת"א 1-0').sort(), ['הפועל באר שבע', 'הפועל תל אביב']);
  // "חיפה" alone could be either club, so it names neither.
  assert.deepEqual(teamsOf('ניצחון בחיפה'), []);
});

test('a recap belongs to a game of the current round only', () => {
  const fixtures = [{home: 'בני סכנין', away: 'מכבי חיפה', day: '2026-11-28', kickoff: null},
    {home: 'מכבי נתניה', away: 'הפועל באר שבע', day: '2026-11-30', kickoff: '2026-11-30T18:00:00.000Z'}];
  const now = Date.parse('2026-11-28T22:00:00Z');
  const g = gameOf('שוב איכזבה: מכבי חיפה נכנעה 0:1 לסכנין', fixtures, teamsOf, now);
  assert.equal(gameKey('israel', g), 'il:israel:בני סכנין|מכבי חיפה|2026-11-28');
  // Same clubs, the official recap a day later, still the same game and key.
  assert.equal(gameOf('מחזור 11 | תקציר: בני סכנין - מכבי חיפה 1-0', fixtures, teamsOf, now + 86400000), g);
  // A game not played yet, and a European game of an Israeli club, are no game here.
  assert.equal(gameOf('מכבי נתניה - הפועל באר שבע 2:2', fixtures, teamsOf, now), null);
  assert.equal(gameOf('צפו: בשיקטאש ניצחה 1:2 את הפועל באר שבע', fixtures, teamsOf, now), null);
});
