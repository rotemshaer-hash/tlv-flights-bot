import {validateTemplate,expandTemplate,addDays} from './template.js';
export const LIVE_LIMIT=12;
export function livePlan(input,today){
 if(!['exact','range'].includes(input?.mode))throw Error('חיפוש לשנה שלמה מתבצע במעקב אוטומטי. לחיפוש עכשיו בחר תאריכים מדויקים או טווח קצר.');
 if(input.mode==='exact'&&input.trip!=='oneway'&&!input.returnDate)throw Error('בחר תאריך חזרה.');
 const criteria=validateTemplate({...input,alertMode:'all',...(input.mode==='exact'?{weekdays:[0,1,2,3,4,5,6]}:{})},today);
 const flexDays=input.mode==='exact'?Number(input.flexDays??0):0;
 if(![0,1,3].includes(flexDays))throw Error('בחר גמישות של 0, יום אחד או 3 ימים.');
 const flexMode=input.flexMode??'shift';
 if(!['shift','independent'].includes(flexMode)||flexMode==='independent'&&flexDays>1)throw Error('אפשר להזיז כל כיוון בנפרד עד יום אחד.');
 const reference={flexMode,destinationCodes:criteria.destinations.map(d=>d.iata),date:criteria.start,returnDate:input.trip==='oneway'?null:input.returnDate,flexDays};
 let tasks=expandTemplate(criteria);
 if(flexDays&&flexMode==='independent'){
  tasks=[];
  for(const out of [0,-1,1])for(const back of (input.trip==='oneway'?[0]:[0,-1,1])){
   const date=addDays(criteria.start,out),ret=input.trip==='oneway'?null:addDays(input.returnDate,back);
   if(date<today||date>addDays(today,365)||ret&&ret<=date)continue;
   const nights=ret?Math.round((Date.parse(ret)-Date.parse(date))/86400000):0;if(nights>30)continue;
   tasks.push(...expandTemplate({...criteria,start:date,end:date,nights:[nights]}));
  }
 }else if(flexDays){
  tasks=[];
  // Include the requested dates first, then alternate earlier/later days. Every permitted shift is explicit.
  for(const shift of [0,...Array.from({length:flexDays},(_,i)=>[-i-1,i+1]).flat()]){
   const date=addDays(criteria.start,shift);if(date<today||date>addDays(today,365))continue;
   const c={...criteria,start:date,end:date};tasks.push(...expandTemplate(c));
  }
 }

 if(tasks.length>LIVE_LIMIT)throw Error(`הבחירה כוללת ${tasks.length} בדיקות. בחיפוש עכשיו אפשר עד ${LIVE_LIMIT} בדיקות יחד: צמצם תאריכים, יעדים או אורכי חופשה, או שמור מעקב אוטומטי.`);
 return {criteria,tasks,reference};
}

export function sameItinerary(raw,q){
 const legs=raw?.slices;if(!Array.isArray(legs)||legs.length!==(q.returnDate?2:1))return false;
 const airport=v=>v?.iata_code??v;
 const cityAirports={ROM:['FCO','CIA'],MIL:['MXP','LIN','BGY'],PAR:['CDG','ORY','BVA'],LON:['LHR','LGW','LTN','STN','LCY','SEN'],NYC:['JFK','EWR','LGA'],STO:['ARN','BMA','NYO','VST']};
 const matches=(actual,expected)=>actual===expected||(cityAirports[expected]??[]).includes(actual);
 const match=(leg,origin,destination,date)=>matches(airport(leg.origin),origin)&&matches(airport(leg.destination),destination)&&String(leg.departure??leg.segments?.[0]?.departing_at??leg.segments?.[0]?.departure??'').slice(0,10)===date;
 return match(legs[0],'TLV',q.destination,q.date)&&(!q.returnDate||match(legs[1],q.destination,'TLV',q.returnDate));
}
