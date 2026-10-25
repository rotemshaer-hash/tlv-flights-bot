// Shared by server-side tests and the private page. Keep this function self-contained.
export function comparisonRows(events, now=Date.now()) {
 const rows=[];
 const airlineNames={LY:'אל על',LH:'לופטהנזה',OS:'אוסטריאן',IZ:'ארקיע','6H':'ישראייר',LO:'LOT',W6:'Wizz Air',W4:'Wizz Air Malta',PR:'Philippine Airlines'};
 const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
 for(const event of events){
  if(event.status!=='ok')continue;
  const q=event.query,group=JSON.stringify([q.destination,q.date,q.returnDate??null,q.passengers,q.passengersDetail??[],q.cabin,q.maxStops,q.needsBag,q.needsCarryOn??false,q.departureAfter,q.departureBefore]);
  for(const [index,o]of (event.offers??[]).entries()){
   const total=['Soar','Kiwi','Skiplagged','Google Flights'].includes(event.source)?number(o.totalUsd):null;
   const amount=total??number(o.amount??o.price),checked=Date.parse(event.source==='Google Flights'?(o.observedAt??event.checkedAt):event.checkedAt);
   const expires=Date.parse(o.expiresAt??event.expiresAt);
   const fresh=Number.isFinite(checked)&&now<Math.min(checked+15*60000,Number.isFinite(expires)?expires:Infinity);
   let bookingUrl=null;try{const u=new URL(o.checkoutUrl??o.bookingUrl);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&((event.source==='Kiwi'&&['kiwi.com','www.kiwi.com'].includes(u.hostname)&&/^\/u\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname))||(event.source==='Skiplagged'&&['skiplagged.com','www.skiplagged.com'].includes(u.hostname)&&u.pathname==='/flights/TLV/'+q.destination+'/'+q.date+(q.returnDate?'/'+q.returnDate:'')&&Number(u.searchParams.get('adults')??1)===q.passengers&&/^#trip=[a-zA-Z0-9,._-]+$/.test(u.hash))||(event.source==='OctoTrip'&&u.hostname==='mcp.octotrip.app'&&u.pathname.startsWith('/flights/r/'))))bookingUrl=u.href;}catch{}
   if(event.source==='Google Flights'&&/^\/\.netlify\/functions\/google-booking\?id=[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(o.checkoutUrl??''))bookingUrl=o.checkoutUrl;
   if(!fresh)bookingUrl=null;
   const verified=total!==null&&fresh&&bookingUrl!==null;
   const refundable=typeof o.refundable==='boolean'?o.refundable:null,changeable=typeof o.changeable==='boolean'?o.changeable:null;
   const bags=['Soar','Google Flights'].includes(event.source)?
    {carry:o.carryOnBags??null,checked:o.checkedBags??null,text:o.baggage??null}:
    {carry:null,checked:null,text:o.baggage||'לא נמסר'};
   const cautions=[];
   if(event.source==='Soar')cautions.push('קישור ההזמנה של Rift הושהה בעקבות דיווח על אזהרת אבטחה; אפשר לבדוק בקישורי ההשוואה');
   if(!bookingUrl)cautions.push('אין קישור זמין להצעה; המחיר אינו משתתף בדירוג');
   if(['Kiwi','Google Flights'].includes(event.source)&&q.passengersDetail?.some(p=>p.type==='child'))cautions.push('המקור מקבל קבוצות גיל; יש לוודא גילי ילדים אצל המוכר');
   if(total===null)cautions.push('לא ברור אם המחיר לאדם או לכל ההרכב');
   if(!fresh)cautions.push('יש לרענן את המחיר');
   if(bags.carry===0)cautions.push('טרולי אינו כלול לפי הספק');
   else if(bags.carry===null)cautions.push('הכללת טרולי דורשת בדיקה');
   if(bags.checked===0)cautions.push('מזוודה רשומה אינה כלולה לפי הספק');
   if(refundable===null||changeable===null)cautions.push('חלק מתנאי הביטול והשינוי לא נמסרו');
   const legs=o.legs??[];
   const flightNumbers=(o.flightNumbers??[]).map(n=>String(n).trim()).filter(Boolean);
   rows.push({id:group+'|'+event.source+'|'+index,group,query:q,source:event.source,airline:airlineNames[o.airline]?airlineNames[o.airline]+' ('+o.airline+')':o.airline||'לא נמסר',seller:o.seller||'לא נמסר',directSeller:o.directSeller===true,amount,total,verified,fresh,rate:number(event.rate),legs,
    outboundTime:o.outboundTime??null,outboundArrival:o.outboundArrival??null,returnTime:o.returnTime??null,returnArrival:o.returnArrival??null,
    stops:o.stops??null,returnStops:o.returnStops??o.stops??null,bags,refundable,changeable,fareBrand:o.fareBrand||null,flightNumbers,cautions,
    checkedAt:Number.isFinite(checked)?new Date(checked).toISOString():event.checkedAt,expiresAt:Number.isFinite(expires)?new Date(expires).toISOString():null,bookingUrl,baggageTotals:o.baggageTotals??null,
    links:event.links??[]});
  }
 }
 const groups=new Map();for(const row of rows)if(row.verified){if(!groups.has(row.group))groups.set(row.group,[]);groups.get(row.group).push(row);}
 const overall=rows.filter(r=>r.verified).map(r=>r.total),globalMin=overall.length?Math.min(...overall):null;
 for(const row of rows){const peers=groups.get(row.group)??[],min=peers.length?Math.min(...peers.map(r=>r.total)):null;row.comparableCount=peers.length;
  row.cheapest=row.verified&&row.total===min;row.globalCheapest=row.verified&&row.total===globalMin;
  row.difference=row.verified&&peers.length>1?Math.round((row.total-min)*100)/100:null;
  row.differencePercent=row.difference!==null?Math.round(row.difference/min*1000)/10:null;
  const higher=peers.filter(p=>p.total>row.total).map(p=>p.total);row.savingToNext=row.cheapest&&higher.length?Math.round((Math.min(...higher)-row.total)*100)/100:null;
 }
 // A lowest badge applies only to fresh, confirmed whole-party totals.
 return rows.sort((a,b)=>Number(b.verified)-Number(a.verified)||(a.verified&&b.verified?a.total-b.total:0)||a.group.localeCompare(b.group)||a.airline.localeCompare(b.airline));
}

// Pick distinct flight pairs, retaining the cheapest seller for each pair.
export function shortlistRows(rows,reference,limit=3){
 const unique=new Map();
 for(const r of rows.filter(r=>r.verified).sort((a,b)=>a.total-b.total)){
  const key=flightPairKey(r);
  if(!unique.has(key))unique.set(key,r);
 }
 const all=[...unique.values()],exact=r=>!reference||r.query.date===reference.date&&(r.query.returnDate??null)===(reference.returnDate??null);
 return {requested:all.filter(exact).slice(0,limit),alternatives:all.filter(r=>!exact(r)).slice(0,limit),all};
}

export function flightPairKey(r){
 const times=r.legs?.length?r.legs.map(l=>[l.origin,l.destination,String(l.departure??'').slice(0,16),String(l.arrival??'').slice(0,16)]):[r.outboundTime,r.outboundArrival,r.returnTime,r.returnArrival];
 const numbers=(r.flightNumbers??[]).map(n=>n.replace(/[^a-z0-9]/gi,'').toUpperCase());
 return JSON.stringify([r.group,numbers.length?numbers:r.airline,times]);
}
