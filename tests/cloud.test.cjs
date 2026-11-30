const {test,before,after}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.COSMOS_PLAYWRIGHT_PATH||'playwright');
const ROOT=path.resolve(__dirname,'..'),URL=process.env.COSMOS_TEST_URL||pathToFileURL(path.join(ROOT,'index.html')).href;
const live=process.env.COSMOS_LIVE_STUDENTS==='1';
const privateFile=process.env.COSMOS_ADMIN_CODE_FILE||path.join(ROOT,'acces-enseignant-local.txt');
const adminCode=live?fs.readFileSync(privateFile,'utf8').split(/\r?\n/).find(s=>/^[A-Za-z0-9_-]{32}$/.test(s)):null;
const testKeys=[crypto.randomBytes(32).toString('hex'),crypto.randomBytes(32).toString('hex')];
let browser;const errors=[];
before(async()=>{
 browser=await chromium.launch({headless:true,...(process.env.COSMOS_CHROMIUM_PATH?{executablePath:process.env.COSMOS_CHROMIUM_PATH}:{})});
 if(live){const p=path.join(ROOT,'tmp/vercel/student-test-hashes.json');const old=fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):[];fs.writeFileSync(p,JSON.stringify([...new Set([...old,...testKeys.map(k=>crypto.createHash('sha256').update(k).digest('hex'))])]));}
});
after(async()=>{await browser?.close();assert.deepEqual(errors,[]);});
async function open(key=testKeys[0],options={}){
 const context=await browser.newContext({viewport:{width:1040,height:900},reducedMotion:'reduce',...options});
 await context.addInitScript(key=>{
  localStorage.setItem('cosmos-device-key-v1',JSON.stringify(key));
  if(!localStorage.getItem('cosmos-explorateurs-v2'))localStorage.setItem('cosmos-explorateurs-v2',JSON.stringify({version:2,current:null,slots:[],settings:{music:false,sfx:false,voice:false,motion:'reduced'}}));
 },key);
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>{if(live)console.error('Réseau :',r.failure()?.errorText);});page.on('response',async r=>{if(live&&r.url().endsWith('/cosmos-student-sync')&&r.status()>=500)console.error('API :',r.status(),await r.text());});await page.goto(URL);
 await page.getByRole('button',{name:'Appuie pour commencer'}).click();
 await page.locator('[data-screen="slots"]').waitFor({state:'visible'});return {page,context};
}
async function create(page,name,pin='0042'){
 await page.getByRole('button',{name:'Nouvel explorateur'}).click();await page.keyboard.type(name);
 await page.getByLabel('3 · Ton code à 4 chiffres',{exact:true}).fill(pin);
 await page.getByRole('button',{name:'Partir en mission'}).click();
 await page.getByRole('button',{name:'Passer',exact:true}).click();
 await page.locator('[data-screen="map"]').waitFor({state:'visible'});
 await page.getByRole('button',{name:'Passer le tutoriel'}).click();
}
async function synced(page,revision=1){try{await page.waitForFunction(n=>{const c=window.__cosmos.cloudStatus;return c.revision>=n&&!c.dirty&&!c.busy;},revision,{timeout:30000});}catch(e){console.error(await page.evaluate(()=>window.__cosmos.cloudStatus));throw e;}}
async function teacher(page){
 await page.getByRole('button',{name:/Réglages/}).click();
 await page.getByRole('button',{name:'Espace enseignant (maintenir 2 s)'}).press('Enter',{delay:2150});
 await page.locator('[data-screen="teacher"]').waitFor({state:'visible'});
}
test('l’élève crée uniquement son profil, sans e-mail ni mot de passe',{timeout:30000},async()=>{
 const {page,context}=await open(testKeys[0],{offline:true,viewport:{width:320,height:740}});
 assert.equal(await page.locator('input[type="email"]').count(),0);
 assert.equal(await page.getByRole('button',{name:/Se connecter|Créer un compte|Connexion enseignant/}).count(),0);
 await create(page,'TestAda');
 assert.equal(await page.evaluate(()=>window.__cosmos.SAVE.slots[0].name),'Testada');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await teacher(page);
 await page.getByRole('button',{name:'Voir tous les élèves',exact:true}).click();
 assert.equal(await page.getByLabel('Code enseignant',{exact:true}).getAttribute('type'),'password');
 assert.equal(await page.locator('input[type="email"]').count(),0);
 await context.close();
});

test('la création exige quatre chiffres et garde le code choisi hors ligne',{timeout:30000},async()=>{
 const {page,context}=await open(crypto.randomBytes(32).toString('hex'),{offline:true,viewport:{width:320,height:740}});
 try{
  await page.getByRole('button',{name:'Nouvel explorateur'}).click();await page.keyboard.type('TestZero');
  const field=page.getByLabel('3 · Ton code à 4 chiffres',{exact:true});await field.fill('012');
  await page.getByRole('button',{name:'Partir en mission'}).click();await page.getByText('Choisis un code de 4 chiffres.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__cosmos.SAVE.slots.length),0);
  await field.fill('0123');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  fs.mkdirSync(path.join(ROOT,'output/verification-jeu'),{recursive:true});
  await page.screenshot({path:path.join(ROOT,'output/verification-jeu/creation-code-quatre-chiffres.png'),fullPage:true});
  await page.getByRole('button',{name:'Partir en mission'}).click();await page.getByRole('button',{name:'Passer',exact:true}).click();
  await page.locator('[data-screen="map"]').waitFor({state:'visible'});await page.getByRole('button',{name:'Passer le tutoriel'}).click();
  await page.getByRole('button',{name:/Réglages/}).click();await page.getByRole('button',{name:'Mon code élève',exact:true}).click();
  await page.getByText('0123',{exact:true}).waitFor();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('cosmos-device-sync-v1')).pins[window.__cosmos.SAVE.slots[0].id]);
  assert.equal(saved,'0123');
 }finally{await context.close();}
});
test('les élèves remontent dans le dashboard privé et les actions enseignant reviennent sur l’appareil',{skip:!live,timeout:150000},async()=>{
 const nonce=[...crypto.randomBytes(5)].map(x=>String.fromCharCode(97+x%26)).join('');
 const nameA='Essai'+nonce+'a',nameB='Essai'+nonce+'b';
 const a=await open(testKeys[0]),b=await open(testKeys[1]),t=await open(crypto.randomBytes(32).toString('hex'));
 try{
  await create(a.page,nameA);await synced(a.page);
  await create(b.page,nameB);await synced(b.page);
  await b.page.evaluate(()=>window.__cosmos.cloudSync());
  assert.deepEqual(await b.page.evaluate(()=>window.__cosmos.SAVE.slots.map(s=>s.name)),[nameB]);
  await a.page.evaluate(()=>{const c=window.__cosmos,s=c.SAVE.slots[0];s.records['1:1']={B:{},C:{},encoded:true,attempts:{Bsyllables:c.today()},star:false};c.persist();});
  await synced(a.page,2);
  const denied=await b.page.evaluate(async({key})=>{
   const r=await fetch('https://kcodekktvgreyprpxjhj.supabase.co/functions/v1/cosmos-student-sync',{method:'POST',headers:{apikey:'sb_publishable_mJPfvRhvt1Ka8sE-b6fMqA_rVO7F5nT',Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({action:'dashboard_list'})});return r.status;
  },{key:testKeys[1]});assert.equal(denied,401);
  await t.page.getByRole('button',{name:/Réglages/}).click();
  await t.page.getByRole('button',{name:'Espace enseignant (maintenir 2 s)'}).press('Enter',{delay:2150});
  await t.page.locator('[data-screen="teacher"]').waitFor({state:'visible'});
  await t.page.getByRole('button',{name:'Voir tous les élèves',exact:true}).click();
  await t.page.getByLabel('Code enseignant',{exact:true}).fill('mauvais-code-enseignant-12345678901');
  await t.page.getByRole('button',{name:'Ouvrir le dashboard',exact:true}).click();
  await t.page.getByText('Code enseignant incorrect.',{exact:true}).waitFor();
  await t.page.getByLabel('Code enseignant',{exact:true}).fill(adminCode);
  await t.page.getByRole('button',{name:'Ouvrir le dashboard',exact:true}).click();
  await t.page.getByRole('row').filter({hasText:nameA}).waitFor();
  await t.page.getByRole('row').filter({hasText:nameB}).waitFor();
  assert.equal(await t.page.locator('#modal').isVisible(),false);
  await t.page.getByRole('row').filter({hasText:nameA}).getByRole('button',{name:'Lever les verrous du jour'}).click();
  await t.page.getByText('Verrous du jour levés.',{exact:true}).waitFor();
  await a.page.evaluate(()=>window.__cosmos.cloudSync());
  assert.deepEqual(await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0].records['1:1'].attempts),{});
  await t.page.getByRole('row').filter({hasText:nameA}).getByRole('button',{name:'Rejouer le tutoriel'}).click();
  await t.page.getByText('Le tutoriel sera rejoué.',{exact:true}).waitFor();
  await a.page.evaluate(()=>window.__cosmos.cloudSync());
  assert.equal(await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0].meta.tuto),'map');
  fs.mkdirSync(path.join(ROOT,'output/verification-jeu'),{recursive:true});
  await t.page.screenshot({path:path.join(ROOT,'output/verification-jeu/dashboard-eleves.png'),fullPage:true});
  await a.context.setOffline(true);
  await a.page.evaluate(()=>{window.__cosmos.SAVE.slots[0].meta.earned+=25;window.__cosmos.persist();});
  await t.page.getByRole('button',{name:'Actualiser les élèves',exact:true}).click();
  await t.page.getByRole('row').filter({hasText:nameA}).getByRole('button',{name:'Supprimer'}).click();
  await t.page.getByRole('row').filter({hasText:nameA}).getByRole('button',{name:'Confirmer ?',exact:true}).click();
  await t.page.getByText('Profil retiré.',{exact:true}).waitFor();
  await a.context.setOffline(false);await a.page.evaluate(()=>window.__cosmos.cloudSync().catch(()=>{}));
  await a.page.waitForFunction(()=>window.__cosmos.SAVE.slots.length===0,null,{timeout:20000});
  await t.page.getByRole('button',{name:'Verrouiller le dashboard',exact:true}).click();
  assert.equal(await t.page.getByRole('row').filter({hasText:nameB}).count(),0);
 }finally{await Promise.all([a.context.close(),b.context.close(),t.context.close()]);}
});

test('un code personnel retrouve un seul élève sur une autre tablette et fusionne les progrès hors ligne',{skip:!live,timeout:180000},async()=>{
 const keys=[crypto.randomBytes(32).toString('hex'),crypto.randomBytes(32).toString('hex')];
 const p=path.join(ROOT,'tmp/vercel/student-test-hashes.json');
 fs.writeFileSync(p,JSON.stringify([...new Set([...JSON.parse(fs.readFileSync(p,'utf8')),...keys.map(k=>crypto.createHash('sha256').update(k).digest('hex'))])]));
 const nonce=[...crypto.randomBytes(5)].map(x=>String.fromCharCode(97+x%26)).join('');
 const name='Code'+nonce,peer='Autre'+nonce;
 const a=await open(keys[0]),b=await open(keys[1],{viewport:{width:320,height:740}}),t=await open(crypto.randomBytes(32).toString('hex'));
 const clean=async page=>page.waitForFunction(()=>!window.__cosmos.cloudStatus.dirty&&!window.__cosmos.cloudStatus.busy,null,{timeout:35000});
 const sync=async page=>{await clean(page);await page.evaluate(()=>window.__cosmos.cloudSync());await clean(page);};
 try{
  await create(a.page,name);await synced(a.page);
  await a.page.evaluate(peer=>{const c=window.__cosmos,s=c.SAVE.slots[0];s.records['1:1']={star:true};s.meta.earned=25;c.SAVE.slots.push({...JSON.parse(JSON.stringify(s)),id:'peer',name:peer,_student:undefined});c.persist();},peer);
  await synced(a.page,2);
  const code=await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0]._student.code);
  assert.match(code,/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/);
  await a.page.getByRole('button',{name:/Réglages/}).click();
  await a.page.getByRole('button',{name:'Mon code élève',exact:true}).click();
  await a.page.getByText('0042',{exact:true}).waitFor();
  await a.page.getByRole('button',{name:'Fermer',exact:true}).click();
  await b.page.getByRole('button',{name:'J’ai déjà un code élève',exact:true}).click();
  assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await b.page.getByLabel('Nom de mon explorateur',{exact:true}).fill(name.toLowerCase());
  await b.page.getByLabel('Code élève à 4 chiffres',{exact:true}).fill('0043');
  await b.page.getByRole('button',{name:'Retrouver mon explorateur',exact:true}).click();
  await b.page.getByText('Nom ou code incorrect. Vérifie le nom et les 4 chiffres.',{exact:true}).waitFor();
  await b.page.getByLabel('Code élève à 4 chiffres',{exact:true}).fill('0042');
  await b.page.getByRole('button',{name:'Retrouver mon explorateur',exact:true}).click();
  await b.page.waitForFunction(name=>window.__cosmos.SAVE.slots.some(s=>s.name===name),name);
  await clean(b.page);
  assert.deepEqual(await b.page.evaluate(()=>window.__cosmos.SAVE.slots.map(s=>s.name)),[name]);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots[0].records['1:1'].star),true);
  assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const payload=await b.page.evaluate(async({code,key})=>{const r=await fetch('https://kcodekktvgreyprpxjhj.supabase.co/functions/v1/cosmos-student-sync',{method:'POST',headers:{apikey:'sb_publishable_mJPfvRhvt1Ka8sE-b6fMqA_rVO7F5nT',Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({action:'student_read',personalCode:code})});return r.json();},{code,key:keys[1]});
  assert.deepEqual(Object.keys(payload),['student']);assert.equal(JSON.stringify(payload).includes(peer),false);assert.equal(JSON.stringify(payload).includes('key_hash'),false);
  await b.page.evaluate(()=>{const c=window.__cosmos,s=c.SAVE.slots[0];s.records['1:2']={star:true};s.meta.earned=50;c.persist();});
  await clean(b.page);await sync(a.page);
  assert.equal(await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0].records['1:2'].star),true);
  await b.page.reload();await b.page.getByRole('button',{name:'Appuie pour commencer'}).click();
  await b.page.getByRole('button',{name:new RegExp('^'+name+', niveau')}).click();await sync(b.page);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots.length),1);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots[0]._student.code),code);
  await b.page.getByRole('button',{name:/Réglages/}).click();await b.page.getByRole('button',{name:'Mon code élève',exact:true}).click();
  await b.page.getByText('0042',{exact:true}).waitFor();
  assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await b.page.screenshot({path:path.join(ROOT,'output/verification-jeu/code-eleve-mobile.png'),fullPage:true});
  await b.page.getByRole('button',{name:'Fermer',exact:true}).click();
  await Promise.all([a.context.setOffline(true),b.context.setOffline(true)]);
  await a.page.evaluate(()=>{window.__cosmos.SAVE.slots[0].meta.earned+=5;window.__cosmos.persist();});
  await b.page.evaluate(()=>{window.__cosmos.SAVE.slots[0].meta.earned+=7;window.__cosmos.persist();});
  await a.context.setOffline(false);await sync(a.page);
  await b.context.setOffline(false);await sync(b.page);await sync(a.page);
  assert.equal(await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0].meta.earned),62);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots[0].meta.earned),62);
  await teacher(t.page);await t.page.getByRole('button',{name:'Voir tous les élèves',exact:true}).click();
  await t.page.getByLabel('Code enseignant',{exact:true}).fill(adminCode);await t.page.getByRole('button',{name:'Ouvrir le dashboard',exact:true}).click();
  const row=t.page.getByRole('row').filter({hasText:name});await row.waitFor();assert.equal(await row.count(),1);
  await row.getByText('Code élève : 0042',{exact:true}).waitFor();
  await t.page.getByRole('row').filter({hasText:peer}).waitFor();
  await row.getByRole('button',{name:'Rejouer le tutoriel'}).click();await t.page.getByText('Le tutoriel sera rejoué.',{exact:true}).waitFor();
  await sync(b.page);assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots[0].meta.tuto),'map');
  await b.context.setOffline(true);await b.page.evaluate(()=>{window.__cosmos.SAVE.slots[0].meta.earned+=3;window.__cosmos.persist();});
  await row.getByRole('button',{name:'Supprimer'}).click();await row.getByRole('button',{name:'Confirmer ?',exact:true}).click();
  await t.page.getByText('Profil retiré.',{exact:true}).waitFor();
  await b.context.setOffline(false);await sync(b.page);await sync(a.page);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots.length),0);
  assert.deepEqual(await a.page.evaluate(()=>window.__cosmos.SAVE.slots.map(s=>s.name)),[peer]);
 }finally{await Promise.all([a.context.close(),b.context.close(),t.context.close()]);}
});

test('un code déjà pris se corrige sans doublon et un ancien profil choisit ses quatre chiffres',{skip:!live,timeout:120000},async()=>{
 const keys=Array.from({length:3},()=>crypto.randomBytes(32).toString('hex'));
 const p=path.join(ROOT,'tmp/vercel/student-test-hashes.json');fs.writeFileSync(p,JSON.stringify([...new Set([...JSON.parse(fs.readFileSync(p,'utf8')),...keys.map(k=>crypto.createHash('sha256').update(k).digest('hex'))])]));
 const name='Choix'+[...crypto.randomBytes(5)].map(x=>String.fromCharCode(97+x%26)).join('');
 const a=await open(keys[0]),b=await open(keys[1]),old=await open(keys[2]);
 try{
  await create(a.page,name,'0042');await synced(a.page);
  await b.page.getByRole('button',{name:'Nouvel explorateur'}).click();await b.page.keyboard.type(name);
  await b.page.getByLabel('3 · Ton code à 4 chiffres',{exact:true}).fill('0042');await b.page.getByRole('button',{name:'Partir en mission'}).click();
  await b.page.getByText('Ce nom et ce code sont déjà utilisés. Choisis quatre autres chiffres.',{exact:true}).waitFor();
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots.length),1);
  await b.page.getByLabel('3 · Ton code à 4 chiffres',{exact:true}).fill('0043');await b.page.getByRole('button',{name:'Partir en mission'}).click();
  await b.page.getByRole('button',{name:'Passer',exact:true}).click();await b.page.locator('[data-screen="map"]').waitFor({state:'visible'});
  await b.page.getByRole('button',{name:'Passer le tutoriel'}).click();await synced(b.page);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots.length),1);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots[0]._student.pin),'0043');
  const first=await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0]._student.id),second=await b.page.evaluate(()=>window.__cosmos.SAVE.slots[0]._student.id);assert.notEqual(first,second);
  await old.page.evaluate(name=>{const c=window.__cosmos;c.SAVE.slots.push({id:'ancien',name,look:{suit:'menthe',skin:0,bip:'classique'},aid:'colors',keys:'full',records:{'1:1':{star:true}},meta:{earned:25,spent:0,practice:{},prologue:true,tuto:'done',owned:['menthe','classique']}});c.persist();},'Ancien'+name.slice(5));
  await synced(old.page);await old.page.reload();await old.page.getByRole('button',{name:'Appuie pour commencer'}).click();
  await old.page.getByRole('button',{name:/^Ancien.+, niveau/}).click();
  await old.page.getByRole('dialog',{name:'Choisir mon code élève',exact:true}).waitFor();
  await old.page.getByLabel('Mon code à 4 chiffres',{exact:true}).fill('0070');await old.page.getByRole('button',{name:'Enregistrer mon code',exact:true}).click();
  await old.page.locator('[data-screen="map"]').waitFor({state:'visible'});await synced(old.page);
  assert.equal(await old.page.evaluate(()=>window.__cosmos.SAVE.slots[0]._student.pin),'0070');
  assert.equal(await old.page.evaluate(()=>window.__cosmos.SAVE.slots[0].records['1:1'].star),true);
 }finally{await Promise.all([a.context.close(),b.context.close(),old.context.close()]);}
});
