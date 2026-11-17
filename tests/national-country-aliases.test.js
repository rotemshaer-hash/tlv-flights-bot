import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixtureKey,parseWallaRecaps,isSeniorRecap} from '../lib/national-highlights.js';

test('Hebrew November fixtures match their English names without confusing Ireland',()=>{
  for(const [local,english] of [
    ['נורבגיה - וויילס','Norway - Wales'],
    ['גאורגיה - הונגריה','Georgia - Hungary'],
    ['פורטוגל - דנמרק','Portugal - Denmark'],
    ['צפון אירלנד - אוקראינה','Northern Ireland - Ukraine'],
    ['אוסטריה - אירלנד','Austria - Republic of Ireland'],
    ['שבדיה - בוסניה והרצגובינה','Sweden - Bosnia and Herzegovina'],
    ['רומניה - פולין','Romania - Poland'],
    ['Slovenija - Švica','Slovenia - Switzerland'],
    ['Slovensko - Faerské ostrovy','Slovakia - Faroe Islands'],
  ]) assert.equal(fixtureKey({title:local}),fixtureKey({title:english}),local);
  assert.notEqual(fixtureKey({title:'צפון אירלנד - אוקראינה'}),fixtureKey({title:'אירלנד - אוקראינה'}));
});

test('Walla accepts real Hebrew recaps for previously unrecognized national teams',()=>{
  const video={'@type':'VideoObject',name:'תקציר: נורבגיה - וויילס 1:2',uploadDate:'2026-11-14T20:00:00Z',contentUrl:'https://armageddon-media-proxy.walla.cloud/walla/destination/12345/hls/1280x720/index.m3u8'};
  const page='<script type="application/ld+json">'+JSON.stringify({video})+'</script>';
  const results=parseWallaRecaps(page,'https://sports.walla.co.il/item/9991111',Date.parse('2026-11-14T21:00:00Z'));
  assert.equal(results[0].title,'Norway 2-1 Wales | Highlights');
  assert.ok(isSeniorRecap('Povzetek tekme: Slovenija - Švica'));
  assert.ok(isSeniorRecap('Zostrih Slovensko - Faerské ostrovy'));
  assert.equal(isSeniorRecap('U19 Povzetek tekme: Slovenija - Švica'),false);
});
