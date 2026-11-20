const endpoint = '/.netlify/functions/mini-highlights';
const leagues = document.querySelector('#leagues');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const heading = document.querySelector('#result-heading');
const teams = document.querySelector('#teams');
let activeRequest;
const dateFormat = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'Asia/Jerusalem'});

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
  heading.textContent = team ? league.label+' · '+team : league.label;
  if (!team) { teams.replaceChildren(); teams.hidden = true; }
  results.replaceChildren();
  status.textContent = 'Loading highlights…';
  try {
    const query = '?league='+encodeURIComponent(league.key)+(team ? '&team='+encodeURIComponent(team) : '');
    const response = await fetch(endpoint+query,{signal:AbortSignal.any([request.signal,AbortSignal.timeout(35000)])});
    if (!response.ok) throw Error('source_unavailable');
    const {highlights, teams: clubs} = await response.json();
    if (request.signal.aborted) return;
    if (!team && clubs?.length) showTeams(league, button, clubs);
    for (const item of teams.children) item.setAttribute('aria-pressed',String(item.dataset.team===team));
    status.textContent = highlights.length ? `${highlights.length} highlights available${league.key==='uefa-national'?' · Published within the last 48 hours':''}. Coverage may be incomplete.` : 'No highlights are currently available.';
    for (const video of highlights) {
      const article = append(results,'article','');
      append(article,'h3',video.title).dir = 'auto';
      const date = Date.parse(video.matchDate || video.published);
      append(article,'p',video.source + (Number.isFinite(date) ? ' · '+(video.matchDate ? 'Match date: ' : 'Published: ')+dateFormat.format(date) : '')).dir = 'auto';
      if (video.availabilityUnverified) append(article,'p','Playback availability in Israel has not been verified.');
      if (video.requiresRegistration) append(article,'p','UEFA account required · Free registration');
      const link = append(article,'a',video.requiresRegistration?'▶ Watch on UEFA · Sign up':'▶ Watch highlights');
      link.href = video.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  } catch {
    if (!request.signal.aborted) status.textContent = 'The source is temporarily unavailable. Tap the league again to retry.';
  }
}

// Club filter for leagues whose source names both clubs in every title.
function showTeams(league, leagueButton, clubs) {
  teams.replaceChildren();
  for (const club of ['', ...clubs]) {
    const chip = append(teams,'button',club || 'All clubs');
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
    const button = append(leagues,'button',league.label);
    button.dir = 'ltr';
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>selectLeague(league,button));
  }
  status.textContent = 'Select a league to see its latest highlights.';
} catch {
  status.textContent = 'Could not load the leagues. Refresh and try again.';
}

