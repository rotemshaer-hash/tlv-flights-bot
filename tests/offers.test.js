import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractOffers, normalizeOffer, selectOffers, formatOffers } from '../lib/offers.js';
const offer = (extra = {}) => ({ total_amount: '100', total_currency: 'USD', passengers: [{id:'1'}, {id:'2'}], slices: [{segments:[{}]}, {segments:[{}]}], ...extra });
const data = { passengers: 2, budget: 0, directOnly: false };
test('MCP JSON text and structured envelopes are parsed, prose is never a fare', () => {
 assert.equal(extractOffers({ content: [{type:'text',text:JSON.stringify({data:{offers:[offer()]}})}] }).length, 1);
 assert.deepEqual(extractOffers({content:[{type:'text',text:'A flight costs $100'}]}), []);
 assert.equal(extractOffers({structuredContent:{offers:[offer()]}}).length, 1);
 assert.deepEqual(extractOffers({isError:true,structuredContent:{offers:[offer()]}}), []);
});
test('group price requires confirmed passenger count; unknown basis stays unknown', () => {
 assert.equal(normalizeOffer(offer(),2).totalUsd,100);
 assert.equal(normalizeOffer(offer(),4).totalUsd,null);
 assert.equal(normalizeOffer({price:100,currency:'USD'},2).totalUsd,null);
 assert.equal(normalizeOffer({price:100,currency:'USD',price_basis:'per_person'},2).totalUsd,200);
});
test('missing currencies, EUR, zero and invalid amounts cannot masquerade as USD', () => {
 for(const extra of [{total_currency:'EUR'},{total_currency:''},{total_amount:'bad'},{total_amount:-1},{total_amount:0}]) assert.equal(normalizeOffer(offer(extra),2).amount,null);
});
test('direct filter checks return leg too and rejects unknown stops', () => {
 const r={offers:[offer(),offer({slices:[{segments:[{}]},{segments:[{},{}]}]}),offer({slices:[]})]};
 assert.equal(selectOffers(r,{...data,directOnly:true},3.5).length,1);
});
test('budget uses whole group; cannot pass a fare with unknown basis or FX', () => {
 const r={offers:[offer(),offer({total_amount:200}),{price:20,currency:'USD'}]};
 assert.equal(selectOffers(r,{...data,budget:400},3.5).length,1);
 assert.equal(selectOffers(r,{...data,budget:400},null).length,0);
});
test('expired offers are excluded; valid cheapest totals rank first', () => {
 const r={offers:[offer({total_amount:200}),offer({expires_at:'2020-01-01'}),offer({total_amount:50})]};
 assert.deepEqual(selectOffers(r,data,3.5).map(o=>o.totalUsd),[50,200]);
});
test('FX failure still displays USD and never adds a 3% fee', () => {
 const out=formatOffers({offers:[offer()]},data,null);
 assert.match(out,/\$100\.00/); assert.match(out,/המרה לשקל לא זמינה/); assert.doesNotMatch(out,/3%/);
});

test('adapter request count can classify provider total; contradictory returned count cannot', () => {
 const r={searchRequest:{passengers:2},offers:[offer({passengers:undefined})]};
 assert.equal(selectOffers(r,{...data,budget:400},3.5).length,1);
 assert.equal(normalizeOffer(offer({passenger_count:1,passengers:undefined}),2,2).totalUsd,null);
});
test('test-mode and unbookable fares are not presented as live offers', () => {
 assert.equal(extractOffers({structuredContent:{mode:'test',offers:[offer()]}}).length,0);
 assert.equal(selectOffers({offers:[offer({bookable:false})]},data,3.5).length,0);
});
