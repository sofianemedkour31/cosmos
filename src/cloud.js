/* Profils élèves sans compte : une clé privée par navigateur protège sa sauvegarde.
   Le dashboard global utilise un code enseignant, jamais intégré au fichier public. */
const CLOUD_CONFIG={{CLOUD_CONFIG}};
const clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
function cloudRead(key,fallback=null){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function cloudStore(key,value){localStorage.setItem(key,JSON.stringify(value));}
function cloudSaveKey(){return STORE;}
const CLOUD={ready:true,busy:false,counter:0,timer:null,message:'',meta:cloudRead('cosmos-device-sync-v1',{revision:0,dirty:false,base:null})};
const DASH={code:(()=>{try{return sessionStorage.getItem('cosmos-teacher-code-v1')||'';}catch{return '';}})(),rows:null,busy:false,message:'',generation:0};
function fingerprint(value){
  if(Array.isArray(value))return '['+value.map(fingerprint).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+fingerprint(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
function cloudSnapshot(){return clone({version:2,current:SAVE.current,slots:SAVE.slots,settings:SAVE.settings});}
function cloudNativeSnapshot(){const s=cloudSnapshot();s.slots=s.slots.filter(p=>!p._student?.remote);if(!s.slots.some(p=>p.id===s.current))s.current=null;return s;}
function cloudApplyNative(snapshot){cloudApply({...snapshot,slots:[...snapshot.slots,...SAVE.slots.filter(p=>p._student?.remote)]});}
function cloudApplyStudent(profile,id){const s=cloudSnapshot(),i=s.slots.findIndex(p=>p._student?.id===id);if(i>=0){if(profile)s.slots[i]=profile;else s.slots.splice(i,1);}else if(profile)s.slots.push(profile);cloudApply(s);}
function studentBases(){return CLOUD.meta.students||(CLOUD.meta.students={});}
function personalCode(code){return String(code||'').toUpperCase().replace(/[\s-]/g,'');}
function displayStudentCode(code){return personalCode(code).match(/.{1,4}/g)?.join('-')||'';}
function cloudDeviceKey(){
  let key=cloudRead('cosmos-device-key-v1');
  if(!/^[0-9a-f]{64}$/.test(key||'')){key=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,'0')).join('');cloudStore('cosmos-device-key-v1',key);}
  return key;
}
async function cloudRequest(action,args={},admin=false){
  if(!navigator.onLine)throw new Error('OFFLINE');
  const token=admin?DASH.code:cloudDeviceKey();
  const response=await fetch(CLOUD_CONFIG.url+'/functions/v1/cosmos-student-sync',{
    method:'POST',headers:{apikey:CLOUD_CONFIG.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({action,...args}),signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(12000):undefined
  });
  const data=await response.json();
  if(!response.ok){const error=new Error(data.error||'SYNC_UNAVAILABLE');error.status=response.status;error.device=data.device;error.student=data.student;throw error;}
  return data;
}
function mergeCloud(base,local,remote,key=''){
  if(key==='_student')return clone(remote||local);
  if(fingerprint(local)===fingerprint(base))return clone(remote);
  if(fingerprint(remote)===fingerprint(base))return clone(local);
  if(fingerprint(local)===fingerprint(remote))return clone(local);
  if(key==='slots'&&Array.isArray(local)&&Array.isArray(remote)){
    const b=new Map((base||[]).map(s=>[s.id,s])),l=new Map(local.map(s=>[s.id,s])),r=new Map(remote.map(s=>[s.id,s]));
    return [...new Set([...r.keys(),...l.keys()])].filter(id=>!(b.has(id)&&(!l.has(id)||!r.has(id))))
      .map(id=>mergeCloud(b.get(id),l.get(id),r.get(id),id));
  }
  if(local&&remote&&!Array.isArray(local)&&!Array.isArray(remote)&&typeof local==='object'&&typeof remote==='object'){
    const result={};for(const k of new Set([...Object.keys(base||{}),...Object.keys(local),...Object.keys(remote)])){
      const value=mergeCloud(base?.[k],local[k],remote[k],k);if(value!==undefined)result[k]=value;
    }return result;
  }
  if(Array.isArray(local)&&Array.isArray(remote)){
    if(local.every(x=>typeof x==='string')&&remote.every(x=>typeof x==='string'))return [...new Set([...remote,...local])];
    return remote.map((x,i)=>mergeCloud(base?.[i],local[i],x,String(i)));
  }
  if(typeof local==='number'&&typeof remote==='number')return typeof base==='number'&&local>=base&&remote>=base?local+remote-base:Math.max(local,remote);
  if(typeof local==='boolean'&&typeof remote==='boolean')return local||remote;
  return clone(remote);
}
function cloudApply(snapshot){
  if(!snapshot||snapshot.version!==2||!Array.isArray(snapshot.slots))throw new Error('SAVE_INVALID');
  const current=SAVE.current,previous=new Map(SAVE.slots.map(s=>[s.id,s]));
  cloudStore(STORE,{...snapshot,current:snapshot.slots.some(s=>s.id===current)?current:null});
  const normalized=loadSave();
  SAVE.slots=normalized.slots.map(next=>{const slot=previous.get(next.id);if(slot){Object.assign(slot,next);return slot;}return next;});
  SAVE.current=normalized.current;SAVE.settings=normalized.settings;
  const removed=SLOT&&!SAVE.slots.some(s=>s.id===SLOT.id);SLOT=SAVE.slots.find(s=>s.id===SAVE.current)||null;
  if(removed){cancelBattle();CLOUD.message='Ce profil a été retiré par l’enseignant.';if(CURRENT!=='teacher')show('slots',renderSlots);}
  applyPrefs();cloudStore(STORE,cloudSnapshot());
}
function cloudSaveMeta(){try{cloudStore('cosmos-device-sync-v1',CLOUD.meta);}catch{CLOUD.message='Le stockage de cet appareil est plein. Exportez les progressions depuis l’espace enseignant.';}}
function cloudFailure(error){
  CLOUD.message=error.message==='SAVE_INVALID'?'La sauvegarde dépasse les limites prévues. Exportez les profils depuis l’espace enseignant.':'Hors ligne ou réseau indisponible : la progression reste enregistrée sur cet appareil.';
  cloudUpdatePanels();
  if(navigator.onLine&&CLOUD.meta.dirty&&(CLOUD.retries||0)<4){CLOUD.retries=(CLOUD.retries||0)+1;clearTimeout(CLOUD.timer);CLOUD.timer=setTimeout(()=>cloudFlush().catch(cloudFailure),2000*2**(CLOUD.retries-1));}
}
function cloudQueueSave(){
  if(!SAVE.slots.length&&!CLOUD.meta.revision)return;
  CLOUD.counter++;CLOUD.meta.dirty=true;cloudSaveMeta();clearTimeout(CLOUD.timer);
  if(navigator.onLine)CLOUD.timer=setTimeout(()=>cloudFlush().catch(cloudFailure),800);
  cloudUpdatePanels();
}
async function cloudFlush(){
  if(CLOUD.busy||!CLOUD.meta.dirty)return;
  CLOUD.busy=true;const counter=CLOUD.counter,snapshot=cloudNativeSnapshot();cloudUpdatePanels();
  try{
    if((snapshot.slots.length||CLOUD.meta.revision)&&fingerprint(snapshot)!==fingerprint(CLOUD.meta.base)){
      const {saved}=await cloudRequest('push',{snapshot,revision:CLOUD.meta.revision||0});
      const confirmed=saved.snapshot||snapshot;
      cloudApplyNative(mergeCloud(snapshot,cloudNativeSnapshot(),confirmed));
      Object.assign(CLOUD.meta,{id:saved.id,revision:saved.revision,base:confirmed,lastSync:saved.updated_at});
    }
    await cloudSyncStudents(true);
    CLOUD.meta.dirty=counter!==CLOUD.counter;
    CLOUD.message='';CLOUD.retries=0;cloudSaveMeta();
  }catch(error){
    if(error.status!==409)throw error;
    const remote=error.device;
    if(!remote){CLOUD.meta.revision=0;CLOUD.meta.dirty=true;}
    else{
      const merged=mergeCloud(CLOUD.meta.base||{version:2,current:null,slots:[],settings:{}},cloudNativeSnapshot(),remote.snapshot);
      cloudApplyNative(merged);Object.assign(CLOUD.meta,{id:remote.id,revision:remote.revision,base:remote.snapshot,dirty:true,lastSync:remote.updated_at});
    }
    cloudSaveMeta();
  }finally{CLOUD.busy=false;cloudUpdatePanels();}
  if(CLOUD.meta.dirty)CLOUD.timer=setTimeout(()=>cloudFlush().catch(cloudFailure),400);
}
async function cloudSync(){
  if(CLOUD.busy)return;
  if(CLOUD.meta.dirty)return cloudFlush();
  if(!SAVE.slots.length&&!CLOUD.meta.revision)return;
  CLOUD.busy=true;const counter=CLOUD.counter;
  try{
    if(cloudNativeSnapshot().slots.length||CLOUD.meta.revision){
      const {device}=await cloudRequest('pull');
      if(device){
        const merged=mergeCloud(CLOUD.meta.base||{version:2,current:null,slots:[],settings:{}},cloudNativeSnapshot(),device.snapshot);
        cloudApplyNative(merged);Object.assign(CLOUD.meta,{id:device.id,revision:device.revision,base:device.snapshot,lastSync:device.updated_at,dirty:counter!==CLOUD.counter||fingerprint({...merged,current:null})!==fingerprint({...device.snapshot,current:null})});
      }else if(cloudNativeSnapshot().slots.length){CLOUD.meta.revision=0;CLOUD.meta.dirty=true;}
    }
    await cloudSyncStudents(false);
    CLOUD.message='';cloudSaveMeta();
    if(CURRENT==='teacher')show('teacher',renderTeacher);
  }finally{CLOUD.busy=false;cloudUpdatePanels();}
  if(CLOUD.meta.dirty)await cloudFlush();
}
async function cloudSyncStudents(write){
  for(const profile of [...SAVE.slots.filter(p=>p._student?.remote)]){
    const id=profile._student.id,base=studentBases()[id]||{id:profile.id,_student:clone(profile._student)},sent=clone(profile);
    if(write&&fingerprint(sent)===fingerprint(base))continue;
    try{
      const {student}=await cloudRequest(write?'student_write':'student_read',{personalCode:profile._student.code,...(write?{profile:sent,revision:base._student.revision}:{})});
      const local=SAVE.slots.find(p=>p._student?.id===id);if(!local)continue;
      const merged=mergeCloud(write?sent:base,local,student);
      cloudApplyStudent(merged,id);studentBases()[id]=student;CLOUD.meta.lastSync=new Date().toISOString();
      if(fingerprint(merged)!==fingerprint(student))CLOUD.meta.dirty=true;
    }catch(error){
      if(error.status===404){cloudApplyStudent(null,id);delete studentBases()[id];continue;}
      if(error.status!==409||!error.student)throw error;
      const local=SAVE.slots.find(p=>p._student?.id===id);if(!local)continue;
      cloudApplyStudent(mergeCloud(base,local,error.student),id);studentBases()[id]=error.student;
      CLOUD.meta.dirty=true;CLOUD.counter++;
    }
  }
}
function studentLogin(){
  const modal=MODAL();modal.hidden=false;
  const input=h('input',{id:'cosmos-student-code',type:'text',autocomplete:'off',autocapitalize:'characters',spellcheck:false,maxlength:20,placeholder:'XXXX-XXXX-XXXX',style:'text-transform:uppercase;width:100%;box-sizing:border-box'});
  const status=h('p',{role:'status'});
  const form=h('form',{class:'cloud-form',onsubmit:async e=>{
    e.preventDefault();const button=$('button',form);button.disabled=true;status.textContent='Recherche de ton explorateur…';
    try{
      if(!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(personalCode(input.value)))throw Object.assign(new Error('CODE'),{status:404});
      const {student}=await cloudRequest('student_read',{personalCode:input.value});
      const existing=SAVE.slots.find(p=>p._student?.id===student._student.id);
      if(!existing){cloudApplyStudent(student,student._student.id);if(student._student.remote)studentBases()[student._student.id]=clone(student);}
      cloudSaveMeta();closeModal();chooseSlot(existing||SAVE.slots.find(p=>p._student?.id===student._student.id));
    }catch(error){status.textContent=error.status===404?'Code élève introuvable. Vérifie les 12 caractères.':'Connexion nécessaire pour retrouver ton profil. Réessaie quand le réseau est disponible.';}
    finally{button.disabled=false;}
  }},h('label',{for:'cosmos-student-code'},'Code élève personnel'),input,h('button',{class:'btn',type:'submit'},'Retrouver mon explorateur'),status);
  modal.replaceChildren(h('div',{class:'win cloud-dialog',role:'dialog','aria-modal':'true','aria-label':'Retrouver mon explorateur'},h('h2',{},'Ton explorateur te suit'),
    h('p',{},'Saisis ton code pour retrouver ton profil et tes progrès sur cette tablette.'),form,h('button',{class:'btn ghost',type:'button',onclick:closeModal},'Fermer')));input.focus();
}
async function showStudentCode(){
  const slot=SLOT;if(!slot)return;
  const modal=MODAL();modal.hidden=false;
  const status=h('p',{role:'status'},'Recherche de ton code…'),body=h('div',{class:'win cloud-dialog',role:'dialog','aria-modal':'true','aria-label':'Mon code élève'},
    h('h2',{},'Mon code élève'),h('p',{},'Garde ce code : il permet de retrouver ton explorateur et tes progrès sur une autre tablette. Confie-le uniquement à ton enseignant ou à ta famille.'),status,
    h('button',{class:'btn ghost',type:'button',onclick:closeModal},'Fermer'));
  modal.replaceChildren(body);
  if(!slot._student?.code&&navigator.onLine)try{
    const deadline=Date.now()+15000;
    while(CLOUD.busy&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,100));
    await cloudSync();
  }catch{}
  if(modal.hidden||!body.isConnected)return;
  if(!slot._student?.code){status.textContent='Connecte cette tablette à Internet pour obtenir ton code. Ta progression reste conservée ici.';return;}
  const formatted=displayStudentCode(slot._student.code);
  status.replaceChildren(h('strong',{style:'display:block;font-size:clamp(18px,6vw,28px);letter-spacing:2px;overflow-wrap:anywhere;user-select:all'},formatted));
  body.insertBefore(h('button',{class:'btn blue',type:'button',onclick:async()=>{try{await navigator.clipboard.writeText(formatted);toast('Code élève copié.');}catch{toast('Recopie les 12 caractères de ton code.');}}},'Copier mon code'),body.lastChild);
}
function cloudImportedStudent(slot){
  delete slot._remote;
  if(slot._student?.code){const existing=SAVE.slots.find(s=>s._student?.id===slot._student.id);
    slot.id=existing?.id||slot._student.id;slot._student.remote=existing?existing._student.remote:true;
  }return slot;
}
function cloudStatus(){
  if(CLOUD.message)return CLOUD.message;
  if(CLOUD.busy)return 'Enregistrement de la progression…';
  if(CLOUD.meta.dirty)return 'Progression enregistrée sur cet appareil · envoi dès que le réseau est disponible.';
  return CLOUD.meta.lastSync?'Progression enregistrée.':'Ton profil et ta progression seront enregistrés automatiquement.';
}
function cloudPanel(){
  if(CURRENT!=='teacher')return h('div',{class:'cloud-panel cloud-student','data-cloud-panel':true},h('p',{role:'status'},cloudStatus()));
  const box=h('section',{class:'win cloud-panel','data-cloud-panel':true,'aria-label':'Dashboard enseignant'},h('h2',{style:'font-size:20px'},'Suivi des élèves'),
    h('p',{role:'status'},DASH.code?DASH.message||'Tous les appareils · profils créés par les élèves':cloudStatus()));
  const actions=h('div',{class:'row-actions',style:'justify-content:flex-start'});
  if(!DASH.code)actions.append(h('button',{class:'btn blue',type:'button',onclick:dashboardLogin},'Voir tous les élèves'));
  else actions.append(h('button',{class:'btn blue',type:'button',disabled:DASH.busy,onclick:()=>dashboardRefresh().catch(dashboardFailure)},'Actualiser les élèves'),
    h('button',{class:'btn ghost',type:'button',onclick:()=>{DASH.generation++;DASH.code='';DASH.rows=null;sessionStorage.removeItem('cosmos-teacher-code-v1');show('teacher',renderTeacher);}},'Verrouiller le dashboard'));
  box.append(actions);return box;
}
function cloudUpdatePanels(){
  $$('[data-cloud-panel]').forEach(el=>{const next=cloudPanel();el.replaceChildren(...next.childNodes);});
}
function dashboardSlots(){return DASH.code&&DASH.rows!==null?DASH.rows:SAVE.slots;}
function dashboardExportSlots(){return dashboardSlots().map(slot=>{const s=clone(slot);if(s._remote)s.id=s._remote.deviceId.slice(0,8)+'-'+s.id;delete s._remote;return s;});}
function dashboardFailure(error){DASH.message=error.status===401?'Code enseignant incorrect.':error.status===409?'Les résultats ont changé. Actualisez les élèves, puis réessayez.':'Le dashboard est momentanément indisponible. Les élèves peuvent continuer à jouer.';cloudUpdatePanels();}
async function dashboardRefresh(){
  if(!DASH.code||DASH.busy)return;
  const generation=DASH.generation;DASH.busy=true;cloudUpdatePanels();
  try{
    const rows=[];let offset=0,total=1;
    while(offset<total&&offset<1000){
      const result=await cloudRequest('dashboard_list',{offset},true);total=result.total;
      for(const d of result.devices)for(const s of d.snapshot.slots){const slot=clone(s);slot.meta={earned:0,spent:0,practice:{},...slot.meta};slot._remote={deviceId:d.id,revision:d.revision};rows.push(slot);}
      offset+=100;
    }
    if(generation!==DASH.generation)return;
    DASH.rows=rows;DASH.message=`${rows.length} élève(s) · tous les appareils`;
    if(CURRENT==='teacher')show('teacher',renderTeacher);
  }finally{if(generation===DASH.generation){DASH.busy=false;cloudUpdatePanels();}}
}
async function dashboardCommand(slot,command){
  try{await cloudRequest('dashboard_command',{deviceId:slot._remote.deviceId,slotId:slot.id,revision:slot._remote.revision,command,today:today()},true);
    await dashboardRefresh();await cloudSync();toast(command==='delete'?'Profil retiré.':command==='unlock'?'Verrous du jour levés.':'Le tutoriel sera rejoué.');
  }catch(error){dashboardFailure(error);}
}
function dashboardLogin(){
  const modal=MODAL();modal.hidden=false;
  const code=h('input',{id:'cosmos-teacher-code',type:'password',required:true,autocomplete:'off'}),status=h('p',{role:'status'});
  const form=h('form',{class:'cloud-form',onsubmit:async e=>{
    e.preventDefault();const button=$('button',form);button.disabled=true;DASH.code=code.value.trim();DASH.generation++;
    try{await dashboardRefresh();sessionStorage.setItem('cosmos-teacher-code-v1',DASH.code);code.value='';closeModal();}
    catch(error){DASH.code='';DASH.rows=null;status.textContent=error.status===401?'Code enseignant incorrect.':'Connexion indisponible. Réessayez dans un instant.';}
    finally{button.disabled=false;}
  }},h('label',{for:'cosmos-teacher-code'},'Code enseignant'),code,h('button',{class:'btn',type:'submit'},'Ouvrir le dashboard'),status);
  modal.replaceChildren(h('div',{class:'win cloud-dialog',role:'dialog','aria-modal':'true','aria-label':'Dashboard enseignant'},h('h2',{},'Accès enseignant'),
    h('p',{},'Ce code privé permet de consulter et gérer les profils de tous les élèves. Aucun compte à créer.'),form,
    h('button',{class:'btn ghost',type:'button',onclick:()=>{DASH.code='';closeModal();}},'Fermer')));code.focus();
}
async function cloudBoot(){
  // L'ancien mode de connexion est retiré ; les profils locaux restent disponibles.
  localStorage.removeItem('cosmos-cloud-owner-v1');localStorage.removeItem('cosmos-supabase-auth-v1');
  if(navigator.onLine&&(SAVE.slots.length||CLOUD.meta.revision))cloudSync().catch(cloudFailure);
}
addEventListener('online',()=>cloudSync().catch(cloudFailure));
addEventListener('visibilitychange',()=>{if(!document.hidden&&!B)cloudSync().catch(cloudFailure);});
setInterval(()=>{if(navigator.onLine&&!document.hidden){if(CURRENT==='teacher'&&DASH.code)dashboardRefresh().catch(dashboardFailure);else if(!B)cloudSync().catch(cloudFailure);}},30000);
