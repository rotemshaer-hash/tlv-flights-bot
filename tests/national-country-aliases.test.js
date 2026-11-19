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

test('discovery retains a recap beyond the old eight-article cutoff',async()=>{
  const {wallaCandidates}=await import('../lib/national-highlights.js');
  const items=Array.from({length:15},(_,i)=>`<item><title>${i===14?'לא שקט בנבחרת צרפת':'גרמניה הולנד 0:5'}</title><link>https://sports.walla.co.il/item/${9000000+i}</link></item>`).join('');
  assert.ok(wallaCandidates(`<rss><channel>${items}</channel></rss>`).includes('https://sports.walla.co.il/item/9000014'));
});

test('federation-language fixtures share keys and reject youth and women recaps',()=>{
  for(const [local,english] of [
    ['Deutschland - Niederlande','Germany - Netherlands'],
    ['Schweiz - Schottland','Switzerland - Scotland'],
    ['Hrvatska - Česko','Croatia - Czechia'],
    ['Latvija - Armēnija','Latvia - Armenia'],
    ['Беларусь - Албания','Belarus - Albania'],
    ['Severna Makedonija - Slovenija','North Macedonia - Slovenia'],
    ['Sverige - Bosna i Hercegovina','Sweden - Bosnia and Herzegovina'],
    ['Ireland - Austria','Republic of Ireland - Austria'],
  ])assert.equal(fixtureKey({title:local}),fixtureKey({title:english}),local);
  for(const title of ['Samenvatting Nederland - Duitsland','Sažetak Hrvatska - Česko','Højdepunkter Danmark - Norge'])assert.ok(isSeniorRecap(title));
  for(const title of ['Frauen Deutschland - Schweiz Highlights','Damer Sverige - Norge Highlights','U21 Samenvatting Nederland - Duitsland'])assert.equal(isSeniorRecap(title),false);
});

test('Swedish P18 and F19 age-group highlights never enter senior coverage',()=>{
  assert.equal(isSeniorRecap('Highlights P18/08 | Sverige-Portugal 1-0'),false);
  assert.equal(isSeniorRecap('Highlights F19 | Sverige-Portugal 1-0'),false);
  assert.equal(isSeniorRecap('Highlights | Sverige-Portugal 1-0'),true);
});

test('known October archive embedded in a November news article is not fresh coverage',()=>{
 const video={'@type':'VideoObject',name:'תקציר: איסלנד - בולגריה 0:3',uploadDate:'2026-11-17T07:57:00Z',contentUrl:'https://armageddon-media-proxy.walla.cloud/walla/destination/12345/hls/1280x720/index.m3u8'};
 assert.deepEqual(parseWallaRecaps('<script type="application/ld+json">'+JSON.stringify({video})+'</script>','https://sports.walla.co.il/item/3876587',Date.parse('2026-11-17T21:00:00Z')),[]);
});

test('additional federation recaps recognize Greek and Baltic fixtures',()=>{
 for(const [local,english] of [['Ελλάδα - Σερβία','Greece - Serbia'],['Ísland - Lúxemborg','Iceland - Luxembourg'],['Lietuva - Lichtenšteinas','Lithuania - Liechtenstein'],['Eesti - Bulgaaria','Estonia - Bulgaria']])assert.equal(fixtureKey({title:local}),fixtureKey({title:english}),local);
 for(const title of ['SKRÓT: POLSKA - SZWECJA','Lietuva Lichtenšteinas santrauka','Eesti Bulgaaria tipphetked','Ελλάδα Σερβία Στιγμιότυπα'])assert.ok(isSeniorRecap(title));
 assert.equal(isSeniorRecap('SKRÓT KONFERENCJI Polska Szwecja'),false);
});
