// Baseline = historical daily cheapest observed quote for the EXACT same query.
// It is not a whole-market price or a promise about future fares.
export function historicalBaseline(history,now=new Date()) {
 const days=new Map();
 for(const h of history){const t=new Date(h.observed_at),usd=Number(h.usd);
  if(!Number.isFinite(usd)||usd<=0||t>=now||now-t>30*86400000)continue;
  const day=t.toISOString().slice(0,10);days.set(day,Math.min(days.get(day)??Infinity,usd));
 }
 const dates=[...days.keys()].sort();
 if(dates.length<7||Date.parse(dates.at(-1))-Date.parse(dates[0])<6*86400000)return null;
 const sorted=[...days.values()].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
 return {median:sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2,days:dates.length};
}
export function alertDecision({criteria,offer,history,last,rate,now=new Date(),onceOnly=false}) {
 if(!offer||offer.totalUsd===null)return null;
 if(criteria.budget && (!rate||offer.totalUsd*rate>criteria.budget))return null;
 const previous=last?Number(last.usd):null;
 // Same itinerary must improve at least 10%, and not be repeated within 24h.
 if(last && (offer.totalUsd>previous*0.9 || now-new Date(last.created_at)<86400000))return null;
 const baseline=historicalBaseline(history,now);
 const rare=baseline && offer.totalUsd<=baseline.median*(1-criteria.discount/100) && baseline.median-offer.totalUsd>=50;
 const mode=onceOnly?'all':criteria.alertMode;
 if((mode==='rare'||mode==='all')&&rare)return {kind:'rare',baseline,discount:Math.round((1-offer.totalUsd/baseline.median)*100)};
 if((mode==='budget'||mode==='all')&&criteria.budget)return {kind:'budget'};
 if((mode==='drop'||mode==='all')&&previous!==null&&offer.totalUsd<=previous*0.9)return {kind:'drop'};
 if(mode==='all'&&!last)return {kind:'match'};
 // drop mode needs a recorded historical quote, rather than a prior notification.
 const old=history.length?Number(history.at(-1).usd):null;
 if(mode==='drop'&&old&&offer.totalUsd<=old*0.9)return {kind:'drop'};
 return null;
}
export function inQuietHours(criteria,now=new Date()){
 const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',hour:'2-digit',hourCycle:'h23'}).format(now));
 const {quietStart:s,quietEnd:e}=criteria;
 return s===e?false:s<e?hour>=s&&hour<e:hour>=s||hour<e;
}
export function israelDayStart(now=new Date()) {
 // Count by Israeli calendar day; derive UTC midnight using the actual DST offset.
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const midnight=Date.parse(`${parts}T00:00:00Z`);
 const offsetAt=(date)=>{
  const offset=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jerusalem',timeZoneName:'shortOffset'}).formatToParts(date).find(p=>p.type==='timeZoneName').value;
  const match=offset.match(/GMT([+-])(\d+)(?::(\d+))?/);
  return match?(match[1]==='-'?-1:1)*(Number(match[2])*60+Number(match[3]??0)):0;
 };
 let candidate=new Date(midnight);
 for(let i=0;i<3;i++)candidate=new Date(midnight-offsetAt(candidate)*60000);
 return candidate;
}
