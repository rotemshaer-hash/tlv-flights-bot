import { videoAvailability } from './video-availability.js';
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
  // Ligue 1's per-match recaps carry no recap word, only "| 10ème journée - Ligue 1";
  // the Israeli league body titles them "מחזור 13 | תקציר: A - B 2-1".
  return /highlight|resumen|résumé|resume du match|sintesi|zusammenfassung|\|\s*\d+(?:ème|e)\s+journée\s*-\s*Ligue\s*1|^מחזור\s+\d+\s*\|\s*תקציר:/i.test(title);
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
  return segment ? segment.replace(/^(?:MAXI\s+)?SINTESI\s+/i, "").toLowerCase().replace(/[^a-zà-ÿ]/g, "") : null;
}

// Minimal copy of the JSON-blob extractor also used in national-highlights.js.
// Not shared via import: that module already imports isHighlight from here,
// and importing back would create a cycle.
function extractJson(text, name) {
  const marker = new RegExp("(?:var\\s+)?" + name + "\\s*=\\s*").exec(text);
  if (!marker) return null;
  const start = marker.index + marker[0].length;
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (escaped) escaped = false; else if (c === "\\") escaped = true; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) { try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; } }
  }
  return null;
}

// The public Atom feed only ever returns the channel's most recent 15
// uploads. Several official league channels now post many short clips a
// day, so a real match-highlights upload can scroll past that window
// within hours of going up even though the channel still posts one every
// matchday. When the feed alone yields nothing, fall back to the channel's
// "Videos" grid, which surfaces more than 15 without pagination, and keep
// only the titles isHighlight already recognizes.
const AGE_UNITS = { second: 1e3, minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6, year: 31536e6 };

// The grid has only YouTube's floored relative age ("1 day ago" = 24-47h).
// Converting it as-is never makes a video look older than it is, and every
// "2 days ago" or older lands outside the channel publisher's 48-hour rule.
// That rule is skipped for undated videos, so an entry without an age is
// dropped rather than passed on undated.
export function videosPageHighlights(html, now = Date.now()) {
  const root = extractJson(html, "ytInitialData");
  const out = new Map();
  (function walk(value) {
    if (!value || typeof value !== "object") return;
    const old = value.videoRenderer, newer = value.lockupViewModel;
    const id = old?.videoId || newer?.contentId;
    const metadata = newer?.metadata?.lockupMetadataViewModel;
    const title = old?.title?.runs?.map((v) => v.text).join("") || metadata?.title?.content;
    const ageText = old?.publishedTimeText?.simpleText || JSON.stringify(metadata?.metadata || {});
    const age = /(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i.exec(ageText || "");
    if (/^[\w-]{11}$/.test(id || "") && isHighlight(title || "") && age && !/streamed|premiered/i.test(ageText)) {
      const published = new Date(now - Number(age[1]) * AGE_UNITS[age[2].toLowerCase()]).toISOString();
      out.set(id, { videoId: id, title, published });
    }
    for (const child of Object.values(value)) if (typeof child === "object") walk(child);
  })(root);
  return [...out.values()];
}

async function fetchVideosPage(channelId, fetchImpl) {
  try {
    const res = await fetchImpl(`https://www.youtube.com/channel/${channelId}/videos?hl=en&gl=IL`, {
      signal: AbortSignal.timeout(6000),
      headers: { accept: "text/html" },
    });
    if (!res.ok) return [];
    return videosPageHighlights(await res.text());
  } catch {
    return [];
  }
}

// League channels file each round's recaps in a playlist ("RESÚMENES J12",
// "Matchday 9 - 2026/27"). Its feed holds the whole round with exact dates,
// where the channel feed has only whatever the last 15 uploads left room for.
export function roundPlaylistIds(html, pattern, count = 2) {
  const root = extractJson(html, "ytInitialData");
  const found = [];
  (function walk(value) {
    if (found.length >= count || !value || typeof value !== "object") return;
    const lockup = value.lockupViewModel;
    const title = lockup?.metadata?.lockupMetadataViewModel?.title?.content;
    if (/^PL[\w-]{10,}$/.test(lockup?.contentId || "") && pattern.test(title || "") && !found.includes(lockup.contentId)) { found.push(lockup.contentId); return; }
    for (const child of Object.values(value)) if (typeof child === "object") walk(child);
  })(root);
  return found;
}

async function fetchPlaylist(id, fetchImpl) {
  const feed = await fetchImpl(`https://www.youtube.com/feeds/videos.xml?playlist_id=${id}`, {
    signal: AbortSignal.timeout(6000), headers: { accept: "application/atom+xml, application/xml" },
  });
  if (!feed.ok) throw new Error(`YouTube playlist ${id} failed: ${feed.status}`);
  const xml = await feed.text();
  if (!/<feed(?:\s|>)/.test(xml)) throw new Error("Invalid YouTube playlist feed");
  return parseFeed(xml);
}

// The two newest round playlists, so the previous round stays listed while
// the current one fills up.
async function fetchRoundPlaylists(channelId, pattern, fetchImpl, count = 2) {
  const page = await fetchImpl(`https://www.youtube.com/channel/${channelId}/playlists?hl=en`, {
    signal: AbortSignal.timeout(6000), headers: { accept: "text/html" },
  });
  if (!page.ok) throw new Error(`YouTube playlists ${channelId} failed: ${page.status}`);
  const ids = roundPlaylistIds(await page.text(), pattern, count);
  const lists = await Promise.allSettled(ids.map((id) => fetchPlaylist(id, fetchImpl)));
  return lists.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}

// A channel can carry several competitions (the Israeli league body posts
// both divisions); then only its playlists are read, never the channel feed.
async function playlistEntries(channelId, options, fetchImpl) {
  if (options.playlistId) return fetchPlaylist(options.playlistId, fetchImpl);
  return fetchRoundPlaylists(channelId, options.roundPlaylist, fetchImpl, options.rounds);
}

const lastFeeds=new Map();
async function fetchFeed(channelId,fetchImpl) {
  const primary=feedUrl(channelId);
  let failure;
  for(const url of [primary,primary.replace('www.youtube.com','youtube.com')]){
    try {
      const res=await fetchImpl(url,{signal:AbortSignal.timeout(8000),headers:{accept:'application/atom+xml, application/xml'}});
      if(!res.ok)throw new Error(`YouTube feed ${channelId} failed: ${res.status}`);
      const xml=await res.text();
      if(!/<feed(?:\s|>)/.test(xml))throw new Error('Invalid YouTube feed');
      const entries=parseFeed(xml);
      if(fetchImpl===fetch)lastFeeds.set(channelId,{entries,time:Date.now()});
      return {entries,cached:false};
    }catch(error){failure=error;}
  }
  const cached=fetchImpl===fetch&&lastFeeds.get(channelId);
  if(cached&&Date.now()-cached.time<24*60*60*1000)return {entries:cached.entries,cached:true};
  throw failure;
}

export async function fetchHighlights(channelId, limit, fetchImpl = fetch, options = {}) {
  let entries,cached=false,round=[];
  if(options.playlistOnly) entries=await playlistEntries(channelId,options,fetchImpl);
  else [{entries,cached},round]=await Promise.all([fetchFeed(channelId,fetchImpl),
    options.roundPlaylist||options.playlistId?playlistEntries(channelId,options,fetchImpl).catch(()=>[]):[]]);
  const time=e=>Date.parse(e.published)||0;
  const merged=[...round,...entries.filter(e=>!round.some(r=>r.videoId===e.videoId))].sort((a,b)=>time(b)-time(a));
  // League filters run before the limit so excluded uploads can't use up the slots.
  const wanted=e=>isHighlight(e.title)&&!options.exclude?.test(e.title)&&(!options.include||options.include.test(e.title));
  let candidates=merged.filter(wanted);
  let deepened=false;
  if(!candidates.length&&!options.playlistOnly){
    const extra=await fetchVideosPage(channelId,fetchImpl);
    const kept=extra.filter(wanted);
    if(kept.length){candidates=kept;deepened=true;}
  }
  let availabilityOmitted=0;
  if(options.checkRegion){
    // This exact official club upload is the same fixture as the reported
    // blocked Serie A upload; never use team-name guesses across fixtures.
    const replacement={gdRtRsSLbOU:{videoId:'5b4BaFzojaI',title:'Highlights: Fiorentina - Juventus 2 - 2',source:'ACF Fiorentina · YouTube',matchDate:'2026-11-08',published:null}};
    // One YouTube Data API call answers for all candidates; YouTube's watch
    // page, read one video at a time, no longer shows the allowed countries.
    let allowed=null;
    if(options.availableIds)try{allowed=await options.availableIds(candidates.slice(0,20).map(e=>e.videoId));}catch{}
    const checked=await Promise.all(candidates.slice(0,20).map(async e=>{
      const status=e.videoId==='gdRtRsSLbOU'?'blocked':allowed?(allowed.has(e.videoId)?'allowed':'blocked'):await videoAvailability(e.videoId,fetchImpl,options.checkRegion);
      if(status==='allowed')return e;
      const alternate=replacement[e.videoId];
      if(alternate&&(allowed?allowed.has(alternate.videoId):await videoAvailability(alternate.videoId,fetchImpl,options.checkRegion)==='allowed'))return {...e,...alternate,matchGroup:matchKey(e.title)};
      if(status==='unknown')return {...e,availabilityUnverified:true};
      availabilityOmitted++;return null;
    }));
    candidates=checked.filter(Boolean).sort((a,b)=>Number(!!a.availabilityUnverified)-Number(!!b.availabilityUnverified));
  }
  const seen = new Set();
  const highlights = [];
  for (const e of candidates) {
    if (!isHighlight(e.title)) continue;
    const key = e.matchGroup || matchKey(e.title) || e.videoId;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    highlights.push(e);
    if (highlights.length === limit) break;
  }
  return { total: entries.length, highlights, cached, ...(deepened?{deepened}:{}), ...(options.checkRegion?{availabilityOmitted,checkedRegion:options.checkRegion}:{}) };
}

