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
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(URL);
 await page.getByRole('button',{name:'Appuie pour commencer'}).click();
 await page.locator('[data-screen="slots"]').waitFor({state:'visible'});return {page,context};
}
async function create(page,name){
 await page.getByRole('button',{name:'Nouvel explorateur'}).click();await page.keyboard.type(name);
 await page.getByRole('button',{name:'Partir en mission'}).click();
 await page.getByRole('button',{name:'Passer',exact:true}).click();
 await page.locator('[data-screen="map"]').waitFor({state:'visible'});
 await page.getByRole('button',{name:'Passer le tutoriel'}).click();
}
async function synced(page,revision=1){await page.waitForFunction(n=>{const c=window.__cosmos.cloudStatus;return c.revision>=n&&!c.dirty&&!c.busy;},revision,{timeout:30000});}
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
