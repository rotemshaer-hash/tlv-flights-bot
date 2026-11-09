// Owner-configured offers only. No fabricated affiliates, prices or earnings.
export function getOffers(env) {
 if (env.OFFERS_ENABLED !== 'true') return [];
 let offers; try { offers = JSON.parse(env.AFFILIATE_OFFERS_JSON || '[]'); } catch { return []; }
 if (!Array.isArray(offers)) return [];
 return offers.filter(o=>{
  if (!o || !/^[a-z0-9-]{1,40}$/.test(o.id) || typeof o.title !== 'string' || !o.title.trim() || o.title.length > 100) return false;
  try { const u = new URL(o.url); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
 }).slice(0,5).map(({id,title,url})=>({id,title,url}));
}
export function offerText(env) {
 const offers = getOffers(env);
 return offers.length ? 'קישורי שותפים • ייתכן שנקבל עמלה על רכישה דרך הקישור. ההצעות חיצוניות והשימוש בהן לבחירתך.\n\n'+offers.map(o=>`${o.title}\n${o.url}`).join('\n\n') : 'אין כרגע הצעות מסחריות פעילות. התקצירים ובחירת ההעדפות זמינים ללא תשלום.';
}
