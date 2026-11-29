/* Synchronisation facultative des espaces enseignants. La clé intégrée est publique ;
   l'identité et les autorisations sont contrôlées par Supabase Auth et la RLS. */
const CLOUD_CONFIG = {{CLOUD_CONFIG}};
const CLOUD_AUTH_KEY = 'cosmos-supabase-auth-v1';
const CLOUD = {client:null, user:null, ready:!CLOUD_OWNER, meta:{revision:0,dirty:false},
  busy:false, timer:null, generation:0, counter:0, conflict:null, message:'', importable:null};
const cloudClone = value => JSON.parse(JSON.stringify(value));
function cloudFingerprint(value) {
  if(Array.isArray(value))return '['+value.map(cloudFingerprint).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+cloudFingerprint(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
const cloudMetaKey = owner => `cosmos-cloud-meta-v1:${owner}`;
function cloudRead(key,fallback=null) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function cloudStore(key,value) { localStorage.setItem(key,JSON.stringify(value)); }
function cloudSaveKey() { return CLOUD_OWNER ? `${STORE}:${CLOUD_OWNER}` : STORE; }
function cloudValidSave(s) {
  return s && s.version===2 && Array.isArray(s.slots) && s.slots.length<=200 && s.settings && typeof s.settings==='object'
    && s.slots.every(x=>x && typeof x.id==='string' && typeof x.name==='string' && x.records && typeof x.records==='object' && x.meta && typeof x.meta==='object');
}
function cloudSnapshot() { return cloudClone({version:2,current:SAVE.current,slots:SAVE.slots,settings:SAVE.settings}); }
function cloudSetOwner(owner) {
  CLOUD_OWNER=owner;
  if(owner)localStorage.setItem('cosmos-cloud-owner-v1',owner);else localStorage.removeItem('cosmos-cloud-owner-v1');
  CLOUD.meta=owner ? cloudRead(cloudMetaKey(owner),{revision:0,dirty:false}) : {revision:0,dirty:false};
}
function cloudApply(snapshot,preserveCurrent=false) {
  if(!cloudValidSave(snapshot))throw new Error('COSMOS_INVALID_SAVE');
  cloudStore(cloudSaveKey(),snapshot);
  const normalized=loadSave();
  if(preserveCurrent&&normalized.slots.some(s=>s.id===SAVE.current))normalized.current=SAVE.current;
  Object.assign(SAVE,{version:2,current:normalized.current,slots:normalized.slots,settings:normalized.settings});
  SLOT=SAVE.slots.find(x=>x.id===SAVE.current)||null;
  applyPrefs();
}
function cloudClient() {
  if(CLOUD.client)return CLOUD.client;
  CLOUD.client=window.CosmosSupabase.createClient(CLOUD_CONFIG.url,CLOUD_CONFIG.publishableKey,{
    auth:{storageKey:CLOUD_AUTH_KEY,persistSession:true,autoRefreshToken:true,detectSessionInUrl:location.protocol!=='file:'},
    global:{fetch:(url,options={})=>fetch(url,{...options,signal:options.signal||AbortSignal.timeout(12000)})}
  });
  CLOUD.client.auth.onAuthStateChange((event,session)=>{
    // Les appels asynchrones sortent du verrou interne du client Auth.
    if(event==='TOKEN_REFRESHED'){
      if(session?.user.id===CLOUD_OWNER)CLOUD.user=session.user;
      else if(session&&CLOUD_OWNER)setTimeout(()=>cloudAttach(session).catch(cloudFailure),0);
    }
    if(event==='PASSWORD_RECOVERY')setTimeout(()=>cloudPasswordForm(),0);
    if(event==='SIGNED_OUT'&&CLOUD_OWNER&&!CLOUD.signingOut)setTimeout(()=>cloudDetach(),0);
    if(event==='SIGNED_IN'&&CLOUD.ready&&CLOUD_OWNER&&session?.user.id!==CLOUD_OWNER&&!CLOUD.signingIn)
      setTimeout(()=>cloudAttach(session).catch(cloudFailure),0);
  });
  return CLOUD.client;
}
function cloudError(error) {
  const code=error?.code||'', text=error?.message||'';
  if(code==='invalid_credentials'||/invalid login credentials/i.test(text))return 'Adresse ou mot de passe incorrect.';
  if(code==='email_not_confirmed')return 'Confirmez votre adresse e-mail avant de vous connecter.';
  if(/rate_limit/.test(code)||/rate limit/i.test(text))return 'Trop de demandes. Patientez quelques minutes avant de réessayer.';
  if(code==='email_address_not_authorized'||/email address.*not authorized/i.test(text))return 'L’envoi des e-mails doit être configuré pour cette adresse dans Supabase. Les comptes déjà confirmés peuvent se connecter.';
  if(/signup_disabled/.test(code))return 'La création de comptes est désactivée sur ce backend.';
  if(/weak_password/.test(code))return 'Choisissez un mot de passe plus long, avec lettres, chiffres et caractères spéciaux.';
  if(/otp_expired/.test(code))return 'Ce lien a expiré ou a déjà été utilisé. Connectez-vous ou demandez un nouveau lien.';
  if(text==='COSMOS_INVALID_SAVE'||code==='23514')return 'Cette sauvegarde n’a pas le format attendu ou dépasse la limite de 200 profils et 2 Mo.';
  return 'Connexion indisponible. La progression reste enregistrée sur cet appareil ; réessayez lorsque le réseau est disponible.';
}
function cloudFailure(error) {
  CLOUD.message=cloudError(error);cloudUpdatePanels();
  if(CLOUD_OWNER&&CLOUD.meta.dirty&&!CLOUD.conflict&&navigator.onLine&&!error?.code&&(CLOUD.retries||0)<4){
    clearTimeout(CLOUD.timer);CLOUD.retries=(CLOUD.retries||0)+1;
    CLOUD.timer=setTimeout(()=>cloudFlush().catch(cloudFailure),Math.min(15000,2000*2**(CLOUD.retries-1)));
  }
}
function cloudUpdatePanels() {
  $$('[data-cloud-panel]').forEach(el=>{const next=cloudPanel();el.replaceChildren(...next.childNodes);});
}
function cloudStatus() {
  if(!CLOUD_OWNER)return 'Les progressions sont enregistrées sur cet appareil.';
  if(!CLOUD.ready)return 'Ouverture de votre espace enseignant…';
  if(CLOUD.conflict)return 'Deux appareils ont modifié la sauvegarde. Choisissez la version à conserver.';
  if(CLOUD.busy)return 'Synchronisation en cours…';
  if(CLOUD.meta.dirty)return 'Modifications conservées sur cet appareil, en attente d’envoi.';
  return CLOUD.meta.lastSync ? `À jour · dernière synchronisation : ${new Date(CLOUD.meta.lastSync).toLocaleString('fr-FR')}` : 'Votre espace enseignant est prêt.';
}
function cloudPanel() {
  const box=h('section',{class:'win cloud-panel','data-cloud-panel':true,'aria-label':'Sauvegarde en ligne'},
    h('h2',{style:'font-size:20px'},'☁ Sauvegarde en ligne'),
    h('p',{class:'cloud-status',role:'status'},cloudStatus()),
    CLOUD.user ? h('p',{class:'muted'},`Compte enseignant : ${CLOUD.user.email||'connecté'}`) : null,
    CLOUD.message ? h('p',{class:'cloud-message',role:'status'},CLOUD.message) : null);
  const actions=h('div',{class:'row-actions',style:'justify-content:flex-start'});
  if(!CLOUD_OWNER)actions.append(h('button',{class:'btn blue',type:'button',onclick:()=>cloudAuthForm()},'Connexion enseignant'));
  else {
    if(CLOUD.conflict){
      const local=CLOUD.conflict.local,remote=CLOUD.conflict.remote;
      box.append(h('p',{},`Cet appareil : ${local.slots.length} profil(s). En ligne : ${remote?.snapshot.slots.length||0} profil(s). Une copie locale est conservée avant tout remplacement.`));
      actions.append(
        h('button',{class:'btn blue',type:'button',disabled:CLOUD.busy,onclick:()=>cloudResolve('remote')},'Utiliser la sauvegarde en ligne'),
        h('button',{class:'btn',type:'button',disabled:CLOUD.busy,onclick:()=>confirmBox('Envoyer cette version','La sauvegarde en ligne sera remplacée par celle de cet appareil. Une copie locale est conservée.','Envoyer cette version',()=>cloudResolve('local'))},'Envoyer celle de cet appareil'),
        h('button',{class:'btn ghost',type:'button',onclick:cloudExportCopy},'Exporter ma copie'));
    }else actions.append(h('button',{class:'btn blue',type:'button',disabled:!CLOUD.ready||CLOUD.busy,onclick:()=>cloudSync().catch(cloudFailure)},'Synchroniser maintenant'));
    if(CLOUD.importable?.slots.length)actions.append(h('button',{class:'btn',type:'button',disabled:!CLOUD.ready||CLOUD.busy||Boolean(CLOUD.conflict),onclick:cloudImportLocal},`Ajouter les profils de cet appareil (${CLOUD.importable.slots.length})`));
    if(!CLOUD.user)actions.append(h('button',{class:'btn blue',type:'button',onclick:()=>cloudAuthForm()},'Reconnecter le compte'));
    actions.append(h('button',{class:'btn ghost',type:'button',disabled:CLOUD.busy,onclick:cloudSignOut},'Se déconnecter'));
  }
  box.append(actions,h('p',{class:'muted cloud-small'},'Les élèves jouent avec leur profil. Seul l’enseignant utilise une adresse e-mail. La lecture reste disponible hors ligne après chargement du jeu.'));
  return box;
}
function cloudQueueSave() {
  if(!CLOUD_OWNER)return;
  CLOUD.counter++;CLOUD.meta.dirty=true;
  try{cloudStore(cloudMetaKey(CLOUD_OWNER),CLOUD.meta);}catch{}
  clearTimeout(CLOUD.timer);
  if(CLOUD.ready&&!CLOUD.conflict&&CLOUD.user)CLOUD.timer=setTimeout(()=>cloudFlush().catch(cloudFailure),900);
  cloudUpdatePanels();
}
async function cloudReadRemote() {
  const {data,error}=await cloudClient().rpc('cosmos_read_save',{p_owner_id:CLOUD_OWNER});if(error)throw error;
  const row=data?.[0]||null;
  if(row&&!cloudValidSave(row.snapshot))throw new Error('COSMOS_INVALID_SAVE');
  return row;
}
function cloudKeepCopy(snapshot) {
  cloudStore(`cosmos-cloud-copy-v1:${CLOUD_OWNER}:${Date.now()}:${uid()}`,{savedAt:new Date().toISOString(),snapshot});
}
function cloudConflict(remote) {
  const local=cloudSnapshot();cloudKeepCopy(local);
  CLOUD.conflict={local,remote};CLOUD.message='Votre copie peut être exportée avant de choisir une version.';cloudUpdatePanels();
}
async function cloudFlush() {
  if(!CLOUD_OWNER||CLOUD.user?.id!==CLOUD_OWNER||!CLOUD.ready||CLOUD.busy||CLOUD.conflict||!CLOUD.meta.dirty)return;
  const generation=CLOUD.generation,owner=CLOUD_OWNER,counter=CLOUD.counter,snapshot=cloudSnapshot();
  CLOUD.busy=true;cloudUpdatePanels();
  try{
    const {data,error}=await cloudClient().rpc('cosmos_write_save',{p_owner_id:owner,p_snapshot:snapshot,p_expected_revision:CLOUD.meta.revision||0});
    if(generation!==CLOUD.generation||owner!==CLOUD_OWNER)return;
    if(error){
      if(error.code==='PT409'||error.message==='COSMOS_CONFLICT'){
        const remote=await cloudReadRemote();
        if(generation!==CLOUD.generation||owner!==CLOUD_OWNER)return;
        if(remote&&cloudFingerprint(remote.snapshot)===cloudFingerprint(snapshot)){
          CLOUD.meta={revision:Number(remote.revision),dirty:counter!==CLOUD.counter,lastSync:remote.updated_at};
          cloudStore(cloudMetaKey(owner),CLOUD.meta);CLOUD.message='';CLOUD.retries=0;
          if(CLOUD.meta.dirty)CLOUD.timer=setTimeout(()=>cloudFlush().catch(cloudFailure),500);
        }else cloudConflict(remote);
        return;
      }
      throw error;
    }
    CLOUD.meta={revision:Number(data[0].revision),dirty:counter!==CLOUD.counter,lastSync:data[0].updated_at};
    cloudStore(cloudMetaKey(owner),CLOUD.meta);CLOUD.message='';
    CLOUD.retries=0;
  }finally{
    if(generation===CLOUD.generation){CLOUD.busy=false;cloudUpdatePanels();}
  }
  if(CLOUD.meta.dirty&&!CLOUD.conflict)CLOUD.timer=setTimeout(()=>cloudFlush().catch(cloudFailure),500);
}
async function cloudSync() {
  if(CLOUD.busy||!CLOUD.ready||!CLOUD_OWNER)return;
  if(B){if(CLOUD.meta.dirty)return cloudFlush();return;}
  if(!CLOUD.user){cloudAuthForm();return;}
  if(CLOUD.meta.dirty)return cloudFlush();
  const generation=CLOUD.generation,counter=CLOUD.counter;
  CLOUD.busy=true;cloudUpdatePanels();
  try{
    const remote=await cloudReadRemote();if(generation!==CLOUD.generation)return;
    if(counter!==CLOUD.counter){if(remote&&Number(remote.revision)!==CLOUD.meta.revision)cloudConflict(remote);return;}
    if(remote){cloudApply(remote.snapshot,true);CLOUD.meta={revision:Number(remote.revision),dirty:false,lastSync:remote.updated_at};cloudStore(cloudMetaKey(CLOUD_OWNER),CLOUD.meta);}
    CLOUD.message='Synchronisation terminée.';
    if(CURRENT==='slots')show('slots',renderSlots);else if(CURRENT==='teacher')show('teacher',renderTeacher);
    else if(!SLOT&&CURRENT!=='title')show('slots',renderSlots);
    else if(CURRENT==='map')openSector(SECTOR_VIEW);
    else if(CURRENT==='camp')show('camp',renderCamp);
  }finally{if(generation===CLOUD.generation){CLOUD.busy=false;cloudUpdatePanels();}}
}
async function cloudResolve(choice) {
  const conflict=CLOUD.conflict;if(!conflict)return;
  CLOUD.conflict=null;CLOUD.message='';
  CLOUD.meta={revision:Number(conflict.remote?.revision||0),dirty:choice==='local',lastSync:conflict.remote?.updated_at};
  cloudApply(choice==='local'?conflict.local:(conflict.remote?.snapshot||{version:2,current:null,slots:[],settings:{}}));
  cloudStore(cloudMetaKey(CLOUD_OWNER),CLOUD.meta);show('slots',renderSlots);
  if(choice==='local')await cloudFlush().catch(cloudFailure);
}
function cloudExportCopy() {
  const snapshot=CLOUD.conflict?.local||cloudSnapshot();
  const blob=new Blob([JSON.stringify({app:'explorateurs-du-cosmos',version:2,slots:snapshot.slots},null,2)],{type:'application/json'});
  const a=h('a',{href:URL.createObjectURL(blob),download:`cosmos-copie-${today()}.json`});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);
}
function cloudImportLocal() {
  if(!CLOUD.importable||CLOUD.conflict)return;
  let added=0;
  for(const original of CLOUD.importable.slots){
    const existing=SAVE.slots.find(x=>x.id===original.id);
    if(existing&&cloudFingerprint(existing)===cloudFingerprint(original))continue;
    if(SAVE.slots.length>=200){CLOUD.message='Limite de 200 profils atteinte. Exportez les profils supplémentaires.';break;}
    const slot=cloudClone(original);
    if(existing){slot.id=uid();slot.name+=' (copie)';}
    SAVE.slots.push(slot);added++;
  }
  cloudStore(`cosmos-cloud-imported-v1:${CLOUD_OWNER}`,cloudFingerprint(CLOUD.importable.slots));
  CLOUD.importable=null;persist();CLOUD.message=`${added} profil(s) ajouté(s). La copie de départ reste sur cet appareil.`;show('slots',renderSlots);
}
async function cloudAttach(session) {
  cancelBattle();stopMusic();
  const previousOwner=CLOUD_OWNER,source=cloudSnapshot(),owner=session.user.id;
  const generation=++CLOUD.generation;
  clearTimeout(CLOUD.timer);CLOUD.busy=false;CLOUD.ready=false;CLOUD.user=session.user;CLOUD.conflict=null;CLOUD.message='';CLOUD.retries=0;
  cloudSetOwner(owner);
  CLOUD.importable=!previousOwner&&source.slots.length ? source : cloudRead(STORE)?.slots.length ? cloudRead(STORE) : null;
  if(CLOUD.importable&&cloudRead(`cosmos-cloud-imported-v1:${owner}`)===cloudFingerprint(CLOUD.importable.slots))CLOUD.importable=null;
  const cached=cloudRead(cloudSaveKey());
  cloudApply(cloudValidSave(cached)?cached:{version:2,current:null,slots:[],settings:source.settings});
  cloudUpdatePanels();
  try{
    const remote=await cloudReadRemote();if(generation!==CLOUD.generation)return;
    if(CLOUD.meta.dirty){if(Number(remote?.revision||0)!==Number(CLOUD.meta.revision||0))cloudConflict(remote);}
    else if(remote){cloudApply(remote.snapshot);CLOUD.meta={revision:Number(remote.revision),dirty:false,lastSync:remote.updated_at};}
    else CLOUD.meta={revision:0,dirty:false};
    cloudStore(cloudMetaKey(owner),CLOUD.meta);
  }catch(error){if(generation===CLOUD.generation)CLOUD.message=cloudError(error);}
  finally{
    if(generation===CLOUD.generation){CLOUD.ready=true;cloudUpdatePanels();if(CURRENT!=='title')show('slots',renderSlots);}
  }
  if(generation===CLOUD.generation&&CLOUD.meta.dirty&&!CLOUD.conflict&&!CLOUD.message)await cloudFlush().catch(cloudFailure);
}
function cloudDetach() {
  ++CLOUD.generation;clearTimeout(CLOUD.timer);CLOUD.user=null;CLOUD.busy=false;CLOUD.ready=true;CLOUD.conflict=null;CLOUD.importable=null;CLOUD.message='';CLOUD.retries=0;
  cloudSetOwner(null);cloudApply(loadSave());cancelBattle();closeModal();show('slots',renderSlots);
}
async function cloudSignOut(force=false) {
  if(CLOUD.meta.dirty&&!force){
    await cloudFlush().catch(cloudFailure);
    if(CLOUD.meta.dirty){confirmBox('Progressions en attente','Certaines progressions n’ont pas encore été envoyées. Elles resteront dans la copie locale de ce compte. Reconnectez-vous sur cet appareil pour les envoyer.','Se déconnecter',()=>cloudSignOut(true));return;}
  }
  CLOUD.signingOut=true;
  try{await cloudClient().auth.signOut({scope:'local'});}finally{CLOUD.signingOut=false;cloudDetach();}
}
function cloudOpenAccount() {
  closeModal();cancelBattle();show('slots',renderSlots);
  if(!CLOUD_OWNER)cloudAuthForm();
}
function cloudAuthForm() {
  cancelBattle();closeModal();if(CURRENT==='battle')show('slots',renderSlots);
  const modal=MODAL();modal.hidden=false;
  const email=h('input',{id:'cloud-email',type:'email',required:true,autocomplete:'email',maxlength:254});
  const password=h('input',{id:'cloud-password',type:'password',required:true,autocomplete:'current-password',minlength:6});
  const status=h('p',{role:'status',class:'cloud-message'});
  const form=h('form',{class:'cloud-form',onsubmit:async e=>{
    e.preventDefault();const mode=e.submitter?.value||'login';
    if(mode==='signup'&&password.value.length<10){status.textContent='Pour créer un compte, choisissez au moins 10 caractères.';return;}
    const buttons=$$('button',form);buttons.forEach(b=>b.disabled=true);status.textContent='Connexion en cours…';CLOUD.signingIn=true;
    try{
      const result=mode==='signup'?await cloudClient().auth.signUp({email:email.value.trim(),password:password.value,options:{emailRedirectTo:CLOUD_CONFIG.redirectUrl}})
        :await cloudClient().auth.signInWithPassword({email:email.value.trim(),password:password.value});
      if(result.error)throw result.error;
      password.value='';
      if(result.data.session){closeModal();await cloudAttach(result.data.session);}
      else status.textContent='Consultez votre e-mail pour confirmer votre compte, puis revenez vous connecter ici. Vous pouvez aussi coller le lien reçu ci-dessous pour confirmer sur cette page.';
    }catch(error){status.textContent=cloudError(error);}finally{CLOUD.signingIn=false;buttons.forEach(b=>b.disabled=false);}
  }},h('label',{for:'cloud-email'},'Adresse e-mail de l’enseignant'),email,
    h('label',{for:'cloud-password'},'Mot de passe'),password,
    h('div',{class:'row-actions'},h('button',{class:'btn',type:'submit',value:'login'},'Se connecter'),h('button',{class:'btn blue',type:'submit',value:'signup'},'Créer un compte')),
    h('button',{class:'btn ghost',type:'button',onclick:async()=>{
      if(!email.validity.valid||!email.value){email.reportValidity();return;}
      const {error}=await cloudClient().auth.resetPasswordForEmail(email.value.trim(),{redirectTo:CLOUD_CONFIG.redirectUrl});
      status.textContent=error?cloudError(error):'Si ce compte existe, un e-mail a été envoyé. Collez son lien ci-dessous pour choisir un nouveau mot de passe.';
    }},'Mot de passe oublié'),status);
  const link=h('input',{id:'cloud-confirm-link',type:'text',autocomplete:'off',placeholder:'Lien de confirmation reçu par e-mail'});
  const confirmStatus=h('p',{role:'status',class:'cloud-message'});
  const confirm=h('form',{class:'cloud-form',onsubmit:async e=>{
    e.preventDefault();const button=$('button',confirm);button.disabled=true;
    try{
      const url=new URL(link.value.trim());
      if(url.origin!==CLOUD_CONFIG.url||url.pathname!=='/auth/v1/verify')throw new Error('Lien inattendu');
      const token=url.searchParams.get('token')||url.searchParams.get('token_hash'),type=url.searchParams.get('type');
      if(!token||!['signup','recovery','magiclink','email'].includes(type))throw new Error('Lien inattendu');
      const {data,error}=await cloudClient().auth.verifyOtp({token_hash:token,type});if(error)throw error;
      link.value='';closeModal();await cloudAttach(data.session);if(type==='recovery')cloudPasswordForm();
    }catch(error){confirmStatus.textContent=error.message==='Lien inattendu'?'Copiez le lien du bouton de confirmation dans l’e-mail Supabase.':cloudError(error);}
    finally{button.disabled=false;}
  }},h('label',{for:'cloud-confirm-link'},'Confirmer avec le lien reçu'),link,h('button',{class:'btn blue',type:'submit'},'Valider le lien'),confirmStatus);
  modal.replaceChildren(h('div',{class:'win cloud-dialog',role:'dialog','aria-modal':'true','aria-label':'Connexion enseignant'},
    h('h2',{},'Compte enseignant'),h('p',{},'Retrouvez vos explorateurs et leurs progressions sur vos autres appareils.'),form,
    h('details',{},h('summary',{},'Confirmer un compte ou réinitialiser un mot de passe avec le lien reçu'),confirm),
    h('button',{class:'btn ghost',type:'button',onclick:closeModal},'Fermer')));
  email.focus();
}
function cloudPasswordForm() {
  const modal=MODAL();modal.hidden=false;
  const password=h('input',{id:'cloud-new-password',type:'password',required:true,minlength:10,autocomplete:'new-password'}),status=h('p',{role:'status'});
  const form=h('form',{class:'cloud-form',onsubmit:async e=>{
    e.preventDefault();const {error}=await cloudClient().auth.updateUser({password:password.value});
    if(error){status.textContent=cloudError(error);return;}
    password.value='';closeModal();toast('Mot de passe mis à jour.');
  }},h('label',{for:'cloud-new-password'},'Nouveau mot de passe (10 caractères minimum)'),password,h('button',{class:'btn',type:'submit'},'Enregistrer le mot de passe'),status);
  modal.replaceChildren(h('div',{class:'win cloud-dialog',role:'dialog','aria-modal':'true','aria-label':'Nouveau mot de passe'},h('h2',{},'Nouveau mot de passe'),form,h('button',{class:'btn ghost',type:'button',onclick:closeModal},'Fermer')));
}
async function cloudBoot() {
  const cachedSession=cloudRead(CLOUD_AUTH_KEY),callback=location.hash.includes('access_token=')||location.hash.includes('error_code=');
  if(!cachedSession&&!callback){if(CLOUD_OWNER)cloudDetach();return;}
  try{
    const {data,error}=await cloudClient().auth.getSession();
    if(error)throw error;
    if(data.session)await cloudAttach(data.session);else if(CLOUD_OWNER)cloudDetach();
  }catch(error){CLOUD.ready=true;CLOUD.message=cloudError(error);cloudUpdatePanels();if(CURRENT==='slots')show('slots',renderSlots);}
}
addEventListener('online',()=>{if(CLOUD_OWNER)cloudSync().catch(cloudFailure);});
addEventListener('offline',()=>{if(CLOUD_OWNER){CLOUD.message='Hors ligne : les progressions restent sur cet appareil.';cloudUpdatePanels();}});
addEventListener('visibilitychange',()=>{if(!document.hidden&&CLOUD_OWNER&&CLOUD.ready&&!B)cloudSync().catch(cloudFailure);});
