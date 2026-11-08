// One-time setup: open this URL once in a browser (phone is fine) after
// the site is deployed and TELEGRAM_BOT_TOKEN + WEBHOOK_SECRET are set in
// Netlify's environment variables. It registers the webhook with Telegram -
// no terminal needed.
export default async (req) => {
  // Setup changes Telegram routing. Never allow anonymous browser GET requests.
  if (req.method !== "POST") return html("Method not allowed", 405);
  const adminKey = process.env.SETUP_ADMIN_KEY;
  if (!adminKey || req.headers.get("x-setup-admin-key") !== adminKey) {
    return html("Forbidden", 403);
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.WEBHOOK_SECRET;
  const siteUrl = process.env.URL || new URL(req.url).origin;

  if (!token) {
    return html("חסר TELEGRAM_BOT_TOKEN במשתני הסביבה של Netlify.", 400);
  }
  if (!secret) {
    return html("חסר WEBHOOK_SECRET במשתני הסביבה של Netlify.", 400);
  }

  const webhookUrl = `${siteUrl}/.netlify/functions/telegram-webhook`;

  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: webhookUrl, secret_token: secret }),
  });
  const data = await res.json();

  return html(
    `<pre>${escapeHtml(JSON.stringify({ webhookUrl, result: data }, null, 2))}</pre>`,
    res.ok && data.ok ? 200 : 500
  );
};

function html(body, status) {
  return new Response(`<!doctype html><meta charset="utf-8">${body}`, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function escapeHtml(s) {
  return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}
