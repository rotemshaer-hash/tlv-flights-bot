import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isClubChampionsRecap, fetchClubChampionsHighlights, UCL_CLUBS } from '../lib/ucl-clubs.js';

// Real titles from the clubs' channels, 3-24.11.2026.
test('only senior Champions League match highlights are taken from club channels', () => {
  for (const t of ['RB Leipzig - RC Lens | Highlights | UEFA Champions League', 'HIGHLIGHTS | AEK Athens 2-3 Real Madrid | Champions League',
    'Atlético de Madrid 0-2 FC Bayern | HIGHLIGHTS, 2026/27 UCL - MD4', '📺 ÖZET | Galatasaray 2-0 VfB Stuttgart | UEFA Şampiyonlar Ligi'])
    assert.equal(isClubChampionsRecap(t), true, t);
  for (const t of ['RB Leipzig - RC Lens | Highlights | UEFA Youth League', "HIGHLIGHTS | Barça 3-1 Bayern | UEFA WOMEN'S CHAMPIONS LEAGUE",
    'LIVE 🔴 Pressekonferenz nach RB Leipzig - RC Lens | UEFA Champions League', 'WARMING-UP 🔥 | Feyenoord - FC Porto | Champions League 26/27',
    'Highlights Feyenoord - Excelsior | Eredivisie 2026-2027'])
    assert.equal(isClubChampionsRecap(t), false, t);
});

test('club highlights are checked for Israel, and a match is listed once', async () => {
  const now = Date.parse('2026-11-25T06:00:00Z');
  const uploads = {
    UCkZwB4IGoNBvRmVT2gaO4XA: [['leipzigLens', 'RB Leipzig - RC Lens | Highlights | UEFA Champions League', '2026-11-24T23:02:52Z']],
    UCkzCjdRMrW2vXLx8mvPVLdQ: [['citynapoli1', 'HIGHLIGHTS | Man City 2-2 Napoli | Champions League', '2026-11-24T22:40:00Z']],
    UCTnCzHi0P6MH83er5OfZbzQ: [['napolicity1', 'Manchester City-Napoli 2-2 | Highlights | Champions League', '2026-11-24T22:50:00Z']],
    UCWV3obpZVGgJ3j9FVhEjF2Q: [['realpsv0001', 'HIGHLIGHTS | Real Madrid 5-1 PSV | Champions League', '2026-11-24T22:30:00Z']],
    UCpryVRk_VDudG8SHXgWcG0w: [['arsenalbvb1', 'Arsenal 2-2 Dortmund | Champions League highlights', '2026-11-24T22:45:00Z']],
  };
  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.hostname === 'www.googleapis.com') {
      const ids = u.searchParams.get('id').split(',');
      // Arsenal's video is blocked in Israel.
      return Response.json({items: ids.map(id => ({id, status: {privacyStatus: 'public', uploadStatus: 'processed'}, snippet: {liveBroadcastContent: 'none'},
        contentDetails: id === 'arsenalbvb1' ? {regionRestriction: {blocked: ['IL']}} : {}}))});
    }
    const entries = uploads[u.searchParams.get('channel_id')] || [];
    return new Response(`<feed>${entries.map(([id, t, p]) => `<entry><yt:videoId>${id}</yt:videoId><title>${t}</title><published>${p}</published></entry>`).join('')}</feed>`);
  };
  // Sport 5 already has Real–PSV in Hebrew.
  const sport5 = [{url: 'https://vod.sport5.co.il/?Vc=893&Vi=568817', title: 'בלינגהאם כבש שער אדיר, ריאל רמסה את פ.ס.וו', published: '2026-11-24T22:12:30Z'}];
  const result = await fetchClubChampionsHighlights(sport5, 'key', fetchImpl, now);
  assert.deepEqual(result.map(v => v.videoId), ['leipzigLens', 'napolicity1']);
  assert.equal(result[0].source, 'RB Leipzig · YouTube');
  assert.equal(await fetchClubChampionsHighlights([], '', fetchImpl, now).then(r => r.length), 0);
  assert.equal(new Set(UCL_CLUBS.map(c => c.id)).size, UCL_CLUBS.length);
});

test('an older Sport 5 headline about the same club does not hide a new match', async () => {
  const now = Date.parse('2026-11-25T06:00:00Z');
  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.hostname === 'www.googleapis.com') return Response.json({items: u.searchParams.get('id').split(',').map(id => ({id, status: {privacyStatus: 'public', uploadStatus: 'processed'}, snippet: {liveBroadcastContent: 'none'}, contentDetails: {}}))});
    return new Response(u.searchParams.get('channel_id') === 'UCWV3obpZVGgJ3j9FVhEjF2Q'
      ? '<feed><entry><yt:videoId>realpsv0001</yt:videoId><title>HIGHLIGHTS | Real Madrid 5-1 PSV | Champions League</title><published>2026-11-24T22:30:00Z</published></entry></feed>' : '<feed></feed>');
  };
  const earlier = [{title: 'שער ניצחון ענק לואלורדה בתוספת הזמן ב-2:3 של ריאל על א.א.ק', published: null, firstSeen: '2026-11-19T22:00:00Z'}];
  assert.deepEqual((await fetchClubChampionsHighlights(earlier, 'key', fetchImpl, now)).map(v => v.videoId), ['realpsv0001']);
});
