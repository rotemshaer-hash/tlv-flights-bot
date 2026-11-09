const leagues={spain:['LaLiga',true],italy:['Serie A',true],germany:['Bundesliga',true],england:['Premier League',false,'ספורט 1'],israel:['ליגת העל',false,'ספורט 1'],champions:['UEFA Champions League',false,'UEFA'],france:['Ligue 1',true,'ערוץ Ligue 1 הרשמי'],argentina:['Liga Profesional de Fútbol',true,'ערוץ הליגה הרשמי'],usa:['MLS',true,'אתר MLS הרשמי'],'israel-national':['ליגה לאומית ישראל',false,'ספורט 5']};
for(const button of document.querySelectorAll('[data-league]'))button.addEventListener('click',()=>{
 document.querySelectorAll('[data-league]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 const [name,hasFeed,source]=leagues[button.dataset.league];
 document.querySelector('#league-title').textContent=name;
 document.querySelector('#source-badge').textContent=hasFeed?'תקצירים + התראות':'איתור תקצירי משחקים';
 document.querySelector('#league-description').textContent=hasFeed?'תקצירים מערוץ הליגה הרשמי ביוטיוב. אפשר לסנן לפי קבוצות מהקטלוג ולהפעיל התראות.':`לצפייה במקור: ${source}. איתור קישורים למשחקים בודדים. אם המקור חסום או אין תקציר, תוצג הודעת זמינות. התראות דורשות תאריך פרסום מאומת.`;
});
fetch('/.netlify/functions/public-config').then(r=>r.ok?r.json():Promise.reject()).then(({botUrl})=>{
 if(!botUrl || !/^https:\/\/t\.me\/[A-Za-z0-9_]+$/.test(botUrl))throw Error();
 document.querySelectorAll('.bot-link').forEach(a=>{a.href=botUrl;a.rel='noopener noreferrer';});
}).catch(()=>{document.querySelector('#bot-status').textContent='גרסת פיתוח: קישור ההצטרפות יופעל לפני ההשקה.';});
