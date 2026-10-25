async function call(token, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(`Telegram ${method} failed: ${res.status}`);
  return data;
}
export function splitMessage(text, limit = 3500) {
  const chunks = [];
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + limit, text.length);
    const code = text.charCodeAt(end - 1);
    if (end < text.length && code >= 0xD800 && code <= 0xDBFF) end--;
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks.length ? chunks : [' '];
}
export async function sendMessage(token, chatId, text, extra = {}) {
  const chunks = splitMessage(text);
  let result;
  for (let i = 0; i < chunks.length; i++) {
    result = await call(token, 'sendMessage', {
      chat_id: chatId, text: chunks[i], disable_web_page_preview: true,
      ...(i === chunks.length - 1 ? extra : {}),
    });
  }
  return result;
}
export const answerCallback = (token, id) => call(token, 'answerCallbackQuery', { callback_query_id: id });
