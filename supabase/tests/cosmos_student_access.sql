-- Vérifie les vrais droits de l'API : aucun client n'accède directement aux élèves.
begin;
set local role anon;
do $$ begin
  begin perform public.cosmos_device_read(repeat('a',64)); raise exception 'Lecture anonyme autorisée'; exception when insufficient_privilege then null; end;
  begin perform public.cosmos_dashboard_list(0); raise exception 'Dashboard public'; exception when insufficient_privilege then null; end;
  begin perform count(*) from cosmos.student_devices; raise exception 'Table publique'; exception when insufficient_privilege then null; end;
  begin perform count(*) from cosmos.student_access; raise exception 'Codes publics'; exception when insufficient_privilege then null; end;
  begin perform public.cosmos_student_read(repeat('a',64)); raise exception 'Reprise directe autorisée'; exception when insufficient_privilege then null; end;
  begin perform public.cosmos_student_login('test','0042'); raise exception 'Reprise PIN directe autorisée'; exception when insufficient_privilege then null; end;
  begin perform count(*) from cosmos.student_login_limits; raise exception 'Compteurs publics'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
do $$ begin
  begin perform public.cosmos_device_read(repeat('a',64)); raise exception 'Lecture directe utilisateur autorisée'; exception when insufficient_privilege then null; end;
  begin perform public.cosmos_dashboard_list(0); raise exception 'Dashboard accessible sans code'; exception when insufficient_privilege then null; end;
  begin perform public.cosmos_device_write(repeat('a',64),'{"version":2,"slots":[],"settings":{}}',0); raise exception 'Écriture client autorisée'; exception when insufficient_privilege then null; end;
  begin perform public.cosmos_student_write(repeat('a',64),'{}',1); raise exception 'Écriture élève directe autorisée'; exception when insufficient_privilege then null; end;
  begin perform public.cosmos_student_pin(repeat('a',64),'0042'); raise exception 'Modification PIN directe autorisée'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if not has_function_privilege('service_role','public.cosmos_device_read(text)','EXECUTE') then raise exception 'Serveur sans accès'; end if;
  if exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','cosmos') and p.proname in ('cosmos_device_read','cosmos_device_write','cosmos_dashboard_list','cosmos_dashboard_device','cosmos_student_read','cosmos_student_write','new_student_code','clean_student_snapshot','track_student_profiles','enriched_snapshot','student_login_name','cosmos_student_pin','cosmos_device_write_pins','cosmos_student_write_pin','cosmos_student_login','cosmos_student_login_limit') and p.prosecdef) then raise exception 'Fonction avec privilèges implicites'; end if;
end $$;
rollback;
select 'COSMOS_STUDENT_ACCESS_OK' as resultat;
