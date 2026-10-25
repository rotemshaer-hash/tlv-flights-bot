import { createHash } from 'node:crypto';
import { resolveDestination } from './destinations.js';
import { todayInIsrael } from './dateparse.js';
export const addDays = (date, n) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const validDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && !Number.isNaN(Date.parse(d)) && new Date(`${d}T12:00:00Z`).toISOString().slice(0,10) === d;
const int = (v,min,max,label) => { if (!Number.isInteger(Number(v)) || Number(v)<min || Number(v)>max) throw Error(`ערך לא תקין: ${label}`); return Number(v); };
export function validateTemplate(input, today = todayInIsrael()) {
 const names=String(input.destinations??'').split(/[,،\n]/).map(x=>x.trim()).filter(Boolean);
 if(!names.length || names.length>3)throw Error('יש לבחור 1–3 יעדים מופרדים בפסיק.');
 const destinations=names.map(resolveDestination);
 const unknown=names.filter((name,i)=>!destinations[i]);
 if(unknown.length)throw Error(`שם העיר לא זוהה: ${unknown.join(', ')}. בחר עיר מהרשימה או הזן קוד שדה תעופה בן 3 אותיות.`);
 if(destinations.some(d=>d.iata==='TLV'))throw Error('היעד חייב להיות שונה מתל אביב, נמל המוצא.');
 const mode=['exact','range','year'].includes(input.mode)?input.mode:'exact';
 const start=mode==='year'?addDays(today,1):input.start;
 const end=mode==='year'?addDays(today,365):mode==='exact'?start:input.end;
 if(!validDate(start)||!validDate(end)||start<today||end<start||end>addDays(today,365))throw Error('בחר טווח יציאה תקין מהיום ועד שנה קדימה.');
 const trip=input.trip==='oneway'?'oneway':'roundtrip';
 let exactNights = null;
 if(mode==='exact' && trip==='roundtrip' && input.returnDate){
  if(!validDate(input.returnDate)||input.returnDate<=start)throw Error('תאריך החזרה חייב להיות אחרי היציאה.');
  exactNights=Math.round((Date.parse(input.returnDate)-Date.parse(start))/86400000);
  if(exactNights>30)throw Error('בגרסה זו אפשר חופשה של עד 30 לילות.');
 }
 const nights=trip==='oneway'?[0]:exactNights!==null?[exactNights]:[...new Set(String(input.nights??'').split(',').map(n=>int(n.trim(),1,30,'מספר לילות')))];
 if(!nights.length||nights.length>3)throw Error('בחר עד שלושה אורכי חופשה, למשל 3,4,7.');
 const adults=int(input.adults??1,1,9,'מבוגרים');
 const children=String(input.childrenAges??'').trim()?String(input.childrenAges).split(',').map(n=>int(n.trim(),2,17,'גיל ילד')):[];
 const infants=int(input.infants??0,0,adults,'תינוקות');
 const passengers=adults+children.length+infants;
 if(passengers>9)throw Error('אפשר לחפש עד 9 נוסעים בסך הכל.');
 const weekdays=Array.isArray(input.weekdays)?[...new Set(input.weekdays.map(n=>int(n,0,6,'יום בשבוע')))]:[0,1,2,3,4,5,6];
 if(!weekdays.length)throw Error('בחר לפחות יום יציאה אחד.');
 const budget=int(input.budget??0,0,1000000,'תקציב כולל');
 const quietStart=int(input.quietStart??23,0,23,'תחילת שעות שקטות'),quietEnd=int(input.quietEnd??8,0,23,'סיום שעות שקטות');
 const criteria={version:3,mode,trip,start,end,nights,weekdays,
  destinations:[...new Map(destinations.map(d=>[d.iata,d])).values()],adults,childrenAges:children,infants,passengers,budget,
  directOnly:input.directOnly===true,needsBag:input.needsBag===true,needsCarryOn:input.needsCarryOn===true,
  maxStops:input.directOnly===true?0:int(input.maxStops??1,0,2,'מספר עצירות'),
  cabin:['economy','premium_economy','business','first'].includes(input.cabin)?input.cabin:'economy',
  departureAfter:clock(input.departureAfter),departureBefore:clock(input.departureBefore),
  alertMode:['budget','drop','rare','all'].includes(input.alertMode)?input.alertMode:'all',
  discount:int(input.discount??35,20,70,'אחוז הוזלה חריגה'),quietStart,quietEnd,
  dailyLimit:int(input.dailyLimit??3,1,10,'מספר התראות ביום'),
 };
 if(criteria.alertMode==='budget'&&!budget)throw Error('להתראת תקציב יש להגדיר תקציב גדול מאפס.');
 if(criteria.departureAfter && criteria.departureBefore && criteria.departureAfter>criteria.departureBefore)throw Error('בחר טווח שעות באותו יום; טווח החוצה חצות יש לפצל.');
 if(!expandTemplate(criteria).length)throw Error('אין תאריכים התואמים לימים ולאורכי החופשה שבחרת.');
 return criteria;
}
function clock(v){if(!v)return null;if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error('שעה לא תקינה.');return v;}
export function expandTemplate(c) {
 const tasks=[];
 for(let date=c.start;date<=c.end;date=addDays(date,1)) {
  if(!c.weekdays.includes(new Date(`${date}T12:00:00Z`).getUTCDay()))continue;
  for(const destination of c.destinations)for(const nights of c.nights){
   const query={destination:destination.iata,date,returnDate:nights?addDays(date,nights):null,
    passengers:c.passengers,passengersDetail:[...Array.from({length:c.adults},()=>({type:'adult'})),...c.childrenAges.map(age=>({type:'child',age})),...Array.from({length:c.infants},()=>({type:'infant_without_seat'}))],
    directOnly:c.directOnly,maxStops:c.maxStops,needsBag:c.needsBag,...(c.needsCarryOn?{needsCarryOn:true}:{}),cabin:c.cabin,departureAfter:c.departureAfter,departureBefore:c.departureBefore};
   tasks.push({id:createHash('sha256').update(JSON.stringify(query)).digest('hex').slice(0,32),query});
  }
 }
 // Interleave months before filling adjacent days; every eligible date remains in the queue.
 const months=new Map();
 for(const task of tasks){const key=task.query.date.slice(0,7);if(!months.has(key))months.set(key,[]);months.get(key).push(task);}
 const ordered=[];while([...months.values()].some(v=>v.length)){for(const list of months.values())if(list.length)ordered.push(list.shift());}
 return ordered;
}
export function criteriaLabel(c){return `${c.destinations.map(d=>d.google).join(', ')} · ${c.start}–${c.end} · ${c.passengers} נוסעים`;}
