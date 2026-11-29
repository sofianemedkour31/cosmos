const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.COSMOS_PLAYWRIGHT_PATH||'playwright');
const ROOT=path.resolve(__dirname,'..'),URL=process.env.COSMOS_TEST_URL||pathToFileURL(path.join(ROOT,'index.html')).href;
const fixture=process.env.COSMOS_LIVE_FIXTURE,accounts=fixture?JSON.parse(fs.readFileSync(fixture,'utf8')):[];
const errors=[];let browser;
const profile=name=>({id:name.toLowerCase(),name,look:{suit:'menthe',skin:0,bip:'classique'},aid:'colors',keys:'full',records:{},meta:{earned:0,spent:0,owned:['menthe','classique'],practice:{},prologue:true,tuto:'done',met:[]}});
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.COSMOS_CHROMIUM_PATH?{executablePath:process.env.COSMOS_CHROMIUM_PATH}:{})});});
after(async()=>{await browser?.close();assert.deepEqual(errors,[]);});
async function open(slots=[],options={}){
 const context=await browser.newContext({viewport:{width:1040,height:900},reducedMotion:'reduce',...options});
 await context.addInitScript(slots=>{if(!localStorage.getItem('cosmos-explorateurs-v2'))localStorage.setItem('cosmos-explorateurs-v2',JSON.stringify({version:2,current:null,slots,settings:{music:false,sfx:false,voice:false,motion:'reduced'}}));},slots);
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(URL);
 await page.getByRole('button',{name:'Appuie pour commencer'}).click();
 await page.locator('[data-screen="slots"]').waitFor({state:'visible'});return {page,context};
}
async function login(page,account){
 await page.getByRole('button',{name:'Connexion enseignant',exact:true}).click();
 await page.getByLabel('Adresse e-mail de l’enseignant').fill(account.email);
 await page.getByLabel('Mot de passe',{exact:true}).fill(account.password);
 await page.getByRole('button',{name:'Se connecter',exact:true}).click();
 try{await page.waitForFunction(id=>window.__cosmos.cloudStatus.owner===id&&window.__cosmos.cloudStatus.ready,account.id,{timeout:20000});}
 catch{throw new Error('Connexion refusée : '+await page.locator('#modal').innerText());}
 assert.equal(await page.locator('#modal').isVisible(),false);
}
async function synced(page,minRevision=1){
 await page.waitForFunction(n=>{const c=window.__cosmos.cloudStatus;return c.revision>=n&&!c.dirty&&!c.busy&&!c.conflict;},minRevision,{timeout:30000});
}
async function change(page,kind){
 await page.evaluate(kind=>{
  const c=window.__cosmos,s=c.SAVE.slots[0];
  if(kind==='star')s.records['1:1']={B:{},C:{},attempts:{},encoded:true,star:true};
  else s.meta.earned=55;
  c.persist();
 },kind);
}

test('la connexion reste facultative et le formulaire est accessible sur petit écran',async()=>{
 const {page,context}=await open([profile('Ada')],{offline:true,viewport:{width:320,height:740}});
 assert.equal(await page.getByRole('button',{name:/^Ada, niveau/}).count(),1);
 await page.getByRole('button',{name:'Connexion enseignant',exact:true}).click();
 assert.equal(await page.getByLabel('Adresse e-mail de l’enseignant').getAttribute('type'),'email');
 assert.equal(await page.getByLabel('Mot de passe',{exact:true}).getAttribute('type'),'password');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.getByRole('button',{name:'Fermer',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.__cosmos.SAVE.slots[0].name),'Ada');
 await context.close();
});

test('la création de compte demande confirmation et les erreurs de connexion sont expliquées',{timeout:30000},async()=>{
 const {page,context}=await open();
 const cors={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,x-client-info,content-type,x-supabase-api-version','access-control-allow-methods':'GET,POST,PUT,OPTIONS'};
 await page.route('**/auth/v1/signup*',route=>route.fulfill({status:route.request().method()==='OPTIONS'?204:200,headers:cors,contentType:'application/json',body:route.request().method()==='OPTIONS'?'':JSON.stringify({id:'d4c0ced8-e9df-43bb-a34a-c82ba146a711',aud:'authenticated',email:'test@example.invalid',identities:[],created_at:new Date().toISOString()})}));
 await page.route('**/auth/v1/token*',route=>route.fulfill({status:route.request().method()==='OPTIONS'?204:400,headers:cors,contentType:'application/json',body:route.request().method()==='OPTIONS'?'':JSON.stringify({code:'invalid_credentials',error_code:'invalid_credentials',msg:'Invalid login credentials'})}));
 await page.getByRole('button',{name:'Connexion enseignant',exact:true}).click();
 await page.getByLabel('Adresse e-mail de l’enseignant').fill('test@example.invalid');
 await page.getByLabel('Mot de passe',{exact:true}).fill('Court123');
 await page.getByRole('button',{name:'Créer un compte',exact:true}).click();
 assert.match(await page.locator('#modal').innerText(),/au moins 10 caractères/);
 await page.getByLabel('Mot de passe',{exact:true}).fill('Test-long-123!');
 await page.getByRole('button',{name:'Créer un compte',exact:true}).click();
 try{await page.getByText(/Consultez votre e-mail/).waitFor({timeout:8000});}catch{throw new Error(await page.locator('#modal').innerText());}
 assert.equal(await page.evaluate(()=>window.__cosmos.cloudStatus.owner),null);
 await page.getByLabel('Mot de passe',{exact:true}).fill('Test-long-123!');
 await page.getByRole('button',{name:'Se connecter',exact:true}).click();
 await page.getByText('Adresse ou mot de passe incorrect.',{exact:true}).waitFor();
 await context.close();
});

test('les liens de confirmation étrangers ne sont jamais envoyés à un autre serveur',async()=>{
 const {page,context}=await open();await page.getByRole('button',{name:'Connexion enseignant',exact:true}).click();
 await page.locator('#modal summary').click();
 await page.getByLabel('Confirmer avec le lien reçu',{exact:true}).fill('https://example.invalid/auth/v1/verify?token=abc&type=signup');
 await page.getByRole('button',{name:'Valider le lien',exact:true}).click();
 await page.getByText('Copiez le lien du bouton de confirmation dans l’e-mail Supabase.',{exact:true}).waitFor();
 await context.close();
});

test('un lien Supabase valide confirme le compte directement sur Cosmos',{skip:accounts.length<3,timeout:30000},async()=>{
 const account=accounts[2],{page,context}=await open();
 try{
  await page.getByRole('button',{name:'Connexion enseignant',exact:true}).click();
  await page.locator('#modal summary').click();
  await page.getByLabel('Confirmer avec le lien reçu',{exact:true}).fill(`https://kcodekktvgreyprpxjhj.supabase.co/auth/v1/verify?token=${account.confirmationToken}&type=signup`);
  await page.getByRole('button',{name:'Valider le lien',exact:true}).click();
  try{await page.waitForFunction(id=>window.__cosmos.cloudStatus.owner===id&&window.__cosmos.cloudStatus.ready,account.id,{timeout:12000});}
  catch{throw new Error('Confirmation : '+await page.locator('#modal').innerText());}
  assert.equal(await page.locator('#modal').isVisible(),false);
 }finally{await context.close();}
});

test('deux appareils synchronisent un compte, gèrent un conflit hors ligne et séparent deux enseignants',{skip:!fixture,timeout:180000},async()=>{
 const a=await open([profile('Ada')]),b=await open(),other=await open();
 try{
  await login(a.page,accounts[0]);
  assert.equal(await a.page.evaluate(()=>window.__cosmos.SAVE.slots.length),0,'Les profils locaux ne sont pas envoyés sans choix explicite.');
  await a.page.getByRole('button',{name:'Ajouter les profils de cet appareil (1)',exact:true}).click();await synced(a.page);
  await login(b.page,accounts[0]);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots[0].name),'Ada');
  const revision=await b.page.evaluate(()=>window.__cosmos.cloudStatus.revision);
  await a.context.setOffline(true);await change(a.page,'star');
  await a.page.waitForTimeout(1200);
  assert.equal(await a.page.evaluate(()=>window.__cosmos.cloudStatus.dirty),true);
  if(URL.startsWith('file:')){
    await a.page.reload();await a.page.getByRole('button',{name:'Appuie pour commencer'}).click();
    await a.page.waitForFunction(()=>window.__cosmos.cloudStatus.ready);
  }else assert.equal(await a.page.evaluate(id=>JSON.parse(localStorage.getItem('cosmos-explorateurs-v2:'+id)).slots[0].records['1:1'].star,accounts[0].id),true);
  assert.equal(await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0].records['1:1'].star),true);
  assert.equal(await a.page.getByRole('button',{name:'Ajouter les profils de cet appareil (1)',exact:true}).count(),0,'Une importation déjà faite ne doit pas être reproposée après rechargement.');
  await change(b.page,'xp');await synced(b.page,revision+1);
  await a.context.setOffline(false);await a.page.evaluate(async()=>{try{await window.__cosmos.cloudSync();}catch(e){throw new Error(JSON.stringify(e));}});
  await a.page.waitForFunction(()=>window.__cosmos.cloudStatus.conflict,null,{timeout:20000});
  assert.equal(await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0].records['1:1'].star),true);
  assert.ok(await a.page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('cosmos-cloud-copy-v1:'))));
  await a.page.getByRole('button',{name:'Utiliser la sauvegarde en ligne',exact:true}).click();
  assert.equal(await a.page.evaluate(()=>window.__cosmos.SAVE.slots[0].meta.earned),55);
  assert.equal(await a.page.evaluate(()=>Boolean(window.__cosmos.SAVE.slots[0].records['1:1']?.star)),false);
  await change(a.page,'star');await synced(a.page,revision+2);
  await b.page.getByRole('button',{name:'Synchroniser maintenant',exact:true}).click();
  await b.page.waitForFunction(()=>window.__cosmos.SAVE.slots[0].records['1:1']?.star);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots[0].meta.earned),55);
  await login(other.page,accounts[1]);
  assert.equal(await other.page.evaluate(()=>window.__cosmos.SAVE.slots.length),0,'Le deuxième enseignant ne voit pas Ada.');
  await other.page.evaluate(slot=>{window.__cosmos.SAVE.slots.push(slot);window.__cosmos.persist();},profile('Noé'));
  await synced(other.page);
  await b.page.getByRole('button',{name:'Se déconnecter',exact:true}).click();
  await b.page.waitForFunction(()=>window.__cosmos.cloudStatus.owner===null);
  assert.equal(await b.page.evaluate(()=>window.__cosmos.SAVE.slots.length),0);
  await login(b.page,accounts[1]);
  assert.deepEqual(await b.page.evaluate(()=>window.__cosmos.SAVE.slots.map(x=>x.name)),['Noé']);
  fs.mkdirSync(path.join(ROOT,'output/verification-jeu'),{recursive:true});
  await a.page.screenshot({path:path.join(ROOT,'output/verification-jeu/supabase-synchronise.png'),fullPage:true});
 }finally{await Promise.all([a.context.close(),b.context.close(),other.context.close()]);}
});
