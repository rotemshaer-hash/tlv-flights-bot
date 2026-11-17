const endpoint = '/.netlify/functions/mini-highlights';
const leagues = document.querySelector('#leagues');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const heading = document.querySelector('#result-heading');
let activeRequest;
const dateFormat = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'Asia/Jerusalem'});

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
  status.textContent = 'Loading highlights…';
  try {
    const response = await fetch(endpoint+'?league='+encodeURIComponent(league.key),{signal:AbortSignal.any([request.signal,AbortSignal.timeout(35000)])});
    if (!response.ok) throw Error('source_unavailable');
    const {highlights} = await response.json();
    if (request.signal.aborted) return;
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

