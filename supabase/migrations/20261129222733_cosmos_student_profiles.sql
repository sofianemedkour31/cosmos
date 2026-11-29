-- Profils sans compte Auth : accès des appareils par jeton privé, via l'Edge Function.
create table cosmos.student_devices (
  id uuid primary key default gen_random_uuid(),
  key_hash text unique not null check(key_hash ~ '^[0-9a-f]{64}$'),
  snapshot jsonb not null,
  revision bigint not null default 1 check(revision>0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_student_snapshot check (
    jsonb_typeof(snapshot)='object' and snapshot ?& array['version','slots','settings']
    and snapshot->'version'='2'::jsonb and jsonb_typeof(snapshot->'slots')='array'
    and jsonb_array_length(snapshot->'slots')<=200 and jsonb_typeof(snapshot->'settings')='object'
    and octet_length(snapshot::text)<=2097152
  )
);
alter table cosmos.student_devices enable row level security;
revoke all on cosmos.student_devices from public,anon,authenticated;
grant usage on schema cosmos to service_role;
grant select,insert,update,delete on cosmos.student_devices to service_role;
create policy cosmos_server_only on cosmos.student_devices for all to service_role using(true) with check(true);

create function public.cosmos_device_read(p_key_hash text)
returns table(id uuid,snapshot jsonb,revision bigint,updated_at timestamptz)
language sql stable security invoker set search_path=''
as $$ select d.id,d.snapshot,d.revision,d.updated_at from cosmos.student_devices d where d.key_hash=p_key_hash; $$;

create function public.cosmos_device_write(p_key_hash text,p_snapshot jsonb,p_expected_revision bigint)
returns table(id uuid,revision bigint,updated_at timestamptz)
language plpgsql security invoker set search_path=''
as $$
begin
  if p_expected_revision is null or p_expected_revision<0 or p_snapshot is null or p_key_hash is null then
    raise exception using errcode='PT400',message='COSMOS_INVALID_SAVE';
  end if;
  if p_expected_revision=0 then
    insert into cosmos.student_devices(key_hash,snapshot) values(p_key_hash,p_snapshot) on conflict(key_hash) do nothing;
  else
    update cosmos.student_devices d set snapshot=p_snapshot,revision=d.revision+1,updated_at=now()
    where d.key_hash=p_key_hash and d.revision=p_expected_revision;
  end if;
  if not found then raise exception using errcode='PT409',message='COSMOS_CONFLICT'; end if;
  return query select d.id,d.revision,d.updated_at from cosmos.student_devices d where d.key_hash=p_key_hash;
end;
$$;

create function public.cosmos_dashboard_list(p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path=''
as $$ select jsonb_build_object('devices',coalesce((select jsonb_agg(x) from
  (select id,snapshot,revision,updated_at from cosmos.student_devices order by created_at,id limit 100 offset greatest(0,least(p_offset,10000)))x),'[]'::jsonb),
  'total',(select count(*) from cosmos.student_devices)); $$;

create function public.cosmos_dashboard_device(p_id uuid)
returns table(id uuid,key_hash text,snapshot jsonb,revision bigint,updated_at timestamptz)
language sql stable security invoker set search_path=''
as $$ select d.id,d.key_hash,d.snapshot,d.revision,d.updated_at from cosmos.student_devices d where d.id=p_id; $$;

revoke all on function public.cosmos_device_read(text) from public,anon,authenticated;
revoke all on function public.cosmos_device_write(text,jsonb,bigint) from public,anon,authenticated;
revoke all on function public.cosmos_dashboard_list(integer) from public,anon,authenticated;
revoke all on function public.cosmos_dashboard_device(uuid) from public,anon,authenticated;
grant execute on function public.cosmos_device_read(text) to service_role;
grant execute on function public.cosmos_device_write(text,jsonb,bigint) to service_role;
grant execute on function public.cosmos_dashboard_list(integer) to service_role;
grant execute on function public.cosmos_dashboard_device(uuid) to service_role;
