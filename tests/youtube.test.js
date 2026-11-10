import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeed, isHighlight, decodeEntities, fetchHighlights, feedUrl, matchKey } from "../lib/youtube.js";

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
