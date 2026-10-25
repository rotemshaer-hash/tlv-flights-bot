import { getContext } from '@netlify/functions';

export function resolveEnvironment(key, value, context) {
  if (key === 'CONTEXT') return context?.deploy?.context ?? value;
  if (key === 'URL') {
    const url = value ?? context?.site?.url;
    // Netlify may report the site's primary URL with http; cookies and setup use HTTPS.
    if (typeof url === 'string' && url.startsWith('http://') && context?.deploy?.context !== 'dev') {
      return 'https://' + url.slice(7);
    }
    return url;
  }
  return value;
}
export function envValue(key) {
  const value = globalThis.Netlify?.env?.get(key) ?? process.env[key];
  let context;
  try { context = getContext(); } catch { /* Unit tests and CLI build have no request context. */ }
  return resolveEnvironment(key, value, context);
}
