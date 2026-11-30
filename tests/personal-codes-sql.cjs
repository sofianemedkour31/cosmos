// PostgreSQL isolé : aucune connexion à la production. PGlite peut être installé dans tmp.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require(process.env.COSMOS_PGLITE_PATH||'../tmp/personal-code-sql/node_modules/@electric-sql/pglite');
const {pgcrypto}=require((process.env.COSMOS_PGLITE_PATH||'../tmp/personal-code-sql/node_modules/@electric-sql/pglite')+'/dist/contrib/pgcrypto.cjs');
(async()=>{
 const db=new PGlite({extensions:{pgcrypto}});
 try{
  await db.exec('create schema extensions;create extension pgcrypto with schema extensions;create schema cosmos;create role anon;create role authenticated;create role service_role bypassrls;');
  await db.exec(fs.readFileSync('supabase/migrations/20261129222733_cosmos_student_profiles.sql','utf8'));
  const slot={id:'existing',name:'Avant',records:{'1:1':{star:true}},meta:{earned:25}};
  const snapshot={version:2,current:'existing',slots:[slot],settings:{}};
  await db.query('select * from public.cosmos_device_write($1,$2,0)',['a'.repeat(64),snapshot]);
  await db.exec(fs.readFileSync('supabase/migrations/20261130184056_cosmos_personal_codes.sql','utf8'));
  let row=(await db.query('select * from public.cosmos_device_read($1)',['a'.repeat(64)])).rows[0];
  const enriched=row.snapshot.slots[0],code=enriched._student.code;
  delete enriched._student;assert.deepEqual(enriched,slot,'la migration préserve les résultats existants');
  assert.match(code,/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/);
  const other={version:2,current:null,slots:[{...slot,id:'new-one'},{...slot,id:'new-two'}],settings:{}};
  await db.query('select * from public.cosmos_device_write($1,$2,0)',['b'.repeat(64),other]);
  row=(await db.query('select * from public.cosmos_device_read($1)',['b'.repeat(64)])).rows[0];
  assert.equal(row.snapshot.slots.length,2,'un nouvel appareil conserve tous ses profils');
  assert.equal(new Set(row.snapshot.slots.map(s=>s._student.code)).size,2);
  let pupil=(await db.query("select * from public.cosmos_student_read(encode(extensions.digest($1,'sha256'),'hex'))",[code])).rows[0];
  assert.equal(pupil.profile.id,'existing');
  pupil.profile.meta.earned=50;
  await db.query("select * from public.cosmos_student_write(encode(extensions.digest($1,'sha256'),'hex'),$2,$3)",[code,pupil.profile,pupil.revision]);
  await assert.rejects(db.query("select * from public.cosmos_student_write(encode(extensions.digest($1,'sha256'),'hex'),$2,1)",[code,{...pupil.profile,meta:{earned:99}}]),e=>e.code==='PT409');
  row=(await db.query('select * from public.cosmos_device_read($1)',['a'.repeat(64)])).rows[0];
  assert.equal(row.snapshot.slots[0].meta.earned,50);assert.equal(row.snapshot.slots[0]._student.code,code);
  const stale=row.snapshot;
  await db.query('select * from public.cosmos_device_write($1,$2,$3)',['a'.repeat(64),{...stale,slots:[]},row.revision]);
  row=(await db.query('select * from public.cosmos_device_read($1)',['a'.repeat(64)])).rows[0];
  await db.query('select * from public.cosmos_device_write($1,$2,$3)',['a'.repeat(64),stale,row.revision]);
  assert.equal((await db.query('select * from public.cosmos_device_read($1)',['a'.repeat(64)])).rows[0].snapshot.slots.length,0,'un profil supprimé ne réapparaît pas');
  assert.equal((await db.query("select * from public.cosmos_student_read(encode(extensions.digest($1,'sha256'),'hex'))",[code])).rows.length,0);
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from cosmos.student_access'),e=>e.code==='42501');
  await assert.rejects(db.query('select * from public.cosmos_student_read($1)',['0'.repeat(64)]),e=>e.code==='42501');
  console.log('OK : migration sans perte, nouveau multi-profil, code stable, CAS, suppression définitive, accès privé.');
 }finally{await db.close();}
})().catch(e=>{console.error(e.message,e.code);process.exitCode=1;});
