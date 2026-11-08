// Read-only health check: for each league, whether its YouTube feed loads,
// how many uploads it returned, how many passed the highlight filter, and
// a few raw titles so the filter can be checked against real wording.
// Exposes nothing private - only public video titles.
import { YOUTUBE_LEAGUES } from "../../lib/leagues.js";
import { feedUrl, parseFeed, isHighlight } from "../../lib/youtube.js";

export default async () => {
  const report = {};
  for (const league of YOUTUBE_LEAGUES) {
    try {
      const res = await fetch(feedUrl(league.channelId));
      if (!res.ok) {
        report[league.key] = { ok: false, status: res.status };
        continue;
      }
      const entries = parseFeed(await res.text());
      report[league.key] = {
        ok: true,
        total: entries.length,
        highlights: entries.filter((e) => isHighlight(e.title)).length,
        titles: entries.slice(0, 8).map((e) => `${isHighlight(e.title) ? "[H] " : ""}${e.title}`),
      };
    } catch (err) {
      report[league.key] = { ok: false, error: String(err.message || err) };
    }
  }
  return new Response(JSON.stringify(report, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8" },
  });
};
