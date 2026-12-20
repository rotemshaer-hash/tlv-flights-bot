// Discovery uses official YouTube feeds or fixed broadcaster/league pages.
// Page adapters return individual match URLs only. Empty/blocked discovery
// produces an explicit unavailable response, never a league-homepage fallback.
export const LEAGUES = [
  {
    key: "spain",
    icon: "🇪🇸",
    country: "ספרד",
    league: "LaLiga",
    channelId: "UCTv-XvfzLX3i4IGWAm4sbmA",
    roundPlaylist: /^RESÚMENES J\d+ \| LALIGA/i,
    // The round playlist also carries promos ("The Highlight Hattrick of MD13 by Goalitos").
    exclude: /goalitos|hat-?trick of/i,
    aliases: ["ספרד", "spain", "laliga", "לה ליגה"],
  },
  {
    key: "italy",
    icon: "🇮🇹",
    country: "איטליה",
    league: "Serie A",
    channelId: "UCBJeMCIeLQos7wacox4hmLQ",
    checkRegion: "IL",
    roundPlaylist: /^English Highlights \| Round \d+ \| Serie A/i,
    aliases: ["איטליה", "italy", "serie a", "סרייה א", "סרייה a"],
  },
  {
    key: "germany",
    icon: "🇩🇪",
    country: "גרמניה",
    league: "Bundesliga",
    channelId: "UC6UL29enLNe4mqwTfAyeNuw",
    roundPlaylist: /^Matchday \d+ - \d{4}\/\d{2}$/i,
    aliases: ["גרמניה", "germany", "bundesliga", "בונדסליגה"],
  },
  {
    key: "england",
    icon: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
    country: "אנגליה",
    league: "Premier League",
    source: "Sport 1",
    url: "https://sport1.maariv.co.il/vod/world-soccer/premier-league/",
    aliases: ["אנגליה", "england", "premier league", "פרמייר ליג", "ליגה אנגלית"],
  },
  // A single club: West Ham play in the Championship, with Manor Solomon. Its own
  // channel posts each game as "... | Championship Highlights" (and an
  // "Extended" copy, skipped). EFL footage can be geo-blocked, so Israel is checked.
  {
    key: "westham",
    icon: "⚒️",
    country: "ווסטהאם",
    league: "West Ham United",
    source: "West Ham · YouTube",
    channelId: "UCCNOsmurvpEit9paBOzWtUg",
    checkRegion: "IL",
    include: /\|\s*(?:Championship|FA Cup|Carabao Cup|EFL Cup|Premier League)\s+Highlights/i,
    exclude: /extended|\bu-?\d\d\b|women|reaction|live:|goal of the/i,
    aliases: ["ווסטהאם", "וסטהאם", "west ham", "west ham united", "הפטישים"],
  },
  {
    key: "israel",
    icon: "🇮🇱",
    country: "ישראל",
    league: "Israeli Premier League",
    source: "IPFL · YouTube",
    // The league body's channel carries both divisions: read only its
    // per-round recap playlists ("תקצירים 26/27: מחזור 10 בליגת Winner").
    channelId: "UCxjaVFauWASy0CuJfHKZeiw",
    roundPlaylist: /^תקצירים \d+\/\d+: מחזור \d+ בליגת Winner$/,
    playlistOnly: true,
    aliases: ["ישראל", "israel", "ליגת העל", "ligat haal"],
  },
  {
    key: "champions",
    icon: "🏆",
    country: "ליגת האלופות",
    league: "UEFA Champions League",
    source: "Sport 5",
    url: "https://www.sport5.co.il/liga.aspx?FolderID=397",
    aliases: ["ליגת אלופות", "ליגת האלופות", "אלופות", "צ'מפיונס", "champions league", "uefa champions league", "ucl"],
  },
  {
    key: "europa",
    icon: "🟠",
    country: "הליגה האירופית",
    league: "UEFA Europa League",
    source: "Sport 5",
    url: "https://www.sport5.co.il/liga.aspx?FolderID=400",
    aliases: ["הליגה האירופית", "ליגה אירופית", "האירופית", "europa league", "uefa europa league", "uel"],
    noBaseline: true,
  },
  {
    key: "france",
    icon: "🇫🇷",
    country: "צרפת",
    league: "Ligue 1",
    source: "Ligue 1 · YouTube",
    channelId: "UCQsH5XtIc9hONE1BQjucM0g",
    roundPlaylist: /^\d+(?:ème|e) journée - Ligue 1/i,
    aliases: ["צרפת", "ליגה צרפתית", "ליגה צרפתית ראשונה", "הליגה הצרפתית", "france", "ligue 1"],
  },
  {
    key: "argentina",
    icon: "🇦🇷",
    country: "ארגנטינה",
    league: "Liga Profesional de Fútbol",
    source: "Liga Profesional · YouTube",
    channelId: "UCJmCVoUfCBQb9lcfXIS8nXQ",
    roundPlaylist: /\| Torneo Mercado Libre/i,
    // The channel also posts the reserve tournament ("#TorneoProyección").
    exclude: /proyecci[oó]n|reserva/i,
    aliases: ["ארגנטינה", "ליגה ארגנטינאית", "הליגה הארגנטינאית", "argentina", "liga profesional", "lpf"],
  },
  {
    key: "usa",
    icon: "🇺🇸",
    country: "ארה״ב",
    league: "MLS",
    source: "MLS · YouTube",
    channelId: "UCSZbXT5TLLW_i-5W8FZpFsg",
    aliases: ["ארה״ב", 'ארה"ב', "ארצות הברית", "ליגה ארה״ב", 'ליגה ארה"ב', "ליגה אמריקאית", "הליגה האמריקאית", "usa", "mls"],
  },
  {
    key: "israel-national",
    icon: "🇮🇱",
    country: "לאומית ישראל",
    league: "Liga Leumit",
    source: "IPFL · YouTube",
    // Season playlist "ליגה לאומית 26/27 - תקצירים"; it isn't listed on the
    // channel's playlists page, so the id needs updating each season.
    channelId: "UCxjaVFauWASy0CuJfHKZeiw",
    playlistId: "PLMPxbjaOI9v4",
    playlistOnly: true,
    aliases: ["לאומית ישראל", "לאומית", "ליגה לאומית", "ליגה לאומית ישראל", "הליגה הלאומית", "liga leumit", "israel national"],
  },
  {key:'uefa-national',icon:'🌍',country:'UEFA National Teams',league:'UEFA National Teams',source:'UEFA',url:'https://www.uefa.com/uefanationsleague/',aliases:['uefa national teams','uefa nations league','נבחרות אופא']},
  // Basketball, added at the owner's request alongside the football competitions.
  {key:'nba',icon:'🏀',country:'NBA',league:'NBA',source:'NBA · YouTube',channelId:'UCWJ2lWNubArHWmf3FIHbfcQ',
   include:/full game highlights/i,exclude:/^extended\b|preseason/i,aliases:['nba','נבא','אן בי איי','כדורסל','כדורסל nba']},
  {key:'fifa-national',icon:'🌐',country:'FIFA National Teams',league:'FIFA National Teams',source:'FIFA · YouTube',channelId:'UCpcTrCXblq78GZrTUTLWeBw',include:/world cup|qualifier|nations|international|asean/i,exclude:/club|futsal|beach|efootball|esports|u-?\d\d\b|women|femenin|féminin/i,aliases:['fifa national teams','fifa','נבחרות פיפא']},
];

export const YOUTUBE_LEAGUES = LEAGUES.filter((l) => l.channelId);
export const LINK_LEAGUES = LEAGUES.filter((l) => l.url);

export const ALL_LEAGUES_LABEL = "כל הליגות";

// Hebrew names, shown everywhere the bot, channel and site name a league.
export const HEBREW_NAMES = {
  spain: "הליגה הספרדית", italy: "סרייה A", germany: "בונדסליגה", england: "פרמייר ליג",
  westham: "ווסטהאם יונייטד", israel: "ליגת העל", champions: "ליגת האלופות", europa: "הליגה האירופית",
  france: "ליג 1", argentina: "הליגה הארגנטינאית", usa: "MLS", "israel-national": "ליגה לאומית",
  "uefa-national": "נבחרות אירופה", nba: "NBA", "fifa-national": "נבחרות העולם",
};
export const hebrewName = (league) => HEBREW_NAMES[league.key] || league.league;
export const leagueLabel = (league) => `${league.icon} ${hebrewName(league)}`;

export function matchLeague(text) {
  const t = text.trim().toLowerCase();
  // Keyboards sent before the Hebrew names still carry "icon + English name".
  return LEAGUES.find((l) => l.aliases.includes(t) || l.league.toLowerCase() === t || hebrewName(l).toLowerCase() === t
    || leagueLabel(l).toLowerCase() === t || `${l.icon} ${l.league}`.toLowerCase() === t) || null;
}

