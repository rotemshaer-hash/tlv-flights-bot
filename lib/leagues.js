// Two kinds of league:
//  - channelId: the league's official YouTube channel. Highlight videos
//    are listed one by one (and play inside Telegram). Confirmed by the
//    owner, from Israel, 08.11.2026, to actually play there.
//  - url: no official YouTube source plays in Israel (Premier League and
//    the Israeli league are geo-blocked on their official channels, and
//    so are the clubs' channels the owner tried). The Israeli rights
//    holder, Sport 1, publishes them on its own site - but its RSS feeds,
//    though declared in its HTML, are deliberately disabled (they redirect
//    to the HTML page), so the bot only links to the section, it doesn't
//    read or list Sport 1's content.
export const LEAGUES = [
  // Added as verified source links until each feed and Israel playback is tested.
  // This does not claim these leagues have no feeds; automatic intake is pending.
  {
    key: "spain",
    country: "ספרד",
    league: "LaLiga",
    channelId: "UCTv-XvfzLX3i4IGWAm4sbmA",
    aliases: ["ספרד", "spain", "laliga", "לה ליגה"],
  },
  {
    key: "italy",
    country: "איטליה",
    league: "Serie A",
    channelId: "UCBJeMCIeLQos7wacox4hmLQ",
    aliases: ["איטליה", "italy", "serie a", "סרייה א", "סרייה a"],
  },
  {
    key: "germany",
    country: "גרמניה",
    league: "Bundesliga",
    channelId: "UC6UL29enLNe4mqwTfAyeNuw",
    aliases: ["גרמניה", "germany", "bundesliga", "בונדסליגה"],
  },
  {
    key: "england",
    country: "אנגליה",
    league: "Premier League",
    source: "ספורט 1",
    url: "https://sport1.maariv.co.il/world-soccer/premier-league/video/",
    aliases: ["אנגליה", "england", "premier league", "פרמייר ליג", "ליגה אנגלית"],
  },
  {
    key: "israel",
    country: "ישראל",
    league: "ליגת העל",
    source: "ספורט 1",
    url: "https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/",
    aliases: ["ישראל", "israel", "ליגת העל", "ligat haal"],
  },
  {
    key: "champions",
    country: "ליגת האלופות",
    league: "UEFA Champions League",
    source: "UEFA",
    url: "https://www.uefa.com/uefachampionsleague/video/",
    aliases: ["ליגת אלופות", "ליגת האלופות", "אלופות", "צ'מפיונס", "champions league", "uefa champions league", "ucl"],
  },
  {
    key: "france",
    country: "צרפת",
    league: "Ligue 1",
    source: "ערוץ Ligue 1 הרשמי",
    url: "https://www.youtube.com/@Ligue1",
    aliases: ["צרפת", "ליגה צרפתית", "ליגה צרפתית ראשונה", "הליגה הצרפתית", "france", "ligue 1"],
  },
  {
    key: "argentina",
    country: "ארגנטינה",
    league: "Liga Profesional de Fútbol",
    source: "AFA Play",
    url: "https://afaplay.tv/",
    notice: "ייתכן שנדרשת הרשמה או חבילה אצל הספק; הבוט אינו מספק גישה בתשלום.",
    aliases: ["ארגנטינה", "ליגה ארגנטינאית", "הליגה הארגנטינאית", "argentina", "liga profesional", "lpf"],
  },
  {
    key: "usa",
    country: "ארה״ב",
    league: "MLS",
    source: "אתר MLS הרשמי",
    url: "https://www.mlssoccer.com/video/topics/match-highlights/",
    aliases: ["ארה״ב", 'ארה"ב', "ארצות הברית", "ליגה ארה״ב", 'ליגה ארה"ב', "ליגה אמריקאית", "הליגה האמריקאית", "usa", "mls"],
  },
  {
    key: "israel-national",
    country: "לאומית ישראל",
    league: "ליגה לאומית ישראל",
    source: "ספורט 5",
    url: "https://www.sport5.co.il/liga.aspx?FolderId=80",
    aliases: ["לאומית ישראל", "לאומית", "ליגה לאומית", "ליגה לאומית ישראל", "הליגה הלאומית", "liga leumit", "israel national"],
  },
];

export const YOUTUBE_LEAGUES = LEAGUES.filter((l) => l.channelId);
export const LINK_LEAGUES = LEAGUES.filter((l) => l.url);

export const ALL_LEAGUES_LABEL = "כל הליגות";

export function matchLeague(text) {
  const t = text.trim().toLowerCase();
  return LEAGUES.find((l) => l.aliases.includes(t)) || null;
}

