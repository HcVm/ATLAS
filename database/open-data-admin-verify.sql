begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version='20261218163513' and name='atlas_demo_policy_compatibility')
    then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

do $verify$
declare actor record; sample uuid:=gen_random_uuid(); companies uuid[]:='{}'; admin_ok boolean:=false;
begin
  for actor in select p.id,p.role,p.company_id,a.raw_app_meta_data meta
    from public.profiles p join auth.users a on a.id=p.id
    where a.raw_app_meta_data->>'atlas_demo'='true'
    order by (p.role='admin') desc nulls last
  loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',actor.id,
      'role','authenticated','app_metadata',actor.meta)::text,true);
    set local role authenticated;
    if actor.role='admin' and admin_ok then reset role; continue; end if;
    begin
      insert into public.open_data_entries(
        id,codigo_acuerdo_marco,ruc_proveedor,razon_social_proveedor,ruc_entidad,razon_social_entidad,
        unidad_ejecutora,procedimiento,tipo_compra,orden_electronica,estado_orden_electronica,
        total_entregas,nro_orden_fisica,fecha_publicacion,fecha_aceptacion,acuerdo_marco,catalogo,categoria,
        nro_entrega,fecha_inicio_entrega,plazo_entrega,fecha_fin_entrega,dep_entrega,prov_entrega,dist_entrega,
        cantidad_entrega,precio_unitario,sub_total,igv_entrega,monto_total_entrega)
      values(case when actor.role='admin' then sample else gen_random_uuid() end,
        'DEMO','20000000001','Proveedor demo','20000000002','Entidad demo','Demo','Demo','Demo',
        'DEMO-'||left(gen_random_uuid()::text,8),'Demo',1,'DEMO',current_date,current_date,'Demo','Demo','Demo',
        1,current_date,1,current_date+1,'Demo','Demo','Demo',1,10,10,1.8,11.8)
      on conflict(id) do nothing;
      if actor.role is distinct from 'admin' then raise exception 'Inserción sin permiso'; end if;
      admin_ok:=true;
    exception when insufficient_privilege then
      if actor.role='admin' then raise; end if;
    end;
    if not exists(select from public.open_data_entries where id=sample)
      then raise exception 'Lectura del catálogo bloqueada'; end if;
    update public.open_data_entries set catalogo='Demo 2' where id=sample;
    if found is distinct from (actor.role='admin') then raise exception 'Edición incorrecta'; end if;
    if actor.role<>'admin' then
      delete from public.open_data_entries where id=sample;
      if found then raise exception 'Borrado sin permiso'; end if;
      companies:=array_append(companies,actor.company_id);
    end if;
    reset role;
  end loop;
  if not admin_ok or (select count(distinct c) from unnest(companies) c)<2
    then raise exception 'Faltan perfiles de prueba'; end if;
end $verify$;
select 'ok' as open_data_admin;
rollback;
