-- L'identité attendue protège aussi les requêtes lancées pendant un changement de compte.
drop function public.cosmos_read_save();
drop function public.cosmos_write_save(jsonb,bigint);
create function public.cosmos_read_save(p_owner_id uuid)
returns table(snapshot jsonb,revision bigint,updated_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select s.snapshot,s.revision,s.updated_at from cosmos.saves s
  where s.owner_id=p_owner_id and p_owner_id=(select auth.uid());
$$;
create function public.cosmos_write_save(p_owner_id uuid,p_snapshot jsonb,p_expected_revision bigint)
returns table(revision bigint,updated_at timestamptz)
language plpgsql security invoker set search_path = ''
as $$
begin
  if auth.uid() is null or p_owner_id is distinct from auth.uid()
    or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
    raise exception using errcode='42501',message='COSMOS_AUTH_REQUIRED';
  end if;
  if p_snapshot is null or p_expected_revision is null or p_expected_revision<0 then
    raise exception using errcode='22023',message='COSMOS_INVALID_SAVE';
  end if;
  if p_expected_revision=0 then
    insert into cosmos.saves(owner_id,snapshot) values(p_owner_id,p_snapshot)
    on conflict(owner_id) do nothing;
  else
    update cosmos.saves s set snapshot=p_snapshot,revision=s.revision+1,updated_at=now()
    where s.owner_id=p_owner_id and s.revision=p_expected_revision;
  end if;
  if not found then
    raise exception using errcode='PT409',message='COSMOS_CONFLICT';
  end if;
  return query select s.revision,s.updated_at from cosmos.saves s where s.owner_id=p_owner_id;
end;
$$;
revoke all on function public.cosmos_read_save(uuid) from public,anon,service_role;
revoke all on function public.cosmos_write_save(uuid,jsonb,bigint) from public,anon,service_role;
grant execute on function public.cosmos_read_save(uuid) to authenticated;
grant execute on function public.cosmos_write_save(uuid,jsonb,bigint) to authenticated;
