const endpoint = '/.netlify/functions/mini-highlights';
const leagues = document.querySelector('#leagues');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const heading = document.querySelector('#result-heading');
const teams = document.querySelector('#teams');
let activeRequest;
// Hebrew names for the leagues; the flag stays from the server's label.
const HEBREW = {spain:'ליגה הספרדית',italy:'סרייה A',germany:'בונדסליגה',england:'פרמייר ליג',
  westham:'ווסטהאם יונייטד',israel:'ליגת העל',champions:'ליגת האלופות',europa:'הליגה האירופית',
  france:'ליג 1',argentina:'הליגה הארגנטינאית',usa:'MLS',
  'israel-national':'ליגה לאומית',
  'uefa-national':'נבחרות אירופה',nba:'NBA','fifa-national':'נבחרות העולם'};
const label = league => HEBREW[league.key] ? (league.label.match(/^\S+\s/)?.[0]||'')+HEBREW[league.key] : league.label;
const dateFormat = new Intl.DateTimeFormat('he-IL',{dateStyle:'medium',timeZone:'Asia/Jerusalem'});

function append(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

async function selectLeague(league, button, team = '') {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  for (const item of leagues.children) item.setAttribute('aria-pressed',String(item===button));
  heading.textContent = team ? label(league)+' · '+team : label(league);
  if (!team) { teams.replaceChildren(); teams.hidden = true; }
  results.replaceChildren();
  status.textContent = 'טוען תקצירים…';
  try {
    const query = '?league='+encodeURIComponent(league.key)+(team ? '&team='+encodeURIComponent(team) : '');
    const response = await fetch(endpoint+query,{signal:AbortSignal.any([request.signal,AbortSignal.timeout(35000)])});
    if (!response.ok) throw Error('source_unavailable');
    const {highlights, teams: clubs} = await response.json();
    if (request.signal.aborted) return;
    if (!team && clubs?.length) showTeams(league, button, clubs);
    for (const item of teams.children) item.setAttribute('aria-pressed',String(item.dataset.team===team));
    status.textContent = highlights.length ? `${highlights.length} תקצירים${league.key==='uefa-national'?' · מה-48 השעות האחרונות':''}. ייתכן שחסרים משחקים.` : 'אין כרגע תקצירים בליגה הזו.';
    for (const video of highlights) {
      const article = append(results,'article','');
      append(article,'h3',video.title).dir = 'auto';
      const date = Date.parse(video.matchDate || video.published);
      append(article,'p',video.source + (Number.isFinite(date) ? ' · '+(video.matchDate ? 'תאריך המשחק: ' : 'פורסם: ')+dateFormat.format(date) : '')).dir = 'auto';
      if (video.availabilityUnverified) append(article,'p','לא נבדק אם הסרטון זמין לצפייה בישראל.');
      if (video.requiresRegistration) append(article,'p','נדרש חשבון UEFA · ההרשמה חינמית');
      const link = append(article,'a',video.requiresRegistration?'▶ לצפייה ב-UEFA · הרשמה':'▶ לצפייה בתקציר');
      link.href = video.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  } catch {
    if (!request.signal.aborted) status.textContent = 'המקור לא זמין כרגע. לחצו שוב על הליגה כדי לנסות שוב.';
  }
}

// Club filter for leagues whose source names both clubs in every title.
function showTeams(league, leagueButton, clubs) {
  teams.replaceChildren();
  for (const club of ['', ...clubs]) {
    const chip = append(teams,'button',club || 'כל הקבוצות');
    chip.dir = 'auto';
    chip.dataset.team = club;
    chip.addEventListener('click',()=>selectLeague(league,leagueButton,club));
  }
  teams.hidden = false;
}

try {
  const response = await fetch(endpoint,{signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error('league_list_unavailable');
  const data = await response.json();
  for (const league of data.leagues) {
    const button = append(leagues,'button',label(league));
    button.dir = 'rtl';
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>selectLeague(league,button));
  }
  status.textContent = 'בחרו ליגה כדי לראות את התקצירים האחרונים.';
} catch {
  status.textContent = 'לא הצלחנו לטעון את הליגות. רעננו ונסו שוב.';
}

