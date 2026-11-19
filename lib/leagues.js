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
    aliases: ["ספרד", "spain", "laliga", "לה ליגה"],
  },
  {
    key: "italy",
    icon: "🇮🇹",
    country: "איטליה",
    league: "Serie A",
    channelId: "UCBJeMCIeLQos7wacox4hmLQ",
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
    url: "https://sport1.maariv.co.il/world-soccer/premier-league/video/",
    aliases: ["אנגליה", "england", "premier league", "פרמייר ליג", "ליגה אנגלית"],
  },
  {
    key: "israel",
    icon: "🇮🇱",
    country: "ישראל",
    league: "Israeli Premier League",
    source: "Sport 1",
    url: "https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/",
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
    source: "Sport 5",
    url: "https://www.sport5.co.il/liga.aspx?FolderId=80",
    aliases: ["לאומית ישראל", "לאומית", "ליגה לאומית", "ליגה לאומית ישראל", "הליגה הלאומית", "liga leumit", "israel national"],
  },
  {key:'uefa-national',icon:'🌍',country:'UEFA National Teams',league:'UEFA National Teams',source:'UEFA',url:'https://www.uefa.com/uefanationsleague/',aliases:['uefa national teams','uefa nations league','נבחרות אופא']},
  {key:'fifa-national',icon:'🌐',country:'FIFA National Teams',league:'FIFA National Teams',source:'FIFA · YouTube',channelId:'UCpcTrCXblq78GZrTUTLWeBw',aliases:['fifa national teams','fifa','נבחרות פיפא']},
];

export const YOUTUBE_LEAGUES = LEAGUES.filter((l) => l.channelId);
export const LINK_LEAGUES = LEAGUES.filter((l) => l.url);

export const ALL_LEAGUES_LABEL = "כל הליגות";

export const leagueLabel = (league) => `${league.icon} ${league.league}`;

export function matchLeague(text) {
  const t = text.trim().toLowerCase();
  return LEAGUES.find((l) => l.aliases.includes(t) || l.league.toLowerCase() === t || leagueLabel(l).toLowerCase() === t) || null;
}

