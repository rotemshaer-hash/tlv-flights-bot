import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveEnvironment} from '../lib/env.js';
test('runtime deploy context takes precedence over a build-time or missing CONTEXT',()=>{
 assert.equal(resolveEnvironment('CONTEXT',undefined,{deploy:{context:'production'}}),'production');
 assert.equal(resolveEnvironment('CONTEXT','production',{deploy:{context:'deploy-preview'}}),'deploy-preview');
});
test('site URL comes from runtime context when the built-in URL env is absent',()=>{
 assert.equal(resolveEnvironment('URL',undefined,{site:{url:'http://tlv-flights-bot.netlify.app'},deploy:{context:'production'}}),'https://tlv-flights-bot.netlify.app');
 assert.equal(resolveEnvironment('TELEGRAM_BOT_TOKEN','test-token',{}),'test-token');
});
