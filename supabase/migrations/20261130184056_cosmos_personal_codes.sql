-- Un code donne accès à un seul élève, sans compte Auth ni accès aux autres élèves.
create table cosmos.student_access (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references cosmos.student_devices(id) on delete cascade,
  local_id text not null,
  access_code text not null unique check(access_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$'),
  access_hash text generated always as (encode(extensions.digest(access_code,'sha256'),'hex')) stored unique,
  revision bigint not null default 1 check(revision>0),
  deleted boolean not null default false,
  unique(device_id,local_id)
);
alter table cosmos.student_access enable row level security;
revoke all on cosmos.student_access from public,anon,authenticated;
grant select,insert,update,delete on cosmos.student_access to service_role;
create policy cosmos_server_only on cosmos.student_access for all to service_role using(true) with check(true);

create function cosmos.new_student_code() returns text language plpgsql volatile security invoker set search_path='' as $$
declare bytes bytea:=extensions.gen_random_bytes(12); code text:=''; i integer;
begin
  for i in 0..11 loop code:=code||substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ',(get_byte(bytes,i)&31)+1,1); end loop;
  return code;
end; $$;

-- Attribution aux profils existants : leur sauvegarde et leurs résultats ne sont pas modifiés.
insert into cosmos.student_access(device_id,local_id,access_code)
select d.id,s->>'id',cosmos.new_student_code() from cosmos.student_devices d cross join lateral jsonb_array_elements(d.snapshot->'slots') s;

create function cosmos.clean_student_snapshot() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  -- Un nouvel appareil conserve TOUS ses profils : aucune association n'existe encore.
  if tg_op='INSERT' then
    new.snapshot:=jsonb_set(new.snapshot,'{slots}',coalesce((select jsonb_agg(s-'_student'-'_remote' order by ord)
      from jsonb_array_elements(new.snapshot->'slots') with ordinality a(s,ord)), '[]'::jsonb));
    return new;
  end if;
  -- Sur un appareil connu, seule une suppression explicite antérieure est définitive.
  new.snapshot:=jsonb_set(new.snapshot,'{slots}',coalesce((select jsonb_agg(s-'_student'-'_remote' order by ord)
    from jsonb_array_elements(new.snapshot->'slots') with ordinality a(s,ord)
    where not exists(select 1 from cosmos.student_access c where c.device_id=new.id and c.local_id=s->>'id' and c.deleted=true)), '[]'::jsonb));
  return new;
end; $$;
create function cosmos.track_student_profiles() returns trigger language plpgsql security invoker set search_path='' as $$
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
  return null;
end; $$;
create trigger cosmos_clean_students before insert or update of snapshot on cosmos.student_devices for each row execute function cosmos.clean_student_snapshot();
create trigger cosmos_track_students after insert or update of snapshot on cosmos.student_devices for each row execute function cosmos.track_student_profiles();

create function cosmos.enriched_snapshot(p_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_set(d.snapshot,'{slots}',coalesce((select jsonb_agg(s||jsonb_build_object('_student',jsonb_build_object(
    'id',c.id,'code',c.access_code,'revision',c.revision,'homeDeviceId',c.device_id,'remote',false)) order by ord)
    from jsonb_array_elements(d.snapshot->'slots') with ordinality a(s,ord)
    join cosmos.student_access c on c.device_id=d.id and c.local_id=s->>'id' and not c.deleted),'[]'::jsonb))
  from cosmos.student_devices d where d.id=p_id;
$$;
create or replace function public.cosmos_device_read(p_key_hash text)
returns table(id uuid,snapshot jsonb,revision bigint,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$
select d.id,cosmos.enriched_snapshot(d.id),d.revision,d.updated_at from cosmos.student_devices d where d.key_hash=p_key_hash; $$;
create or replace function public.cosmos_dashboard_list(p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object('devices',coalesce((select jsonb_agg(x) from
 (select d.id,cosmos.enriched_snapshot(d.id) as snapshot,d.revision,d.updated_at from cosmos.student_devices d order by d.created_at,d.id limit 100 offset greatest(0,least(p_offset,10000)))x),'[]'::jsonb),
 'total',(select count(*) from cosmos.student_devices)); $$;
create or replace function public.cosmos_dashboard_device(p_id uuid)
returns table(id uuid,key_hash text,snapshot jsonb,revision bigint,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$
select d.id,d.key_hash,cosmos.enriched_snapshot(d.id),d.revision,d.updated_at from cosmos.student_devices d where d.id=p_id; $$;

create function public.cosmos_student_read(p_code_hash text)
returns table(student_id uuid,home_device_id uuid,home_key_hash text,profile jsonb,revision bigint,access_code text)
language sql stable security invoker set search_path='' as $$
select c.id,c.device_id,d.key_hash,s,c.revision,c.access_code from cosmos.student_access c
join cosmos.student_devices d on d.id=c.device_id cross join lateral jsonb_array_elements(d.snapshot->'slots') s
where c.access_hash=p_code_hash and not c.deleted and s->>'id'=c.local_id; $$;

create function public.cosmos_student_write(p_code_hash text,p_profile jsonb,p_expected_revision bigint)
returns table(student_id uuid,home_device_id uuid,home_key_hash text,profile jsonb,revision bigint,access_code text)
language plpgsql security invoker set search_path='' as $$
declare c cosmos.student_access; d cosmos.student_devices; payload jsonb; previous jsonb;
begin
  select * into c from cosmos.student_access where access_hash=p_code_hash and not deleted;
  if not found then raise exception using errcode='PT404',message='STUDENT_NOT_FOUND'; end if;
  -- Même ordre de verrouillage que les sauvegardes de l'appareil et les actions enseignant.
  select * into d from cosmos.student_devices where id=c.device_id for update;
  select * into c from cosmos.student_access where access_hash=p_code_hash for update;
  if c.deleted then raise exception using errcode='PT404',message='STUDENT_NOT_FOUND'; end if;
  payload:=jsonb_set(p_profile-'_student'-'_remote','{id}',to_jsonb(c.local_id));
  select value into previous from jsonb_array_elements(d.snapshot->'slots') where value->>'id'=c.local_id;
  if previous is null then raise exception using errcode='PT404',message='STUDENT_NOT_FOUND'; end if;
  if payload is distinct from previous then
    if c.revision<>p_expected_revision then raise exception using errcode='PT409',message='STUDENT_CONFLICT'; end if;
    update cosmos.student_devices set snapshot=jsonb_set(d.snapshot,'{slots}',
      (select jsonb_agg(case when s->>'id'=c.local_id then payload else s end order by ord) from jsonb_array_elements(d.snapshot->'slots') with ordinality a(s,ord))),
      revision=d.revision+1,updated_at=now() where id=d.id;
  end if;
  return query select * from public.cosmos_student_read(p_code_hash);
end; $$;

revoke all on function cosmos.new_student_code(),cosmos.clean_student_snapshot(),cosmos.track_student_profiles(),cosmos.enriched_snapshot(uuid) from public,anon,authenticated;
grant execute on function cosmos.new_student_code(),cosmos.clean_student_snapshot(),cosmos.track_student_profiles(),cosmos.enriched_snapshot(uuid) to service_role;
revoke all on function public.cosmos_student_read(text),public.cosmos_student_write(text,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.cosmos_student_read(text),public.cosmos_student_write(text,jsonb,bigint) to service_role;
