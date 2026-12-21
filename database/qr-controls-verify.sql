begin;
do $guard$
begin
  if not exists(select from supabase_migrations.schema_migrations
    where version='20261218163513' and name='atlas_demo_policy_compatibility')
    then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;
do $test$
declare t text; r text; k text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
  foreach r in array array['anon','authenticated'] loop
    foreach t in array array['public.document_verifications','public.suspicious_download_attempts',
      'public.quotation_validations','atlas_private.qr_windows'] loop
      if has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'Acceso directo inesperado'; end if;
    end loop;
    if has_function_privilege(r,'public.atlas_take_qr_request(text,integer)','execute')
      then raise exception 'Contador expuesto'; end if;
  end loop;
  set local role service_role;
  if not public.atlas_take_qr_request(k,2) then raise exception 'Primer uso'; end if;
  if not public.atlas_take_qr_request(k,2) then raise exception 'Segundo uso'; end if;
  if public.atlas_take_qr_request(k,2) then raise exception 'Límite incumplido'; end if;
  if public.atlas_take_qr_request('invalid',10) then raise exception 'Clave inválida'; end if;
  perform 1 from public.quotation_validations limit 1;
  reset role;
end $test$;
select 'ok' as qr_controls;
rollback;
