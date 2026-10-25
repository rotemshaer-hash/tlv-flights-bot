import {validateTemplate,expandTemplate} from './template.js';
export const LIVE_LIMIT=12;
export function livePlan(input,today){
 if(!['exact','range'].includes(input?.mode))throw Error('חיפוש לשנה שלמה מתבצע במעקב אוטומטי. לחיפוש עכשיו בחר תאריכים מדויקים או טווח קצר.');
 if(input.mode==='exact'&&input.trip!=='oneway'&&!input.returnDate)throw Error('בחר תאריך חזרה.');
 const criteria=validateTemplate({...input,alertMode:'all',...(input.mode==='exact'?{weekdays:[0,1,2,3,4,5,6]}:{})},today);
 const tasks=expandTemplate(criteria);
 if(tasks.length>LIVE_LIMIT)throw Error(`הבחירה כוללת ${tasks.length} בדיקות. בחיפוש עכשיו אפשר עד ${LIVE_LIMIT} בדיקות יחד: צמצם תאריכים, יעדים או אורכי חופשה, או שמור מעקב אוטומטי.`);
 return {criteria,tasks};
}

export function sameItinerary(raw,q){
 const legs=raw?.slices;if(!Array.isArray(legs)||legs.length!==(q.returnDate?2:1))return false;
 const airport=v=>v?.iata_code??v;
 const cityAirports={ROM:['FCO','CIA'],MIL:['MXP','LIN','BGY'],PAR:['CDG','ORY','BVA'],LON:['LHR','LGW','LTN','STN','LCY','SEN'],NYC:['JFK','EWR','LGA'],STO:['ARN','BMA','NYO','VST']};
 const matches=(actual,expected)=>actual===expected||(cityAirports[expected]??[]).includes(actual);
 const match=(leg,origin,destination,date)=>matches(airport(leg.origin),origin)&&matches(airport(leg.destination),destination)&&String(leg.departure??leg.segments?.[0]?.departing_at??leg.segments?.[0]?.departure??'').slice(0,10)===date;
 return match(legs[0],'TLV',q.destination,q.date)&&(!q.returnDate||match(legs[1],q.destination,'TLV',q.returnDate));
}
