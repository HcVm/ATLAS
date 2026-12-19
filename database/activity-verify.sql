begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

do $test$
declare u record; n int; data jsonb; tested int:=0;
begin
  if has_function_privilege('authenticated','public.atlas_chat_inbox(uuid)','execute')
    or has_function_privilege('anon','public.atlas_chat_inbox(uuid)','execute')
    or not has_function_privilege('service_role','public.atlas_chat_inbox(uuid)','execute')
    then raise exception 'Privilegios de chat incorrectos'; end if;
  for u in select p.id,p.role,p.department_id,p.company_id,a.raw_app_meta_data meta from public.profiles p
    join auth.users a on a.id=p.id where a.raw_app_meta_data->>'atlas_demo'='true' loop
    set local role service_role;
    data:=public.atlas_chat_inbox(u.id);
    select count(*) into n from public.chat_participants p where p.user_id=u.id and p.is_active and not exists(
      select from public.chat_conversation_deletions d where d.user_id=u.id and d.conversation_id=p.conversation_id);
    if jsonb_array_length(data)<>n then raise exception 'Chat incorrecto'; end if;
    reset role;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','app_metadata',u.meta)::text,true);
    set local role authenticated;
    data:=public.atlas_notification_page(u.company_id,'all',1);
    select count(*) into n from public.notifications where user_id=u.id and company_id=u.company_id and not read;
    if (data#>>'{counts,unread}')::int<>n then raise exception 'Avisos incorrectos'; end if;
    data:=public.atlas_documents_page(u.company_id,2026,'{}',1,10);
    select count(*) into n from public.documents d where d.company_id=u.company_id and extract(year from d.created_at)=2026
      and (u.role='admin' or u.department_id is null or d.created_by=u.id or d.current_department_id=u.department_id
      or exists(select from public.document_movements m where m.document_id=d.id and u.department_id in (m.to_department_id,m.from_department_id)));
    if (data->>'total')::int<>n then raise exception 'Documentos incorrectos'; end if;
    data:=public.atlas_attendance_batch(u.company_id,'2026-01-01','2026-12-31',0);
    select count(*) into n from public.attendance where company_id=u.company_id and attendance_date between '2026-01-01' and '2026-12-31';
    if jsonb_array_length(data)<>least(500,n) then raise exception 'Asistencia incorrecta'; end if;
    reset role;
    tested:=tested+1;
  end loop;
  if tested<8 then raise exception 'Faltan perfiles'; end if;
end $test$;
select 'ok' result;
rollback;
