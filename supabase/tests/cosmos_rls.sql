-- Tests réels sous les rôles du Data API ; tout est annulé à la fin.
begin;
create temporary table cosmos_test_accounts(a uuid, b uuid) on commit drop;
insert into cosmos_test_accounts values(gen_random_uuid(),gen_random_uuid());
grant select on cosmos_test_accounts to authenticated;
insert into auth.users(id,email,aud,role)
select a,'cosmos-rls-a-'||a||'@example.invalid','authenticated','authenticated' from cosmos_test_accounts
union all select b,'cosmos-rls-b-'||b||'@example.invalid','authenticated','authenticated' from cosmos_test_accounts;

set local role anon;
do $$ begin
  begin perform public.cosmos_read_save(auth.uid()); raise exception 'Anonyme a pu lire';
  exception when insufficient_privilege then null; end;
  begin perform public.cosmos_write_save(auth.uid(),'{}',0); raise exception 'Anonyme a pu écrire';
  exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',false)::text,true) from cosmos_test_accounts;
do $$ declare r bigint; begin
  if exists(select from public.cosmos_read_save(auth.uid())) then raise exception 'Sauvegarde inattendue'; end if;
  select revision into r from public.cosmos_write_save(auth.uid(),'{"version":2,"slots":[],"settings":{}}',0);
  if r<>1 then raise exception 'Première révision incorrecte'; end if;
  select revision into r from public.cosmos_write_save(auth.uid(),'{"version":2,"slots":[],"settings":{"text":"big"}}',1);
  if r<>2 then raise exception 'Deuxième révision incorrecte'; end if;
  begin perform public.cosmos_write_save(auth.uid(),'{"version":2,"slots":[],"settings":{}}',1); raise exception 'Conflit ignoré';
  exception when sqlstate 'PT409' then null; end;
  begin perform public.cosmos_write_save(auth.uid(),'{"version":2,"slots":[],"settings":{}}',0); raise exception 'Création en double autorisée';
  exception when sqlstate 'PT409' then null; end;
  begin perform public.cosmos_write_save(auth.uid(),'{"slots":[]}',2); raise exception 'Format incomplet accepté';
  exception when check_violation then null; end;
  begin delete from cosmos.saves; raise exception 'Suppression non autorisée acceptée';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','is_anonymous',false)::text,true) from cosmos_test_accounts;
do $$ declare modified integer; begin
  if exists(select from public.cosmos_read_save(auth.uid())) then raise exception 'Compte B voit le compte A'; end if;
  if exists(select from public.cosmos_read_save((select a from cosmos_test_accounts))) then raise exception 'Identité de lecture usurpée'; end if;
  begin
    perform public.cosmos_write_save((select a from cosmos_test_accounts),'{"version":2,"slots":[],"settings":{}}',0);
    raise exception 'Identité d’écriture usurpée';
  exception when insufficient_privilege then null; end;
  update cosmos.saves set snapshot='{"version":2,"slots":[],"settings":{}}' where owner_id=(select a from cosmos_test_accounts);
  get diagnostics modified=row_count;
  if modified<>0 then raise exception 'Compte B modifie le compte A'; end if;
  begin
    insert into cosmos.saves(owner_id,snapshot) select a,'{"version":2,"slots":[],"settings":{}}' from cosmos_test_accounts;
    raise exception 'Usurpation de propriétaire autorisée';
  exception when insufficient_privilege then null; end;
  perform public.cosmos_write_save(auth.uid(),'{"version":2,"slots":[],"settings":{}}',0);
  begin update cosmos.saves set owner_id=(select a from cosmos_test_accounts); raise exception 'Transfert de propriétaire autorisé';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','is_anonymous',true)::text,true) from cosmos_test_accounts;
do $$ begin
  if exists(select from public.cosmos_read_save(auth.uid())) then raise exception 'Session anonyme lit un espace enseignant'; end if;
  begin perform public.cosmos_write_save(auth.uid(),'{"version":2,"slots":[],"settings":{}}',1); raise exception 'Session anonyme écrit';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'COSMOS_RLS_OK' as resultat;
