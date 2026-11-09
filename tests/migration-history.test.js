import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
const directory=new URL('../netlify/database/migrations/',import.meta.url);
// Immutable files restored from archive/private-dashboard-2026-10-26 at c3d271d.
const historical=[
  [
    "20261024223000_flight_monitor.sql",
    "ad6c13bd0182959c74504d0cef4a869669d6d5b9"
  ],
  [
    "20261025001000_private_owner.sql",
    "29193238835bc51e5e9282715ee9e1a41bd4fe83"
  ],
  [
    "20261025013000_free_sources.sql",
    "4f4437db6f044476f58261f02f35865964c75311"
  ],
  [
    "20261025100000_search_history.sql",
    "054c22e06075bc8fc029ffc4929f7bf284c54d90"
  ],
  [
    "20261025150000_google_flights.sql",
    "ea6547609133187d5e257930b69144f55c900e6f"
  ]
];
test('applied historical migrations remain byte-identical to their archived Git blobs',async()=>{
 for(const [name,sha] of historical){
  const bytes=await readFile(new URL(name,directory));
  const hash=createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
  assert.equal(hash,sha,name+' must not be removed or edited after application');
 }
});
test('football schema upgrades the legacy database without changing existing flight data',async()=>{
 const db=new PGlite();
 try{
  const names=(await readdir(directory)).filter(n=>n.endsWith('.sql')).sort();
  for(const [name] of historical)await db.exec(await readFile(new URL(name,directory),'utf8'));
  await db.query("INSERT INTO flight_watches(id,chat_id,criteria,expires_at) VALUES('preserved',42,'{}',now()+interval '1 day')");
  const before=(await db.query('SELECT * FROM flight_watches')).rows;
  const applied=new Set(historical.map(([name])=>name));
  for(const name of names.filter(n=>!applied.has(n)))await db.exec(await readFile(new URL(name,directory),'utf8'));
  assert.deepEqual((await db.query('SELECT * FROM flight_watches')).rows,before);
  await db.query('INSERT INTO football_users(chat_id) VALUES(42)');
  assert.equal((await db.query('SELECT chat_id FROM football_users')).rows.length,1);
  assert.equal((await db.query('SELECT id FROM flight_scan_gate')).rows.length,1);
 }finally{await db.close();}
});
