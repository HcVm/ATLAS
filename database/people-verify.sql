begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

do $test$
declare u record; n int; data jsonb; tested int:=0; today date:=(now() at time zone 'America/Lima')::date;
begin
  for u in select p.id,p.role,p.company_id,a.raw_app_meta_data meta from public.profiles p join auth.users a on a.id=p.id
    where a.raw_app_meta_data->>'atlas_demo'='true' loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','app_metadata',u.meta)::text,true);
    set local role authenticated;
    data:=public.atlas_hr_summary();
    select count(*) into n from public.attendance where attendance_date=today;
    if (data#>>'{days,4,present}')::int is distinct from n or jsonb_array_length(data->'days')<>5
      then raise exception 'Asistencia incorrecta'; end if;
    select count(*) into n from public.profiles;
    if (data->>'activeEmployees')::int is distinct from n then raise exception 'Panel incorrecto'; end if;
    data:=public.atlas_personnel_page(u.company_id,'',1,'all');
    select count(*) into n from public.profiles where department_id in (select id from public.departments where company_id=u.company_id);
    if (data->>'total')::int is distinct from n or jsonb_array_length(data->'rows')<>least(n,25)
      then raise exception 'Personal incorrecto'; end if;
    data:=public.atlas_users_page(u.company_id,'',1);
    if u.role::text in ('admin','support') then
      select count(*) into n from public.profiles where company_id=u.company_id;
      if (data->>'total')::int is distinct from n then raise exception 'Usuarios incorrectos'; end if;
    elsif data is not null then raise exception 'Usuarios sin permisos'; end if;
    data:=public.atlas_departments_page(u.company_id,'',1);
    if u.role::text='admin' then
      select count(*) into n from public.departments where company_id=u.company_id;
      if (data->>'total')::int is distinct from n or exists(select from jsonb_array_elements(data->'rows') r
        where (r->>'userCount')::int<>(select count(*) from public.profiles where company_id=u.company_id and department_id=(r->>'id')::uuid))
        then raise exception 'Departamentos incorrectos'; end if;
    elsif data is not null then raise exception 'Departamentos sin permisos'; end if;
    reset role;
    tested:=tested+1;
  end loop;
  if tested<8 then raise exception 'Faltan perfiles'; end if;
end $test$;
select 'ok' result;
rollback;
