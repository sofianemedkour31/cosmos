-- Un espace Cosmos par compte enseignant. Les tables existantes restent inchangées.
create schema cosmos;
revoke all on schema cosmos from public, anon;
grant usage on schema cosmos to authenticated;

create table cosmos.saves (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  snapshot jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  constraint valid_snapshot check (
    jsonb_typeof(snapshot) = 'object'
    and snapshot ?& array['version','slots','settings']
    and snapshot->'version' = '2'::jsonb
    and jsonb_typeof(snapshot->'slots') = 'array'
    and jsonb_array_length(snapshot->'slots') <= 200
    and jsonb_typeof(snapshot->'settings') = 'object'
    and octet_length(snapshot::text) <= 2097152
  )
);
alter table cosmos.saves enable row level security;
revoke all on cosmos.saves from public, anon, authenticated, service_role;
grant select, insert, update on cosmos.saves to authenticated;

create policy cosmos_read_own on cosmos.saves for select to authenticated
using (owner_id = (select auth.uid()) and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false));
create policy cosmos_insert_own on cosmos.saves for insert to authenticated
with check (owner_id = (select auth.uid()) and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false));
create policy cosmos_update_own on cosmos.saves for update to authenticated
using (owner_id = (select auth.uid()) and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false))
with check (owner_id = (select auth.uid()) and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false));

-- Deux points d'entrée dans l'API existante évitent d'élargir les schémas exposés.
-- SECURITY INVOKER conserve les contrôles RLS du compte connecté.
create function public.cosmos_read_save()
returns table(snapshot jsonb, revision bigint, updated_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select s.snapshot, s.revision, s.updated_at
  from cosmos.saves s where s.owner_id = (select auth.uid());
$$;

create function public.cosmos_write_save(p_snapshot jsonb, p_expected_revision bigint)
returns table(revision bigint, updated_at timestamptz)
language plpgsql security invoker set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception using errcode = '42501', message = 'COSMOS_AUTH_REQUIRED';
  end if;
  if p_snapshot is null or p_expected_revision is null or p_expected_revision < 0 then
    raise exception using errcode = '22023', message = 'COSMOS_INVALID_SAVE';
  end if;
  if p_expected_revision = 0 then
    insert into cosmos.saves(owner_id, snapshot) values (auth.uid(), p_snapshot)
    on conflict (owner_id) do nothing;
  else
    update cosmos.saves s set snapshot = p_snapshot, revision = s.revision + 1, updated_at = now()
    where s.owner_id = auth.uid() and s.revision = p_expected_revision;
  end if;
  if not found then
    raise exception using errcode = '40001', message = 'COSMOS_CONFLICT';
  end if;
  return query select s.revision, s.updated_at from cosmos.saves s where s.owner_id = auth.uid();
end;
$$;

revoke all on function public.cosmos_read_save() from public, anon, service_role;
revoke all on function public.cosmos_write_save(jsonb, bigint) from public, anon, service_role;
grant execute on function public.cosmos_read_save() to authenticated;
grant execute on function public.cosmos_write_save(jsonb, bigint) to authenticated;
