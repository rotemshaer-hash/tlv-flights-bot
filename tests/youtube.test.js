import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeed, isHighlight, decodeEntities, fetchHighlights, feedUrl, matchKey, videosPageHighlights, roundPlaylistIds } from "../lib/youtube.js";

// Trimmed to the shape of a real YouTube channel Atom feed.
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
 <title>Bundesliga</title>
 <entry>
  <id>yt:video:abc123</id>
  <yt:videoId>abc123</yt:videoId>
  <title>Bayern München - Dortmund 3-1 | Highlights | Matchday 10</title>
  <published>2026-11-07T19:30:00+00:00</published>
 </entry>
 <entry>
  <id>yt:video:def456</id>
  <yt:videoId>def456</yt:videoId>
  <title>Top 5 Goals of the Week &amp; More</title>
  <published>2026-11-06T10:00:00+00:00</published>
 </entry>
 <entry>
  <id>yt:video:ghi789</id>
  <yt:videoId>ghi789</yt:videoId>
  <title>What a finish! #shorts highlights</title>
  <published>2026-11-06T09:00:00+00:00</published>
 </entry>
</feed>`;

test("parseFeed extracts video id, title, and published date per entry", () => {
  const entries = parseFeed(FEED);
  assert.equal(entries.length, 3);
  assert.deepEqual(entries[0], {
    videoId: "abc123",
    title: "Bayern München - Dortmund 3-1 | Highlights | Matchday 10",
    published: "2026-11-07T19:30:00+00:00",
  });
});

test("parseFeed decodes XML entities in titles", () => {
  assert.equal(parseFeed(FEED)[1].title, "Top 5 Goals of the Week & More");
});

test("parseFeed ignores the feed-level <title>", () => {
  assert.ok(parseFeed(FEED).every((e) => e.title !== "Bundesliga"));
});

test("isHighlight matches highlight wording in each league's language", () => {
  assert.equal(isHighlight("Inter - Milan 2-1 | Highlights | Serie A"), true);
  assert.equal(isHighlight("Resumen de Real Madrid vs Barcelona (2-1)"), true);
  assert.equal(isHighlight("Juventus-Roma 1-0 | Sintesi"), true);
  assert.equal(isHighlight("Leipzig - Köln | Zusammenfassung"), true);
});

test("isHighlight rejects non-highlight videos and shorts", () => {
  assert.equal(isHighlight("Top 5 Goals of the Week"), false);
  assert.equal(isHighlight("Press conference ahead of matchday 11"), false);
  assert.equal(isHighlight("What a finish! #shorts highlights"), false);
});

test("decodeEntities handles named and numeric entities", () => {
  assert.equal(decodeEntities("A &amp; B &#39;x&#39; &#x2013; C"), "A & B 'x' – C");
});

test("fetchHighlights filters to highlights and respects the limit", async () => {
  let requested;
  const fakeFetch = async (url) => {
    requested = url;
    return { ok: true, text: async () => FEED };
  };
  const result = await fetchHighlights("UCtest", 5, fakeFetch);
  assert.equal(requested, feedUrl("UCtest"));
  assert.equal(result.total, 3);
  assert.deepEqual(
    result.highlights.map((h) => h.videoId),
    ["abc123"]
  );
});

// Real titles from the live feeds, 08.11.2026.
test("matchKey extracts the same key regardless of title language or score", () => {
  assert.equal(
    matchKey("Il Grifone Cade in Casa | GENOA-MILAN | HIGHLIGHTS | SERIE A ENILIVE 2026/27"),
    matchKey("Pulisic On Target Again | GENOA-MILAN | HIGHLIGHTS | Serie A 2026/27")
  );
  assert.equal(matchKey("REAL SOCIEDAD 1 - 0 RAYO VALLECANO | RESUMEN LALIGA EA SPORTS"), "realsociedadrayovallecano");
  assert.equal(
    matchKey("Suzuki Became Man of the Match! | SC FREIBURG - UNION BERLIN | Highlights | Matchday 9 – Bundesliga"),
    "scfreiburgunionberlin"
  );
});

test("matchKey returns null when no team-vs-team segment exists", () => {
  assert.equal(matchKey("Top 5 Goals of the Week"), null);
});

test("fetchHighlights drops the second upload of the same match", async () => {
  const feed = `<feed>
   <entry><yt:videoId>it1</yt:videoId><title>Il Grifone Cade in Casa | GENOA-MILAN | HIGHLIGHTS | SERIE A ENILIVE 2026/27</title><published>2026-11-08T10:00:00+00:00</published></entry>
   <entry><yt:videoId>en1</yt:videoId><title>Pulisic On Target Again | GENOA-MILAN | HIGHLIGHTS | Serie A 2026/27</title><published>2026-11-08T09:59:00+00:00</published></entry>
   <entry><yt:videoId>it2</yt:videoId><title>La Dea Torna a Vincere | MONZA-ATALANTA | HIGHLIGHTS | SERIE A ENILIVE 2026/27</title><published>2026-11-08T09:00:00+00:00</published></entry>
  </feed>`;
  const fakeFetch = async () => ({ ok: true, text: async () => feed });
  const result = await fetchHighlights("UCtest", 5, fakeFetch);
  assert.deepEqual(
    result.highlights.map((h) => h.videoId),
    ["it1", "it2"]
  );
});

test("fetchHighlights throws on a failed feed request", async () => {
  const fakeFetch = async () => ({ ok: false, status: 404 });
  await assert.rejects(() => fetchHighlights("UCbad", 5, fakeFetch), /404/);
});


test("feed retries the alternate YouTube hostname after an upstream failure", async () => {
  const urls = [];
  const result = await fetchHighlights("UCtest", 5, async (url) => {
    urls.push(url);
    return urls.length === 1 ? new Response(null, {status: 503}) : new Response(FEED);
  });
  assert.equal(new URL(urls[1]).hostname, "youtube.com");
  assert.equal(result.highlights[0].videoId, "abc123");
});

// The channel posted no highlight-worded video in its 15 most recent
// uploads (all shorts/previews), but one is sitting further back in the
// "Videos" grid. This is the real shape of several league channels today.
const NO_HIGHLIGHT_FEED = `<feed>
 <entry><yt:videoId>short1</yt:videoId><title>Amazing skills #shorts</title><published>2026-11-10T10:00:00+00:00</published></entry>
 <entry><yt:videoId>press1</yt:videoId><title>Press conference ahead of matchday 12</title><published>2026-11-09T10:00:00+00:00</published></entry>
</feed>`;
const VIDEOS_PAGE = `<html><script>var ytInitialData = {"a":{"videoRenderer":{"videoId":"deephigh001","title":{"runs":[{"text":"Real Madrid 2-1 Sevilla | Highlights | LaLiga"}]},"publishedTimeText":{"simpleText":"5 hours ago"}}},"b":{"videoRenderer":{"videoId":"deepshort01","title":{"runs":[{"text":"Top skills #shorts"}]},"publishedTimeText":{"simpleText":"1 hour ago"}}},"c":{"videoRenderer":{"videoId":"deepnodate1","title":{"runs":[{"text":"Getafe 0-0 Alaves | Highlights | LaLiga"}]}}}};</script></html>`;

test("fetchHighlights falls back to the channel's videos page when the feed has no highlights", async () => {
  const urls = [];
  const before = Date.now();
  const result = await fetchHighlights("UCtest", 5, async (url) => {
    urls.push(url);
    return { ok: true, text: async () => (url.includes("/videos?") ? VIDEOS_PAGE : NO_HIGHLIGHT_FEED) };
  });
  assert.equal(urls.length, 2);
  assert.ok(urls[1].includes(`/channel/UCtest/videos`));
  assert.deepEqual(result.highlights.map((h) => h.videoId), ["deephigh001"]);
  const age = before - Date.parse(result.highlights[0].published);
  assert.ok(age >= 5 * 36e5 - 1000 && age <= 5 * 36e5 + 1000);
  assert.equal(result.deepened, true);
});

test("videosPageHighlights converts lockup ages and leaves out undated or streamed entries", () => {
  const now = Date.parse("2026-11-19T12:00:00Z");
  const lockup = (id, title, label) => ({lockupViewModel:{contentId:id,metadata:{lockupMetadataViewModel:{title:{content:title},metadata:{contentMetadataViewModel:{metadataRows:[{metadataParts:[{text:{content:"1K"}},{accessibilityLabel:label}]}]}}}}}});
  const data = {items:[
    lockup("lockday0001", "A - B | Highlights", "1 day ago"),
    lockup("lockweek001", "C - D | Highlights", "2 weeks ago"),
    lockup("lockstream1", "E - F | Highlights", "Streamed 3 hours ago"),
    {lockupViewModel:{contentId:"locknoage01",metadata:{lockupMetadataViewModel:{title:{content:"G - H | Highlights"}}}}},
  ]};
  const out = videosPageHighlights(`var ytInitialData = ${JSON.stringify(data)};`, now);
  assert.deepEqual(out, [
    {videoId:"lockday0001", title:"A - B | Highlights", published:"2026-11-18T12:00:00.000Z"},
    {videoId:"lockweek001", title:"C - D | Highlights", published:"2026-11-05T12:00:00.000Z"},
  ]);
});

test("fetchHighlights does not fetch the videos page when the feed already has a highlight", async () => {
  let calls = 0;
  await fetchHighlights("UCtest", 5, async () => {
    calls++;
    return { ok: true, text: async () => FEED };
  });
  assert.equal(calls, 1);
});

test("fetchHighlights stays empty, without throwing, when the videos page fallback also fails", async () => {
  const result = await fetchHighlights("UCtest", 5, async (url) => {
    if (url.includes("/videos?")) throw new Error("network down");
    return { ok: true, text: async () => NO_HIGHLIGHT_FEED };
  });
  assert.deepEqual(result.highlights, []);
  assert.equal(result.deepened, undefined);
});

// Real titles, 08.11.2026.
test("Ligue 1 per-match recaps count as highlights; its goal and save reels don't", () => {
  assert.equal(isHighlight("L’OM ENFONCE Lens et S’EMPARE de la 4e place | 10ème journée - Ligue 1 McDonald's 26/27"), true);
  assert.equal(isHighlight("TOUS LES BUTS de la 10ème journée | Ligue 1 McDonald's 26/27"), false);
  assert.equal(isHighlight("Le TOP ARRÊTS de la 10ème journée | Ligue 1 McDonald's 26/27"), false);
});

test("matchKey pairs Serie A's MAXI SINTESI upload with the plain one", () => {
  assert.equal(
    matchKey("MAXI SINTESI FROSINONE-SASSUOLO 4-2 | EXTENDED HIGHLIGHTS | SERIE A ENILIVE 2026/27"),
    matchKey("FROSINONE-SASSUOLO 4-2 | EXTENDED HIGHLIGHTS | SERIE A 2026/27")
  );
});

const PLAYLISTS_PAGE = `<script>var ytInitialData = {"items":[
 {"lockupViewModel":{"contentId":"PLcfzmFFKo_tg","metadata":{"lockupMetadataViewModel":{"title":{"content":"BALONES DE ORO LALIGA"}}}}},
 {"lockupViewModel":{"contentId":"PLSuR0_cfFOdQ","metadata":{"lockupMetadataViewModel":{"title":{"content":"RESÚMENES J12 | LALIGA EA SPORTS 2026/27"}}}}},
 {"lockupViewModel":{"contentId":"PLVmODk4KdGhw","metadata":{"lockupMetadataViewModel":{"title":{"content":"RESÚMENES J11 | LALIGA EA SPORTS 2026/27"}}}}}]};</script>`;

test("roundPlaylistIds picks the two newest playlists matching the league's round pattern", () => {
  assert.deepEqual(roundPlaylistIds(PLAYLISTS_PAGE, /^RESÚMENES J\d+ \| LALIGA/i), ["PLSuR0_cfFOdQ", "PLVmODk4KdGhw"]);
  assert.deepEqual(roundPlaylistIds(PLAYLISTS_PAGE, /^Matchday \d+/i), []);
});

test("fetchHighlights adds the round playlist's recaps to the channel feed, newest first", async () => {
  const round = `<feed><title>RESÚMENES J12</title>
   <entry><yt:videoId>round000001</yt:videoId><title>VALENCIA CF 0 - 3 REAL MADRID | RESUMEN LALIGA EA SPORTS</title><published>2026-11-07T22:08:36+00:00</published></entry>
   <entry><yt:videoId>round000002</yt:videoId><title>ATLÉTICO DE MADRID 1 - 2 FC BARCELONA | RESUMEN LALIGA EA SPORTS</title><published>2026-11-08T22:07:57+00:00</published></entry>
  </feed>`;
  const urls = [];
  const result = await fetchHighlights("UCtest", 5, async (url) => {
    urls.push(url);
    const text = url.includes("/playlists?") ? PLAYLISTS_PAGE : url.includes("playlist_id=PLSuR0_cfFOdQ") ? round : FEED;
    return { ok: true, text: async () => text };
  }, { roundPlaylist: /^RESÚMENES J\d+ \| LALIGA/i });
  assert.ok(urls.some((u) => u.endsWith("playlist_id=PLSuR0_cfFOdQ")));
  assert.deepEqual(result.highlights.map((h) => h.videoId), ["round000002", "round000001", "abc123"]);
});

test("a failed playlist lookup leaves the channel feed result unchanged", async () => {
  const result = await fetchHighlights("UCtest", 5, async (url) => {
    if (url.includes("/playlists?")) throw new Error("blocked");
    return { ok: true, text: async () => FEED };
  }, { roundPlaylist: /^RESÚMENES/i });
  assert.deepEqual(result.highlights.map((h) => h.videoId), ["abc123"]);
});

test("the Israeli league body's recap titles count as highlights", () => {
  assert.equal(isHighlight("מחזור 13 | תקציר: מ.ס. קריית ים - מ.ס. אשדוד 0-4"), true);
  assert.equal(isHighlight("מחזור 13 | השערים היפים"), false);
});

test("playlist-only leagues never read the channel feed or the videos grid", async () => {
  const urls = [];
  const playlist = `<feed><entry><yt:videoId>leumit00001</yt:videoId><title>מחזור 13 | תקציר: הפועל ראשל"צ - הפועל רעננה 2-1</title><published>2026-11-08T12:21:37+00:00</published></entry></feed>`;
  const result = await fetchHighlights("UCtest", 5, async (url) => {
    urls.push(url);
    return { ok: true, text: async () => playlist };
  }, { playlistId: "PLMPxbjaOI9v4", playlistOnly: true });
  assert.deepEqual(urls, ["https://www.youtube.com/feeds/videos.xml?playlist_id=PLMPxbjaOI9v4"]);
  assert.deepEqual(result.highlights.map((h) => h.videoId), ["leumit00001"]);
  await assert.rejects(fetchHighlights("UCtest", 5, async () => ({ ok: false, status: 404 }), { playlistId: "PLx", playlistOnly: true }), /404/);
});

test("league exclusions apply before the limit so they can't crowd out wanted recaps", async () => {
  const feed = `<feed>${[1, 2, 3].map((i) => `<entry><yt:videoId>reserve${i}</yt:videoId><title>BOCA ${i} - 0 RIVER I Resumen del partido I #TorneoProyección</title><published>2026-11-14T0${i}:00:00+00:00</published></entry>`).join("")}
   <entry><yt:videoId>first00001</yt:videoId><title>UNIÓN 2 - 0 VÉLEZ | Resumen del partido | #TorneoMercadoLibre</title><published>2026-11-07T00:00:00+00:00</published></entry></feed>`;
  const result = await fetchHighlights("UCtest", 2, async () => ({ ok: true, text: async () => feed }), { exclude: /proyecci[oó]n/i });
  assert.deepEqual(result.highlights.map((h) => h.videoId), ["first00001"]);
});

test('region check: one API answer decides every candidate; if the API fails, the old check runs', async () => {
  const {fetchHighlights} = await import('../lib/youtube.js');
  const {LEAGUES} = await import('../lib/leagues.js');
  const westham = LEAGUES.find(l => l.key === 'westham');
  const entry = (id, title, p) => `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><published>${p}</published></entry>`;
  const feed = '<feed>' + entry('whBristol01', 'Mukasa and Pablo Win It in Seven Minutes! | West Ham 2-0 Bristol City | Championship Highlights', '2026-12-12T17:49:33Z')
    + entry('whExtended1', 'West Ham 0-2 Middlesbrough | Championship Extended Highlights', '2026-12-08T23:50:46Z')
    + entry('whBoro00001', 'West Ham 0-2 Middlesbrough | Championship Highlights', '2026-12-08T22:31:48Z')
    + entry('whU21000001', 'West Ham U21 4-1 Jong Genk | Premier League International Cup Highlights', '2026-12-10T11:46:58Z') + '</feed>';
  const fetchImpl = async url => String(url).includes('/watch?') ? new Response('<html></html>') : new Response(feed);
  const opts = {checkRegion: 'IL', include: westham.include, exclude: westham.exclude};
  const r = await fetchHighlights(westham.channelId, 15, fetchImpl, {...opts, availableIds: async () => new Set(['whBristol01'])});
  assert.deepEqual(r.highlights.map(v => [v.videoId, !!v.availabilityUnverified]), [['whBristol01', false]]);
  assert.equal(r.availabilityOmitted, 1);
  const fallback = await fetchHighlights(westham.channelId, 15, fetchImpl, {...opts, availableIds: async () => { throw Error('quota'); }});
  assert.deepEqual(fallback.highlights.map(v => [v.videoId, !!v.availabilityUnverified]), [['whBristol01', true], ['whBoro00001', true]]);
});
