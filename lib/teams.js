// A curated starter catalogue, not a complete league roster. Clubs stay grouped
// by their source country; no claim about current division membership is made.
const rows = [
 ['spain','real-madrid','ריאל מדריד',['Real Madrid']],
 ['spain','barcelona','ברצלונה',['Barcelona','Barça','Barca']],
 ['spain','atletico','אתלטיקו מדריד',['Atletico','Atlético']],
 ['spain','athletic','אתלטיק בילבאו',['Athletic Club','Athletic Bilbao']],
 ['spain','sociedad','ריאל סוסיאדד',['Real Sociedad']],
 ['spain','betis','בטיס',['Betis']],
 ['italy','milan','מילאן',['AC Milan','Milan']],
 ['italy','inter','אינטר',['Inter','Internazionale']],
 ['italy','juventus','יובנטוס',['Juventus']],
 ['italy','napoli','נאפולי',['Napoli']],
 ['italy','roma','רומא',['Roma']],
 ['italy','lazio','לאציו',['Lazio']],
 ['germany','bayern','באיירן מינכן',['Bayern','Bayern München']],
 ['germany','dortmund','דורטמונד',['Dortmund']],
 ['germany','leverkusen','לברקוזן',['Leverkusen']],
 ['germany','frankfurt','פרנקפורט',['Frankfurt']],
 ['germany','leipzig','לייפציג',['Leipzig']],
 ['germany','stuttgart','שטוטגרט',['Stuttgart']],
];
export const TEAMS = rows.map(([league,key,name,aliases])=>({league,key,name,aliases}));
const normalize = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function matchesTeams(title, league, keys) {
 const selected = TEAMS.filter(t=>t.league === league && keys.includes(t.key));
 if (!selected.length) return true;
 const normalized = normalize(title);
 return selected.some(t=>t.aliases.some(alias=>new RegExp('(^|[^a-z0-9])'+normalize(alias).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=$|[^a-z0-9])').test(normalized)));
}
