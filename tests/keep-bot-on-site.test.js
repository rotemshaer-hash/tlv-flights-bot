import test from 'node:test';
import assert from 'node:assert/strict';
import { keepBotOnSite } from '../lib/channel-run.js';

const SITE = 'https://rs-tkzirim.rotemshaer.workers.dev';
const fake = state => {
  const calls = [];
  const telegram = async (method, body) => {
    calls.push([method, body]);
    if (method === 'getWebhookInfo') return state.webhook;
    if (method === 'getChatMenuButton') return state.menu;
    return true;
  };
  return {calls, telegram};
};

test('the collector takes the webhook and the menu button back from Netlify', async () => {
  const {calls, telegram} = fake({
    webhook: {url: 'https://rs-tkzirim.netlify.app/.netlify/functions/telegram-webhook?bot=next', allowed_updates: ['message', 'inline_query']},
    menu: {type: 'web_app', text: 'Highlights', web_app: {url: 'https://rs-tkzirim.netlify.app/leagues/'}}
  });
  assert.deepEqual(await keepBotOnSite(telegram, '1:abc', SITE), {webhook: 'restored', menu: 'restored'});
  const hook = calls.find(c => c[0] === 'setWebhook')[1];
  assert.equal(hook.url, `${SITE}/.netlify/functions/telegram-webhook`);
  assert.ok(hook.secret_token);
  assert.deepEqual(hook.allowed_updates, ['message', 'inline_query']);
  assert.equal(calls.find(c => c[0] === 'setChatMenuButton')[1].menu_button.web_app.url, `${SITE}/leagues/`);
});

test('nothing is changed while Telegram already points at the Worker', async () => {
  const {calls, telegram} = fake({
    webhook: {url: `${SITE}/.netlify/functions/telegram-webhook`, allowed_updates: ['message', 'inline_query']},
    menu: {type: 'web_app', text: 'תקצירים', web_app: {url: `${SITE}/leagues/`}}
  });
  assert.equal(await keepBotOnSite(telegram, '1:abc', SITE), null);
  assert.deepEqual(calls.map(c => c[0]), ['getWebhookInfo', 'getChatMenuButton']);
});
