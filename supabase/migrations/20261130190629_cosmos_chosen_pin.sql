-- Le code choisi est associé au nom ; l'ancien jeton long reste interne et compatible.
alter table cosmos.student_access add column chosen_pin text check(chosen_pin ~ '^[0-9]{4}$');
alter table cosmos.student_access add column login_name text;
create unique index cosmos_student_name_pin on cosmos.student_access(login_name,chosen_pin) where not deleted and chosen_pin is not null;

create function cosmos.student_login_name(p_name text) returns text language sql immutable security invoker set search_path='' as $$
select lower(regexp_replace(trim(p_name),'\s+',' ','g')); $$;

create or replace function cosmos.track_student_profiles() returns trigger language plpgsql security invoker set search_path='' as $$
declare s jsonb; previous jsonb;
begin
 for s in select value from jsonb_array_elements(new.snapshot->'slots') loop
  previous:=null;
  if tg_op='UPDATE' then select value-'_student'-'_remote' into previous from jsonb_array_elements(old.snapshot->'slots') where value->>'id'=s->>'id'; end if;
  insert into cosmos.student_access(device_id,local_id,access_code) values(new.id,s->>'id',cosmos.new_student_code())
   on conflict(device_id,local_id) do update set revision=cosmos.student_access.revision+1
   where not cosmos.student_access.deleted and previous is distinct from s;
 end loop;
 update cosmos.student_access c set deleted=true,revision=c.revision+1 where c.device_id=new.id and not c.deleted
  and not exists(select 1 from jsonb_array_elements(new.snapshot->'slots') v where v->>'id'=c.local_id);
 update cosmos.student_access c set login_name=cosmos.student_login_name(v->>'name') from jsonb_array_elements(new.snapshot->'slots') v
  where c.device_id=new.id and not c.deleted and c.chosen_pin is not null and c.local_id=v->>'id';
 return null;
exception when unique_violation then raise exception using errcode='PT409',message='PIN_UNAVAILABLE';
end; $$;

create or replace function cosmos.enriched_snapshot(p_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_set(d.snapshot,'{slots}',coalesce((select jsonb_agg(s||jsonb_build_object('_student',jsonb_build_object(
 'id',c.id,'code',c.access_code,'pin',c.chosen_pin,'revision',c.revision,'homeDeviceId',c.device_id,'remote',false)) order by ord)
 from jsonb_array_elements(d.snapshot->'slots') with ordinality a(s,ord)
 join cosmos.student_access c on c.device_id=d.id and c.local_id=s->>'id' and not c.deleted),'[]'::jsonb))
from cosmos.student_devices d where d.id=p_id; $$;

create or replace function public.cosmos_student_read(p_code_hash text)
returns table(student_id uuid,home_device_id uuid,home_key_hash text,profile jsonb,revision bigint,access_code text)
language sql stable security invoker set search_path='' as $$
select c.id,c.device_id,d.key_hash,s||jsonb_build_object('_student',jsonb_build_object('pin',c.chosen_pin)),c.revision,c.access_code
from cosmos.student_access c join cosmos.student_devices d on d.id=c.device_id
cross join lateral jsonb_array_elements(d.snapshot->'slots') s
where c.access_hash=p_code_hash and not c.deleted and s->>'id'=c.local_id; $$;

create function public.cosmos_student_pin(p_code_hash text,p_pin text) returns void
language plpgsql security invoker set search_path='' as $$
declare c cosmos.student_access; pupil_name text;
begin
 if p_pin is null or p_pin !~ '^[0-9]{4}$' then raise exception using errcode='PT400',message='PIN_INVALID'; end if;
 select * into c from cosmos.student_access where access_hash=p_code_hash and not deleted;
 if not found then raise exception using errcode='PT404',message='STUDENT_NOT_FOUND'; end if;
 perform 1 from cosmos.student_devices where id=c.device_id for update;
 select * into c from cosmos.student_access where access_hash=p_code_hash for update;
 if c.deleted then raise exception using errcode='PT404',message='STUDENT_NOT_FOUND'; end if;
 select cosmos.student_login_name(s->>'name') into pupil_name from cosmos.student_devices d
 cross join lateral jsonb_array_elements(d.snapshot->'slots') s where d.id=c.device_id and s->>'id'=c.local_id;
 if pupil_name is null or pupil_name='' then raise exception using errcode='PT400',message='NAME_INVALID'; end if;
 if c.chosen_pin is distinct from p_pin or c.login_name is distinct from pupil_name then
  update cosmos.student_access set chosen_pin=p_pin,login_name=pupil_name,revision=revision+1 where id=c.id;
  update cosmos.student_devices set revision=revision+1,updated_at=now() where id=c.device_id;
 end if;
exception when unique_violation then raise exception using errcode='PT409',message='PIN_UNAVAILABLE';
end; $$;

-- Sauvegarde et attribution atomiques : un refus de code ne crée pas de doublon.
create function public.cosmos_device_write_pins(p_key_hash text,p_snapshot jsonb,p_expected_revision bigint,p_pins jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare entry record; code_hash text;
begin
 perform public.cosmos_device_write(p_key_hash,p_snapshot,p_expected_revision);
 if jsonb_typeof(p_pins)<>'object' then raise exception using errcode='PT400',message='PIN_INVALID'; end if;
 for entry in select * from jsonb_each_text(p_pins) loop
  select c.access_hash into code_hash from cosmos.student_access c join cosmos.student_devices d on d.id=c.device_id
   where d.key_hash=p_key_hash and c.local_id=entry.key and not c.deleted;
  if code_hash is null then raise exception using errcode='PT404',message='STUDENT_NOT_FOUND'; end if;
  perform public.cosmos_student_pin(code_hash,entry.value);
 end loop;
end; $$;

create function public.cosmos_student_write_pin(p_code_hash text,p_profile jsonb,p_expected_revision bigint,p_pin text default null)
returns table(student_id uuid,home_device_id uuid,home_key_hash text,profile jsonb,revision bigint,access_code text)
language plpgsql security invoker set search_path='' as $$
begin
 perform public.cosmos_student_write(p_code_hash,p_profile,p_expected_revision);
 if p_pin is not null then perform public.cosmos_student_pin(p_code_hash,p_pin); end if;
 return query select * from public.cosmos_student_read(p_code_hash);
end; $$;

create function public.cosmos_student_login(p_name text,p_pin text)
returns table(student_id uuid,home_device_id uuid,home_key_hash text,profile jsonb,revision bigint,access_code text)
language sql stable security invoker set search_path='' as $$
select r.* from cosmos.student_access c cross join lateral public.cosmos_student_read(c.access_hash) r
where c.login_name=cosmos.student_login_name(p_name) and c.chosen_pin=p_pin and not c.deleted; $$;

-- Limites serveur partagées entre instances Edge ; aucun nom/IP en clair dans ce compteur.
create table cosmos.student_login_limits(bucket text primary key,attempts integer not null,started_at timestamptz not null default now());
alter table cosmos.student_login_limits enable row level security;
revoke all on cosmos.student_login_limits from public,anon,authenticated;
grant select,insert,update,delete on cosmos.student_login_limits to service_role;
create policy cosmos_server_only on cosmos.student_login_limits for all to service_role using(true) with check(true);
create function public.cosmos_student_login_limit(p_bucket text,p_limit integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 insert into cosmos.student_login_limits as l(bucket,attempts) values(p_bucket,1)
 on conflict(bucket) do update set attempts=case when l.started_at<now()-interval '15 minutes' then 1 else l.attempts+1 end,
 started_at=case when l.started_at<now()-interval '15 minutes' then now() else l.started_at end returning attempts into n;
 return n<=p_limit;
end; $$;

revoke all on function cosmos.student_login_name(text),public.cosmos_student_pin(text,text),public.cosmos_device_write_pins(text,jsonb,bigint,jsonb),public.cosmos_student_write_pin(text,jsonb,bigint,text),public.cosmos_student_login(text,text),public.cosmos_student_login_limit(text,integer) from public,anon,authenticated;
grant execute on function cosmos.student_login_name(text),public.cosmos_student_pin(text,text),public.cosmos_device_write_pins(text,jsonb,bigint,jsonb),public.cosmos_student_write_pin(text,jsonb,bigint,text),public.cosmos_student_login(text,text),public.cosmos_student_login_limit(text,integer) to service_role;
