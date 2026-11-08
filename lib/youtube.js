// Reads a channel's public uploads feed (Atom XML, no API key, no quota)
// and keeps only match-highlight videos. The feed returns the latest ~15
// uploads, which for these league channels is a few days of content.

export function feedUrl(channelId) {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decodeEntities(m[1].trim()) : null;
}

export function parseFeed(xml) {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  return entries
    .map((block) => ({
      videoId: tag(block, "yt:videoId"),
      title: tag(block, "title"),
      published: tag(block, "published"),
    }))
    .filter((e) => e.videoId && e.title);
}

// Highlight titles across these channels use the league's own wording
// (English "Highlights", Spanish "Resumen", Italian "Sintesi"/"Highlights",
// German "Zusammenfassung"). Shorts are excluded - they're clips, not a
// full match recap.
export function isHighlight(title) {
  if (/#shorts?\b/i.test(title)) return false;
  return /highlight|resumen|sintesi|zusammenfassung/i.test(title);
}

export async function fetchHighlights(channelId, limit, fetchImpl = fetch) {
  const res = await fetchImpl(feedUrl(channelId));
  if (!res.ok) throw new Error(`YouTube feed ${channelId} failed: ${res.status}`);
  const entries = parseFeed(await res.text());
  return { total: entries.length, highlights: entries.filter((e) => isHighlight(e.title)).slice(0, limit) };
}
