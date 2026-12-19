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
  u record; data jsonb; n int; tested int:=0; other uuid;
begin
  for u in select p.id,p.role,p.company_id,p.department_id,a.raw_app_meta_data meta
    from public.profiles p join auth.users a on p.id=a.id
    where a.raw_app_meta_data->>'atlas_demo'='true' loop
    select id into other from public.companies where id<>u.company_id limit 1;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','app_metadata',u.meta)::text,true);
    set local role authenticated;
    data:=public.atlas_dashboard_summary(u.company_id);
    select count(*) into n from public.documents where company_id=u.company_id and
      (u.role in ('admin','supervisor') or created_by=u.id or current_department_id=u.department_id);
    if data is null or (data#>>'{stats,totalDocuments}')::int<>n or jsonb_array_length(data->'recentDocuments')<>least(n,5)
      then raise exception 'Documentos incorrectos'; end if;
    select count(*) into n from public.document_movements m join public.documents d on m.document_id=d.id
      where d.company_id=u.company_id and (u.role in ('admin','supervisor') or d.created_by=u.id
        or m.from_department_id=u.department_id or m.to_department_id=u.department_id);
    if jsonb_array_length(data->'recentMovements')<>least(n,5) then raise exception 'Actividad incorrecta'; end if;
    data:=public.atlas_warehouse_summary(u.company_id);
    select count(*) into n from public.products where company_id=u.company_id and is_active;
    if (data->>'totalProducts')::int<>n or jsonb_array_length(data->'topProducts')<>least(n,5)
      then raise exception 'Resumen incorrecto'; end if;
    data:=public.atlas_products_page(u.company_id,'{}',1,false);
    select count(*) into n from public.products where company_id=u.company_id;
    if (data->>'total')::int<>n or jsonb_array_length(data->'rows')<>least(n,25)
      then raise exception 'Productos incorrectos'; end if;
    data:=public.atlas_movements_page(u.company_id,'{}',1,false);
    select count(*) into n from public.inventory_movements where company_id=u.company_id;
    if (data->>'total')::int<>n or jsonb_array_length(data->'rows')<>least(n,25)
      then raise exception 'Movimientos incorrectos'; end if;
    if u.role='user' and ((public.atlas_movements_page(other,'{}',1,true)->>'total')::int>0
      or (public.atlas_products_page(other,'{}',1,true)->>'total')::int>0) then raise exception 'Empresa incorrecta'; end if;
    reset role;
    tested:=tested+1;
  end loop;
  if tested<8 then raise exception 'Faltan perfiles de prueba'; end if;
end $test$;
select 'ok' result;
rollback;
