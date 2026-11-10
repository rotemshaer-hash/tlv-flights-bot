const endpoint = '/.netlify/functions/mini-highlights';
const leagues = document.querySelector('#leagues');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const heading = document.querySelector('#result-heading');
let activeRequest;
const dateFormat = new Intl.DateTimeFormat('he-IL',{dateStyle:'medium',timeZone:'Asia/Jerusalem'});

function append(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

async function selectLeague(league, button) {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  for (const item of leagues.children) item.setAttribute('aria-pressed',String(item===button));
  heading.textContent = league.label;
  results.replaceChildren();
  status.textContent = 'טוען תקצירים…';
  try {
    const response = await fetch(endpoint+'?league='+encodeURIComponent(league.key),{signal:request.signal});
    if (!response.ok) throw Error('source_unavailable');
    const {highlights} = await response.json();
    if (request.signal.aborted) return;
    status.textContent = highlights.length ? '' : 'אין כרגע תקצירים זמינים לליגה הזו.';
    for (const video of highlights) {
      const article = append(results,'article','');
      append(article,'h3',video.title).dir = 'auto';
      const date = Date.parse(video.matchDate || video.published);
      append(article,'p',video.source + (Number.isFinite(date) ? ' · '+dateFormat.format(date) : '')).dir = 'auto';
      if (video.availabilityUnverified) append(article,'p','זמינות הצפייה בישראל טרם אומתה.');
      const link = append(article,'a','▶ לצפייה בתקציר');
      link.href = video.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  } catch {
    if (!request.signal.aborted) status.textContent = 'מקור התקצירים לא זמין כרגע. לחצו שוב על הליגה כדי לנסות מחדש.';
  }
}

try {
  const response = await fetch(endpoint);
  if (!response.ok) throw Error('league_list_unavailable');
  const data = await response.json();
  for (const league of data.leagues) {
    const button = append(leagues,'button',league.label);
    button.dir = 'ltr';
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>selectLeague(league,button));
  }
  status.textContent = 'בחרו ליגה כדי לראות את התקצירים שלה.';
} catch {
  status.textContent = 'טעינת הליגות נכשלה. רעננו את המסך ונסו שוב.';
}
