-- Simulación con perfiles ficticios. Ejecutar el archivo completo.
begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

do $test$
declare
  sender uuid; receiver uuid; outsider uuid; co uuid; conv uuid := gen_random_uuid();
  actor uuid; claims jsonb; visible int;
begin
  select p.id,p.company_id into strict sender,co from profiles p join auth.users u on u.id=p.id
    where u.raw_app_meta_data->>'atlas_demo'='true' and p.role='user' limit 1;
  select p.id into strict receiver from profiles p join auth.users u on u.id=p.id
    where u.raw_app_meta_data->>'atlas_demo'='true' and p.role='user' and p.company_id=co and p.id<>sender limit 1;
  select p.id into strict outsider from profiles p join auth.users u on u.id=p.id
    where u.raw_app_meta_data->>'atlas_demo'='true' and p.role='user' and p.company_id<>co limit 1;
  update profiles set role='supervisor' where id=receiver;
  insert into chat_conversations(id,created_by,company_id,is_group) values(conv,sender,co,false);
  insert into chat_participants(conversation_id,user_id,is_active) values(conv,sender,true),(conv,receiver,true);
  foreach actor in array array[sender,receiver,outsider] loop
    select raw_app_meta_data into strict claims from auth.users where id=actor;
    if actor=receiver then claims:=claims||'{"role":"supervisor"}'::jsonb; end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','app_metadata',claims)::text,true);
    set local role authenticated;
    if actor=sender then
      insert into chat_messages(conversation_id,sender_id,content,message_type) values(conv,actor,'Prueba de lectura','text');
    end if;
    select count(*) into visible from chat_messages where conversation_id=conv;
    if visible <> (case when actor=outsider then 0 else 1 end) then raise exception 'Acceso al chat incorrecto'; end if;
    if actor=receiver and (public.is_admin(actor) or not exists(select from sales where company_id=co)
      or exists(select from products where company_id<>co)) then raise exception 'Permisos de supervisor incorrectos'; end if;
    reset role;
  end loop;
end $test$;
select 'ok' result;
rollback;
