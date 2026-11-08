// Official league YouTube channels whose highlight videos were confirmed
// (by the owner, from Israel, 08.11.2026) to actually play in Israel.
// Premier League and the Israeli league were blocked there, so they're
// left out until an official source that plays in Israel is found -
// unofficial re-uploads are deliberately not used.
export const LEAGUES = [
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
];

export const ALL_LEAGUES_LABEL = "כל הליגות";

export function matchLeague(text) {
  const t = text.trim().toLowerCase();
  return LEAGUES.find((l) => l.aliases.includes(t)) || null;
}
