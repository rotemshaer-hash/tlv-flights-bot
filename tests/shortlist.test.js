import {test} from 'node:test';import assert from 'node:assert/strict';import {shortlistRows} from '../lib/comparison.js';
const ref={date:'2027-01-15',returnDate:'2027-01-18'};
const row=(total,hour,extra={})=>({verified:true,total,group:'exact',airline:'Example',flightNumbers:[],legs:[{origin:'TLV',destination:'MUC',departure:ref.date+'T'+hour,arrival:ref.date+'T14:00'}],query:{...ref},...extra});
test('shortlist separates requested dates from cheaper alternatives and removes duplicate sellers',()=>{
 const rows=[row(200,'10:00'),row(90,'10:00',{query:{date:'2027-01-14',returnDate:ref.returnDate},group:'earlier'}),row(150,'01:00'),row(170,'07:00'),row(160,'01:00',{source:'Other'}),row(180,'09:00'),row(1,'05:00',{verified:false})];
 const picks=shortlistRows(rows,ref);assert.deepEqual(picks.requested.map(r=>r.total),[150,170,180]);assert.deepEqual(picks.alternatives.map(r=>r.total),[90]);assert.equal(picks.all.length,5);assert.equal(shortlistRows(rows,null).alternatives.length,0);
});
test('return-time differences remain distinct and missing offers never create placeholder flights',()=>{
 const first=row(150,'01:00'),second={...first,total:160,legs:[...first.legs,{departure:'2027-01-18T15:00'}]};assert.equal(shortlistRows([first,second],ref).requested.length,2);assert.deepEqual(shortlistRows([],ref).requested,[]);
});
