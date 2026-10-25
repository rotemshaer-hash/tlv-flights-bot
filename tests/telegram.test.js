import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitMessage} from '../lib/telegram.js';
test('long results fit Telegram messages without splitting emoji',()=>{
 const text='✈️מחיר😀'.repeat(1000);const chunks=splitMessage(text);
 assert.equal(chunks.join(''),text);assert.ok(chunks.every(c=>c.length<4096));
});
