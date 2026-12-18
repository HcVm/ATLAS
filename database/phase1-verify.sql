-- Pruebas de integración en ATLASedu. Siempre revertir las operaciones de prueba.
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
  u record;
  doc uuid;
  del uuid;
  prod uuid;
  mov uuid;
  header jsonb;
  items jsonb;
  initial_series bigint;
  initial_lots bigint;
  orders int := 0;
  movements int := 0;
  before_stock numeric;
  checked int := 0;
begin
  for u in select p.id,p.company_id,p.role,d.name dept,au.raw_app_meta_data meta
    from public.profiles p join auth.users au on p.id=au.id
    join public.departments d on p.department_id=d.id
    where au.raw_app_meta_data->>'atlas_demo'='true' and p.company_id is not null
  loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','app_metadata',u.meta)::text,true);
    set local role authenticated;
    if auth.uid() is distinct from u.id or public.get_user_company() is distinct from u.company_id then
      raise exception 'Perfil incorrecto'; end if;
    perform 1 from public.anonymous_download_summary limit 1;
    perform 1 from public.attendance_stats limit 1;
    perform 1 from public.available_equipment limit 1;
    perform 1 from public.chat_conversations_with_details limit 1;
    perform 1 from public.complete_download_stats limit 1;
    perform 1 from public.open_data_view limit 1;
    perform 1 from public.products_low_stock limit 1;
    perform 1 from public.quotations_with_items limit 1;
    perform 1 from public.quotations_with_totals limit 1;
    perform 1 from public.requests_with_details limit 1;
    perform 1 from public.sales_with_items limit 1;
    perform 1 from public.sales_with_totals limit 1;
    perform 1 from public.tech_users_view limit 1;
    perform 1 from public.tracking_document_movements limit 1;
    if has_table_privilege('authenticated','public.chat_participants','insert')
      or not has_table_privilege('service_role','public.chat_participants','insert')
      or exists (select from public.chat_participants where user_id<>u.id)
      then raise exception 'Permisos incorrectos de chat'; end if;
    if u.role <> 'admin' then
      if exists(select from public.products where company_id <> u.company_id)
        or exists(select from public.inventory_movements where company_id <> u.company_id)
        or exists(select from public.sales where company_id <> u.company_id)
        or exists(select from public.quotations where company_id <> u.company_id) then
        raise exception 'Datos de otra empresa visibles'; end if;
      begin
        update public.profiles set role='admin' where id=u.id;
        if found then raise exception 'Cambio de rol permitido'; end if;
      exception when insufficient_privilege then null;
      end;
    end if;
    if u.dept='Ventas' or u.role='admin' then
      select to_jsonb(s),jsonb_agg(to_jsonb(i)) into strict header,items
        from public.sales s join public.sale_items i on i.sale_id=s.id
        where s.company_id=u.company_id group by s.id limit 1;
      doc:=gen_random_uuid();
      perform public.atlas_save_order('sale',u.company_id,header,items,doc,false,null);
      if public.atlas_save_order('sale',u.company_id,header,items,doc,false,null)->>'replay' <> 'true'
        then raise exception 'Venta duplicada'; end if;
      orders:=orders+1;
      begin
        perform public.atlas_save_order('sale',u.company_id,header,items,doc,true,'2000-01-01'::timestamptz);
        raise exception 'Se aceptó una versión obsoleta';
      exception when raise_exception then
        if sqlerrm not like 'El registro cambió%' then raise; end if;
      end;
      select id into strict del from public.deliveries where sale_id=doc;
      perform public.atlas_move_delivery(del,doc,'pending','signed_guide');
      perform public.atlas_move_delivery(del,doc,'pending','signed_guide');
      if (select count(*) from public.collection_tracking where delivery_id=del)<>1
        or (select count(*) from public.delivery_status_history where delivery_id=del)<>1
        then raise exception 'Firma incorrecta'; end if;
      select to_jsonb(q),jsonb_agg(to_jsonb(i)) into strict header,items
        from public.quotations q join public.quotation_items i on i.quotation_id=q.id
        where q.company_id=u.company_id group by q.id limit 1;
      doc:=gen_random_uuid();
      perform public.atlas_save_order('quotation',u.company_id,header,items,doc,false,null);
      if (select count(*) from public.quotation_items where quotation_id=doc)<>jsonb_array_length(items)
        then raise exception 'Líneas de cotización incorrectas'; end if;
    end if;
    if u.dept='Almacén' or u.role='admin' then
      select id,current_stock into strict prod,before_stock from public.products
        where company_id=u.company_id and current_stock>0 order by id limit 1;
      movements:=movements+1;
      select count(*) into initial_series from public.product_serials where product_id=prod;
      select count(*) into initial_lots from public.product_lots where product_id=prod;
      mov:=gen_random_uuid();
      header:=jsonb_build_object('movement_type','entrada','quantity',2,'entry_price',10,'total_amount',20,'product_id',prod);
      perform public.atlas_record_movement(mov,u.company_id,header);
      perform public.atlas_record_movement(mov,u.company_id,header);
      if (select count(*) from public.product_serials where product_id=prod)<>initial_series+2
        or (select count(*) from public.product_lots where product_id=prod)<>initial_lots+1
        then raise exception 'Lotes o series incorrectos'; end if;
      if (select current_stock from public.products where id=prod)<>before_stock+2
        then raise exception 'Saldo incorrecto'; end if;
      begin
        perform public.atlas_record_movement(gen_random_uuid(),u.company_id,
          jsonb_build_object('movement_type','salida','quantity',before_stock+3,'product_id',prod));
        raise exception 'Salida sin saldo aceptada';
      exception when raise_exception then
        if sqlerrm not like 'Stock insuficiente%' then raise; end if;
      end;
    end if;
    reset role;
    checked:=checked+1;
  end loop;
  if checked<8 or orders<4 or movements<4 then raise exception 'Faltan perfiles de prueba'; end if;
end $test$;
select 'ok' result;
rollback;
