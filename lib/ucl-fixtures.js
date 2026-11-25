import { load } from 'cheerio';
import { israelTime } from './sport5-blog.js';

const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const isoDay = d => { const [dd, mm, yy] = d.split('.'); return `20${yy}-${mm}-${dd}`; };

// Sport 5's matchday tables. Upcoming games: "סבאח - ברצלונה | ד' | 25.11.26 | 19:45"
// (Israel time). Finished games move to a second table that keeps the date
// but drops the kick-off time.
export function championsFixtures(html) {
  const $ = load(html), out = [];
  $('[data-ajax-id^="cycle-games-"] table.result-table tr').each((_i, row) => {
    const r = $(row), home = clean(r.find('a[id*="ancHostTeam"]').first().text()), away = clean(r.find('a[id*="ancGuestTeam"]').first().text());
    const cells = r.find('td').map((_j, td) => clean($(td).text())).get();
    const date = cells.find(c => /^\d\d\.\d\d\.\d\d$/.test(c)), time = cells.find(c => /^\d\d:\d\d$/.test(c));
    if (!home || !away || !date) return;
    out.push({home: home.slice(0, 60), away: away.slice(0, 60), day: isoDay(date), kickoff: time ? israelTime(`${date} - ${time}`) : null});
  });
  return out.slice(0, 40);
}
