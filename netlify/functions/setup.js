import { envValue } from '../../lib/env.js';
export default async (req) => {
  if (req.method === 'GET') return html(`<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><title>חיבור הבוט</title>
<h1>חיבור הבוט לטלגרם</h1><p>יש לבצע רק בכתובת האתר הקבועה, לאחר העלאת הגרסה. הזן את WEBHOOK_SECRET שכבר מוגדר ב־Netlify. אין צורך להזין את טוקן הבוט.</p>
<form id="setup"><input id="secret" type="password" autocomplete="off" required placeholder="WEBHOOK_SECRET"><button>חיבור</button></form><pre id="result"></pre>
<script>document.getElementById('setup').onsubmit=async(e)=>{e.preventDefault();const el=document.getElementById('result');el.textContent='מחבר…';try{const r=await fetch(location.pathname,{method:'POST',headers:{'x-setup-secret':document.getElementById('secret').value}});el.textContent=await r.text();}catch{el.textContent='החיבור נכשל';}document.getElementById('secret').value='';};</script></html>`);
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const token = envValue('TELEGRAM_BOT_TOKEN');
  const secret = envValue('WEBHOOK_SECRET');
  const siteUrl = envValue('URL');
  if (!token || !secret || !siteUrl) return new Response('Missing Netlify configuration', { status: 503 });
  if (envValue('CONTEXT') && envValue('CONTEXT') !== 'production') return new Response('Production setup only', { status: 403 });
  if (req.headers.get('x-setup-secret') !== secret) return new Response('Forbidden', { status: 403 });
  const webhookUrl = `${siteUrl.replace(/\/$/, '')}/.netlify/functions/telegram-webhook`;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: webhookUrl, secret_token: secret, max_connections: 1, allowed_updates: ['message', 'callback_query'] }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    let menuOk = false;
    if (res.ok && data.ok) {
      const menu = await fetch(`https://api.telegram.org/bot${token}/setChatMenuButton`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ menu_button: { type: 'web_app', text: 'חיפוש והתראות', web_app: { url: siteUrl } } }),
        signal: AbortSignal.timeout(10000),
      });
      menuOk = menu.ok && (await menu.json()).ok === true;
    }
    // Never return raw provider errors which might contain sensitive details.
    return Response.json({ ok: Boolean(res.ok && data.ok), menuOk, webhookUrl }, { status: res.ok && data.ok ? 200 : 502 });
  } catch { return Response.json({ ok: false }, { status: 502 }); }
};
function html(body) { return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }); }
