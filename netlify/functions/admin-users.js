import { getPool } from '../../lib/database.js';
import { sameSecret,json,limitedJson } from '../../lib/security.js';
import { manageUser } from '../../lib/admin.js';
export default async req=>{
 if(!['GET','POST'].includes(req.method))return json({error:'method_not_allowed'},405);
 if(!sameSecret(req.headers.get('x-admin-key'),process.env.ADMIN_API_KEY))return json({error:'forbidden'},403);
 try {
  const pool=await getPool();
  if(req.method==='POST') {
   let body;try {body=await limitedJson(req,1024);}catch{return json({error:'invalid_body'},400);}
   if(!Number.isSafeInteger(body?.chatId)||body.chatId<=0||!['suspend','resume'].includes(body?.action))return json({error:'invalid_action'},400);
   const found=await manageUser(pool,body);return json({ok:found},found?200:404);
  }
  const cursor=new URL(req.url).searchParams.get('cursor')||'0';
  if(!/^\d{1,15}$/.test(cursor))return json({error:'invalid_cursor'},400);
  const {rows:users}=await pool.query('SELECT count(*)::int total,count(*) FILTER (WHERE alerts AND NOT blocked AND NOT suspended)::int subscribed,count(*) FILTER (WHERE blocked)::int blocked,count(*) FILTER (WHERE suspended)::int suspended FROM football_users');
  const {rows:deliveries}=await pool.query('SELECT status,count(*)::int total FROM football_outbox GROUP BY status');
  const {rows:members}=await pool.query('SELECT chat_id,leagues,teams,alerts,blocked,suspended,created_at FROM football_users WHERE chat_id>$1 ORDER BY chat_id LIMIT 50',[cursor]);
  return json({users:users[0],deliveries,members,nextCursor:members.length===50?String(members.at(-1).chat_id):null});
 }catch{return json({error:'temporarily_unavailable'},503);}
};
