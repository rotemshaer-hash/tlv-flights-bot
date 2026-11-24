import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixtureKey,isSeniorRecap,channelCandidates,NATIONAL_CHANNELS} from '../lib/national-highlights.js';

test('Hungarian opponents resolve to the same fixtures, including Northern Ireland',()=>{
 for(const [title,key] of [
 ['Magyarország - Észak-Írország','Hungary|Northern Ireland'],
 ['Magyarország - Írország','Hungary|Republic of Ireland'],
 ['România - Austria','Austria|Romania'],
 ['Magyarország - Bosznia-Hercegovina','Bosnia and Herzegovina|Hungary'],
 ['Magyarország - Törökország','Hungary|Türkiye'],
 ]) assert.equal(fixtureKey({title}),key);
});
test('local recaps are discovered while youth, women and club fixtures stay excluded',()=>{
 for(const title of ['Magyarország - Észak-Írország | összefoglaló','România - Austria | Rezumat','Österreich - Deutschland | Zusammenfassung'])assert.ok(isSeniorRecap(title));
 for(const title of ['Női Magyarország - Románia összefoglaló','U21 Magyarország - Románia összefoglaló','Juniori România - Austria Rezumat','Junioare România - Austria Rezumat'])assert.equal(isSeniorRecap(title),false);
 const page='var ytInitialData = '+JSON.stringify({items:[
 {videoRenderer:{videoId:'match000001',title:{runs:[{text:'Magyarország - Észak-Írország | összefoglaló'}]},publishedTimeText:{simpleText:'1 day ago'}}},
 {videoRenderer:{videoId:'clubs000001',title:{runs:[{text:'Honvéd - Paks | összefoglaló'}]},publishedTimeText:{simpleText:'1 day ago'}}}
 ]});
 assert.deepEqual(channelCandidates(page,true).map(v=>v.videoId),['match000001']);
 assert.equal(new Set(NATIONAL_CHANNELS.map(c=>c.id)).size,NATIONAL_CHANNELS.length);
});
