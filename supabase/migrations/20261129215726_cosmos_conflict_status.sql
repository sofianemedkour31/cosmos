-- Un conflit applicatif renvoie HTTP 409 sans relance automatique de transaction.
create or replace function public.cosmos_write_save(p_snapshot jsonb, p_expected_revision bigint)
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
    raise exception using errcode = 'PT409', message = 'COSMOS_CONFLICT';
  end if;
  return query select s.revision, s.updated_at from cosmos.saves s where s.owner_id = auth.uid();
end;
$$;
