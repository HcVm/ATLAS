begin;
do $guard$
begin
  if not exists(select from supabase_migrations.schema_migrations
    where version='20261218163513' and name='atlas_demo_policy_compatibility')
    then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

do $verify$
declare
  u record; other_id uuid; peer_id uuid; admin_id uuid; other_dept uuid; hr_dept uuid;
  own_ticket uuid; foreign_ticket uuid; closed_ticket uuid; cid uuid; checked uuid[]:='{}';
begin
  if exists(select from pg_proc where pronamespace='public'::regnamespace
    and proname in ('is_admin','is_ticket_closed','is_hr_admin_or_manager','generate_document_number')
    and has_function_privilege('anon',oid,'execute')) or
    has_table_privilege('authenticated','public.document_number_sequences','INSERT,UPDATE,DELETE,TRUNCATE')
    or has_table_privilege('anon','public.user_settings','SELECT,INSERT,UPDATE,DELETE')
    then raise exception 'Permisos excesivos'; end if;
  select p.id into strict admin_id from public.profiles p join auth.users a on a.id=p.id
    where a.raw_app_meta_data->>'atlas_demo'='true' and p.role='admin' limit 1;
  for u in select p.id,p.company_id,p.department_id,a.raw_app_meta_data meta from public.profiles p
    join auth.users a on a.id=p.id join public.departments d on d.id=p.department_id
    where a.raw_app_meta_data->>'atlas_demo'='true' and p.role='user' and d.name='Ventas'
  loop
    select p.id,p.department_id into strict other_id,other_dept from public.profiles p
      join auth.users a on a.id=p.id where p.company_id<>u.company_id and p.role='user'
      and a.raw_app_meta_data->>'atlas_demo'='true' limit 1;
    select p.id into strict peer_id from public.profiles p join auth.users a on a.id=p.id
      where p.company_id=u.company_id and p.id<>u.id and a.raw_app_meta_data->>'atlas_demo'='true' limit 1;
    select id into strict hr_dept from public.departments where company_id=u.company_id and name='Recursos Humanos';
    insert into public.user_settings(user_id) values(other_id),(peer_id) on conflict(user_id) do nothing;
    insert into public.hr_employee_details(id) values(other_id),(peer_id) on conflict(id) do nothing;
    own_ticket:=gen_random_uuid(); foreign_ticket:=gen_random_uuid(); closed_ticket:=gen_random_uuid();
    insert into public.support_tickets(id,ticket_number,created_by,company_id,title,description,category,priority,status)
      values(own_ticket,own_ticket::text,u.id,u.company_id,'Demo','Demo','other','low','open'),
        (closed_ticket,closed_ticket::text,u.id,u.company_id,'Demo','Demo','other','low','closed'),
        (foreign_ticket,foreign_ticket::text,other_id,(select company_id from public.profiles where id=other_id),
          'Demo','Demo','other','low','open');
    insert into public.support_comments(ticket_id,user_id,content) values(foreign_ticket,other_id,'Demo');
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','app_metadata',u.meta)::text,true);
    set local role authenticated;
    delete from public.user_settings where user_id=u.id;
    insert into public.user_settings(user_id,notifications_email,notifications_push,notifications_document_updates)
      values(u.id,false,true,false);
    insert into public.user_settings(user_id,notifications_sales) values(u.id,true)
      on conflict(user_id) do update set user_id=excluded.user_id,notifications_sales=excluded.notifications_sales;
    insert into public.user_settings(user_id,notifications_movements) values(u.id,false)
      on conflict(user_id) do update set user_id=excluded.user_id,notifications_movements=excluded.notifications_movements;
    if not exists(select from public.user_settings where user_id=u.id and notifications_sales and not notifications_movements
      and not notifications_email and notifications_push and not notifications_document_updates)
      or exists(select from public.user_settings where user_id<>u.id) then raise exception 'Preferencias incorrectas'; end if;
    begin
      update public.user_settings set security_two_factor=true where user_id=u.id;
      raise exception 'Cambio de seguridad fuera de alcance';
    exception when insufficient_privilege then null; end;
    update public.user_settings set notifications_email=false where user_id in (peer_id,other_id);
    if found then raise exception 'Actualización ajena'; end if;
    delete from public.user_settings where user_id in (peer_id,other_id);
    if found then raise exception 'Borrado ajeno'; end if;
    begin
      insert into public.user_settings(user_id) values(other_id) on conflict(user_id) do update set notifications_email=false;
      raise exception 'Alta ajena';
    exception when insufficient_privilege then null; end;
    begin
      update public.user_settings set user_id=other_id where user_id=u.id;
      raise exception 'Reasignación de preferencias';
    exception when insufficient_privilege then null; end;
    if public.is_admin(admin_id) or public.is_admin(u.id) or public.is_hr_admin_or_manager()
      or not public.is_ticket_closed(closed_ticket) or public.is_ticket_closed(own_ticket)
      or exists(select from public.support_comments where ticket_id=foreign_ticket)
      then raise exception 'Visibilidad o función incorrecta'; end if;
    perform public.generate_document_number(u.company_id,u.department_id,u.id);
    begin
      perform public.generate_document_number(u.company_id,u.department_id,other_id);
      raise exception 'Suplantación de autor';
    exception when insufficient_privilege then null; end;
    begin
      perform public.generate_document_number(u.company_id,other_dept,u.id);
      raise exception 'Departamento ajeno';
    exception when no_data_found then null; end;
    insert into public.support_comments(ticket_id,user_id,content) values(own_ticket,u.id,'Demo') returning id into cid;
    insert into public.support_attachments(ticket_id,comment_id,uploaded_by,file_name,file_url)
      values (own_ticket,cid,u.id,'demo.txt','demo.txt');
    begin
      insert into public.support_comments(ticket_id,user_id,content) values(foreign_ticket,u.id,'Demo');
      raise exception 'Comentario ajeno';
    exception when insufficient_privilege then null; end;
    begin
      insert into public.support_comments(ticket_id,user_id,content) values(closed_ticket,u.id,'Demo');
      raise exception 'Comentario en ticket cerrado';
    exception when insufficient_privilege then null; end;
    begin
      insert into public.support_attachments(ticket_id,uploaded_by,file_name,file_url)
        values(closed_ticket,u.id,'demo.txt','demo.txt');
      raise exception 'Adjunto en ticket cerrado';
    exception when insufficient_privilege then null; end;
    reset role;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true);
    set local role authenticated;
    if not public.is_admin(admin_id) or exists(select from public.user_settings where user_id=u.id)
      then raise exception 'Ámbito de preferencias del administrador incorrecto'; end if;
    reset role;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','app_metadata',u.meta)::text,true);
    update public.profiles set department_id=hr_dept where id=u.id;
    set local role authenticated;
    if not public.is_hr_admin_or_manager() or not exists(select from public.hr_employee_details where id=peer_id)
      or exists(select from public.hr_employee_details where id=other_id)
      then raise exception 'Ámbito de RR. HH. incorrecto'; end if;
    reset role;
    update public.profiles set department_id=u.department_id where id=u.id;
    checked:=array_append(checked,u.company_id);
  end loop;
  if (select count(distinct company) from unnest(checked) company)<2 then raise exception 'Faltan empresas demo'; end if;
end $verify$;
select 'ok' result;
rollback;
