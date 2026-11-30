import { createClient } from 'npm:@supabase/supabase-js@2.117.1';

// Seul le condensat du code enseignant est versionné. La valeur privée reste hors dépôt.
const ADMIN_HASH = '86ef24cdd190b43ee5394854ef31979c645e16fd1a30caa040ee2bcac0c71be0';
const ALLOWED_ORIGINS = new Set(['https://cosmos-nine-khaki.vercel.app','null','http://localhost:4173','http://127.0.0.1:4173']);
const PUBLIC_KEY = 'sb_publishable_mJPfvRhvt1Ka8sE-b6fMqA_rVO7F5nT';
const hash = async (s:string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const same = (a:string,b:string) => { let n=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)n|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return n===0; };
function validSnapshot(s:any) {
  return s?.version===2&&Array.isArray(s.slots)&&s.slots.length<=200&&s.settings&&typeof s.settings==='object'
    &&new TextEncoder().encode(JSON.stringify(s)).length<=2097152
    &&s.slots.every((p:any)=>p&&typeof p.id==='string'&&p.id.length<=128&&typeof p.name==='string'&&p.name.length<=64&&p.records&&typeof p.records==='object'&&p.meta&&typeof p.meta==='object');
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get('origin');
  const headers={'content-type':'application/json','cache-control':'no-store','access-control-allow-origin':origin&&ALLOWED_ORIGINS.has(origin)?origin:'https://cosmos-nine-khaki.vercel.app',
    'access-control-allow-headers':'authorization,apikey,content-type,x-client-info','access-control-allow-methods':'POST,OPTIONS','vary':'Origin'};
  const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
  if(origin&&!ALLOWED_ORIGINS.has(origin))return reply(403,{error:'ORIGIN_DENIED'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply(405,{error:'METHOD_NOT_ALLOWED'});
  if(req.headers.get('apikey')!==PUBLIC_KEY)return reply(401,{error:'ACCESS_REQUIRED'});
  const token=(req.headers.get('authorization')||'').replace(/^Bearer /,'');
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(token))return reply(401,{error:'ACCESS_REQUIRED'});
  try{
    if(Number(req.headers.get('content-length')||0)>2200000)return reply(413,{error:'SAVE_TOO_LARGE'});
    const text=await req.text();if(new TextEncoder().encode(text).length>2200000)return reply(413,{error:'SAVE_TOO_LARGE'});
    const body=JSON.parse(text),admin=String(body.action||'').startsWith('dashboard');
    const tokenHash=await hash(token);
    if(admin&&!same(tokenHash,ADMIN_HASH))return reply(401,{error:'TEACHER_CODE_INVALID'});
    const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const rpc=async(name:string,args:object={})=>{const {data,error}=await client.rpc(name,args);if(error)throw error;return data;};
    const limitCodeAttempts=async(name:string)=>{
      const ip=(req.headers.get('x-forwarded-for')||req.headers.get('x-real-ip')||'shared').split(',')[0].trim();
      const globalOK=await rpc('cosmos_student_login_limit',{p_bucket:await hash('ip:'+ip),p_limit:300});
      const nameOK=await rpc('cosmos_student_login_limit',{p_bucket:await hash('name:'+ip+':'+name.trim().toLocaleLowerCase('fr').replace(/\s+/g,' ')),p_limit:10});
      return globalOK&&nameOK;
    };
    const present=(row:any)=>{
      if(!row)return null;
      const remote=!same(tokenHash,row.home_key_hash);
      return {...row.profile,id:remote?row.student_id:row.profile.id,
        _student:{id:row.student_id,code:row.access_code,pin:row.profile._student?.pin||null,revision:row.revision,homeDeviceId:row.home_device_id,remote}};
    };
    if(body.action==='pull')return reply(200,{device:(await rpc('cosmos_device_read',{p_key_hash:tokenHash}))[0]||null});
    if(body.action==='push'){
      if(!validSnapshot(body.snapshot)||!Number.isSafeInteger(body.revision)||body.revision<0)return reply(400,{error:'SAVE_INVALID'});
      if(body.pins&&(typeof body.pins!=='object'||Array.isArray(body.pins)||!Object.values(body.pins).every(p=>typeof p==='string'&&/^\d{4}$/.test(p))))return reply(400,{error:'PIN_INVALID'});
      for(const id of Object.keys(body.pins||{})){
        const pupil=body.snapshot.slots.find((s:any)=>s.id===id);
        if(!pupil)return reply(400,{error:'PIN_INVALID'});
        if(!await limitCodeAttempts(pupil.name))return reply(429,{error:'TOO_MANY_ATTEMPTS'});
      }
      try{
        await rpc(body.pins?'cosmos_device_write_pins':'cosmos_device_write',{p_key_hash:tokenHash,p_snapshot:body.snapshot,p_expected_revision:body.revision,...(body.pins?{p_pins:body.pins}:{})});
        return reply(200,{saved:(await rpc('cosmos_device_read',{p_key_hash:tokenHash}))[0]});
      }catch(e:any){if(e.code==='PT409')return reply(409,e.message==='PIN_UNAVAILABLE'?{error:'PIN_UNAVAILABLE'}:{error:'CONFLICT',device:(await rpc('cosmos_device_read',{p_key_hash:tokenHash}))[0]});throw e;}
    }
    if(body.action==='student_login'){
      const name=String(body.name||'').trim(),pin=String(body.pin||'');
      if(!name||name.length>64||!/^\d{4}$/.test(pin))return reply(404,{error:'STUDENT_NOT_FOUND'});
      if(!await limitCodeAttempts(name))return reply(429,{error:'TOO_MANY_ATTEMPTS'});
      const student=present((await rpc('cosmos_student_login',{p_name:name,p_pin:pin}))[0]);
      return student?reply(200,{student}):reply(404,{error:'STUDENT_NOT_FOUND'});
    }
    if(body.action==='student_read'||body.action==='student_write'){
      const code=String(body.personalCode||'').toUpperCase().replace(/[\s-]/g,'');
      if(!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(code))return reply(404,{error:'STUDENT_NOT_FOUND'});
      const codeHash=await hash(code);
      if(body.action==='student_read'){
        const student=present((await rpc('cosmos_student_read',{p_code_hash:codeHash}))[0]);
        return student?reply(200,{student}):reply(404,{error:'STUDENT_NOT_FOUND'});
      }
      if(!validSnapshot({version:2,slots:[body.profile],settings:{}})||!Number.isSafeInteger(body.revision)||body.revision<1)return reply(400,{error:'SAVE_INVALID'});
      if(body.pin!==undefined&&!/^\d{4}$/.test(body.pin))return reply(400,{error:'PIN_INVALID'});
      if(body.pin!==undefined&&!await limitCodeAttempts(body.profile.name))return reply(429,{error:'TOO_MANY_ATTEMPTS'});
      try{return reply(200,{student:present((await rpc('cosmos_student_write_pin',{p_code_hash:codeHash,p_profile:body.profile,p_expected_revision:body.revision,p_pin:body.pin??null}))[0])});}
      catch(e:any){
        if(e.code==='PT404')return reply(404,{error:'STUDENT_NOT_FOUND'});
        if(e.code==='PT409')return reply(409,e.message==='PIN_UNAVAILABLE'?{error:'PIN_UNAVAILABLE'}:{error:'STUDENT_CONFLICT',student:present((await rpc('cosmos_student_read',{p_code_hash:codeHash}))[0])});
        throw e;
      }
    }
    if(body.action==='dashboard_list')return reply(200,await rpc('cosmos_dashboard_list',{p_offset:Number.isSafeInteger(body.offset)?Math.max(0,body.offset):0}));
    if(body.action==='dashboard_command'){
      if(!/^[0-9a-f-]{36}$/i.test(body.deviceId||'')||!['unlock','tutorial','delete'].includes(body.command)||typeof body.slotId!=='string')return reply(400,{error:'COMMAND_INVALID'});
      const device=(await rpc('cosmos_dashboard_device',{p_id:body.deviceId}))[0];
      if(!device)return reply(404,{error:'PROFILE_NOT_FOUND'});
      if(device.revision!==body.revision)return reply(409,{error:'DASHBOARD_CHANGED'});
      const snapshot=device.snapshot,slot=snapshot.slots.find((s:any)=>s.id===body.slotId);
      if(!slot)return reply(404,{error:'PROFILE_NOT_FOUND'});
      if(body.command==='delete'){snapshot.slots=snapshot.slots.filter((s:any)=>s.id!==body.slotId);if(snapshot.current===body.slotId)snapshot.current=null;}
      if(body.command==='tutorial')slot.meta.tuto='map';
      if(body.command==='unlock'){
        const today=typeof body.today==='string'&&/^\d{4}-\d\d-\d\d$/.test(body.today)?body.today:new Date().toISOString().slice(0,10);
        for(const [key,value] of Object.entries(slot.records) as [string,any][]){
          if(!/^\d+:\d$/.test(key))continue;
          for(const [a,d] of Object.entries(value.attempts||{}))if(d===today)delete value.attempts[a];
          if(value.B?.words===today)value.B.words='enseignant';if(value.B?.syllables===today)value.B.syllables='enseignant';
        }
      }
      try{return reply(200,{saved:(await rpc('cosmos_device_write',{p_key_hash:device.key_hash,p_snapshot:snapshot,p_expected_revision:body.revision}))[0]});}
      catch(e:any){if(e.code==='PT409')return reply(409,{error:'DASHBOARD_CHANGED'});throw e;}
    }
    return reply(400,{error:'ACTION_INVALID'});
  }catch{return reply(500,{error:'SYNC_UNAVAILABLE'});}
});
