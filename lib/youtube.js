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
      return Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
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
  if (/#shorts?\b|classic|compilation|all goals|best goals|best moments|archive/i.test(title)) return false;
  return /highlight|resumen|résumé|resume du match|sintesi|zusammenfassung/i.test(title);
}

// The pipe-separated segment naming the two teams ("GENOA-MILAN",
// "SC FREIBURG - UNION BERLIN", "REAL SOCIEDAD 1 - 0 RAYO VALLECANO"),
// reduced to letters only so score and spacing differences don't matter.
// Serie A uploads each match twice (Italian and English titles); this
// key is how the second copy is recognized as the same match.
export function matchKey(title) {
  const segment = title
    .split("|")
    .map((s) => s.trim())
    .find((s) => /\S\s*-\s*\S/.test(s) && s === s.toUpperCase() && /[A-Z]/.test(s));
  return segment ? segment.toLowerCase().replace(/[^a-zà-ÿ]/g, "") : null;
}

export async function fetchHighlights(channelId, limit, fetchImpl = fetch) {
  const res = await fetchImpl(feedUrl(channelId), { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`YouTube feed ${channelId} failed: ${res.status}`);
  const entries = parseFeed(await res.text());

  const seen = new Set();
  const highlights = [];
  for (const e of entries) {
    if (!isHighlight(e.title)) continue;
    const key = matchKey(e.title);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    highlights.push(e);
    if (highlights.length === limit) break;
  }
  return { total: entries.length, highlights };
}

