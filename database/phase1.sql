-- Aplicar primero en una copia con las políticas y disparadores reales.
begin;
set local lock_timeout = '5s';

-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

create unique index if not exists atlas_sale_number_uq on public.sales(company_id, sale_number)
  where sale_number is not null and sale_number <> '';
create unique index if not exists atlas_quotation_number_uq on public.quotations(company_id, quotation_number)
  where quotation_number is not null and quotation_number <> '';
create unique index if not exists atlas_collection_delivery_uq on public.collection_tracking(delivery_id);

create or replace function public.atlas_move_delivery(p_id uuid, p_sale uuid, p_previous text, p_next text)
returns void language plpgsql security invoker set search_path = pg_catalog, public
set timezone = 'America/Lima' as $$
declare
  d public.deliveries;
  actor uuid := auth.uid();
begin
  if actor is null or p_next is null or p_next not in ('pending','preparing','shipped','delivered','signed_guide') then
    raise exception 'Transición no válida';
  end if;
  select * into strict d from public.deliveries where id = p_id and sale_id = p_sale for update;
  if d.delivery_status is distinct from p_next then
    if d.delivery_status is distinct from p_previous or d.delivery_status in ('signed_guide','cancelled') then
      raise exception 'La entrega cambió. Actualiza el tablero';
    end if;
    update public.deliveries set delivery_status = p_next, updated_at = now(),
      actual_delivery_date = case when p_next in ('delivered','signed_guide')
        then coalesce(actual_delivery_date, (now() at time zone 'America/Lima')::date)
        else actual_delivery_date end
      where id = p_id;
    if not found then raise exception 'No se pudo actualizar la entrega'; end if;
    insert into public.delivery_status_history(delivery_id, previous_status, new_status, changed_at, changed_by)
      values (p_id, d.delivery_status, p_next, now(), actor);
  end if;
  if p_next = 'signed_guide' then
    insert into public.collection_tracking(delivery_id,sale_id,collection_status,days_in_current_status,status_start_date,green_days,yellow_days)
      values (p_id,p_sale,'pendiente',0,now(),10,5) on conflict (delivery_id) do nothing;
    if not exists (select from public.collection_tracking where delivery_id = p_id and sale_id = p_sale) then
      raise exception 'No se pudo confirmar la cobranza';
    end if;
  end if;
end $$;

create or replace function public.atlas_record_movement(p_id uuid, p_company uuid, p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
set timezone = 'America/Lima' as $$
declare
  actor uuid := auth.uid();
  m public.inventory_movements := jsonb_populate_record(null::public.inventory_movements, p_data);
  product public.products;
  balance public.products.current_stock%type;
  lot_id_created uuid;
  lot_code text;
begin
  if actor is null or m.quantity is null or m.quantity <= 0 or m.quantity <> trunc(m.quantity)
    or m.movement_type is null or m.movement_type not in ('entrada','salida','ajuste') then
    raise exception 'Movimiento no válido';
  end if;
  select * into strict product from public.products where id = m.product_id and company_id = p_company for update;
  if exists (select from public.inventory_movements where id = p_id and created_by = actor and company_id = p_company
      and product_id = m.product_id and quantity = m.quantity and movement_type = m.movement_type) then
    return jsonb_build_object('id', p_id);
  end if;
  balance := case m.movement_type
    when 'entrada' then coalesce(product.current_stock,0) + m.quantity
    when 'salida' then coalesce(product.current_stock,0) - m.quantity
    else m.quantity end;
  if balance < 0 then raise exception 'Stock insuficiente. Actualiza las existencias'; end if;
  insert into public.inventory_movements(id, company_id, created_by, movement_date, product_id, movement_type,
    quantity, entry_price, exit_price, total_amount, purchase_order_number, destination_entity_name,
    destination_department_id, destination_address, supplier, reason, notes)
    values (p_id,p_company,actor,now(),product.id,m.movement_type,m.quantity,m.entry_price,m.exit_price,
      m.total_amount,m.purchase_order_number,m.destination_entity_name,m.destination_department_id,
      m.destination_address,m.supplier,m.reason,m.notes);
  update public.products set current_stock = balance where id = product.id and company_id = p_company;
  if not found then raise exception 'No se pudo actualizar el stock'; end if;
  if m.movement_type = 'entrada' then
    lot_code := public.generate_lot_number(p_product_code => product.code, p_date => (now() at time zone 'America/Lima')::date);
    insert into public.product_lots(lot_number,product_id,product_code,product_name,quantity,status,company_id,created_by,generated_date,ingress_date)
      values (lot_code,product.id,product.code,product.name,m.quantity,'in_inventory',p_company,actor,now(),now())
      returning id into strict lot_id_created;
    insert into public.product_serials(serial_number,lot_id,product_id,product_code,product_name,status,company_id,created_by)
      select lot_code || '-' || n,lot_id_created,product.id,product.code,product.name,'in_inventory',p_company,actor
      from generate_series(1,m.quantity::int) n;
  end if;
  return jsonb_build_object('id',p_id);
end $$;

create or replace function public.atlas_save_order(p_kind text, p_company uuid, p_header jsonb, p_items jsonb,
  p_id uuid, p_edit boolean, p_version timestamptz)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
set timezone = 'America/Lima' as $$
declare
  actor uuid := auth.uid();
  company public.companies;
  s public.sales;
  q public.quotations;
  prefix text;
  serial text;
  doc_number text;
  line_count int := jsonb_array_length(p_items);
  inserted_count int;
begin
  if actor is null or p_id is null or p_kind is null or p_kind not in ('sale','quotation')
    or p_edit is null or coalesce(line_count,0) = 0 then
    raise exception 'Datos del documento incompletos';
  end if;
  select * into strict company from public.companies where id = p_company;
  if not p_edit then
    prefix := (case when p_kind = 'sale' then 'VEN-' else 'COT-' end)
      || to_char(now() at time zone 'America/Lima','YYYY') || '-' || coalesce(nullif(company.code,''),'GEN') || '-';
    perform pg_advisory_xact_lock(hashtextextended(p_company::text || prefix,0));
  end if;
  if p_kind = 'sale' then
    s := jsonb_populate_record(null::public.sales,p_header);
    if p_edit then
      update public.sales set
        entity_id = s.entity_id,
        entity_name = s.entity_name,
        entity_ruc = s.entity_ruc,
        observations = s.observations,
        entity_executing_unit = s.entity_executing_unit,
        quotation_code = s.quotation_code,
        exp_siaf = s.exp_siaf,
        ocam = s.ocam,
        physical_order = s.physical_order,
        project_meta = s.project_meta,
        final_destination = s.final_destination,
        warehouse_manager = s.warehouse_manager,
        payment_method = s.payment_method,
        total_sale = s.total_sale,
        delivery_start_date = s.delivery_start_date,
        delivery_end_date = s.delivery_end_date,
        sale_status = s.sale_status,
        updated_at = clock_timestamp(), is_multi_product = line_count > 1, items_count = line_count
      where id = p_id and company_id = p_company and updated_at is not distinct from p_version
        and sale_date >= date '2026-01-01'
      returning sale_number into doc_number;
      if not found then raise exception 'El registro cambió o no está disponible. Vuelve a abrirlo'; end if;
      delete from public.sale_items where sale_id = p_id;
      if exists (select from public.sale_items where sale_id = p_id) then
        raise exception 'No se pudieron sustituir las líneas';
      end if;
    else
      select sale_number into doc_number from public.sales
        where id = p_id and company_id = p_company and created_by = actor;
      if found then return jsonb_build_object('id',p_id,'number',doc_number,'replay',true); end if;
      select (coalesce(max(substring(sale_number from '[0-9]+$')::bigint),0)+1)::text into serial
        from public.sales where company_id = p_company and starts_with(sale_number,prefix)
          and substring(sale_number from length(prefix)+1) ~ '^[0-9]+$';
      doc_number := prefix || lpad(serial,greatest(length(serial),4),'0');
      insert into public.sales(id,company_id,company_name,company_ruc,created_by,sale_number,is_multi_product,items_count,
        entity_id, entity_name, entity_ruc, observations,
        entity_executing_unit, quotation_code, exp_siaf, ocam,
        physical_order, project_meta, final_destination, warehouse_manager,
        payment_method, total_sale, delivery_start_date, delivery_end_date,
        sale_status)
      values (p_id,p_company,company.name,coalesce(company.ruc,''),actor,doc_number,line_count > 1,line_count,
        s.entity_id, s.entity_name, s.entity_ruc, s.observations,
        s.entity_executing_unit, s.quotation_code, s.exp_siaf, s.ocam,
        s.physical_order, s.project_meta, s.final_destination, s.warehouse_manager,
        s.payment_method, s.total_sale, s.delivery_start_date, s.delivery_end_date,
        s.sale_status);
    end if;
    insert into public.sale_items(sale_id,
        product_id, product_code, product_name, product_description,
        product_brand, quantity, unit_price_with_tax, total_amount)
      select p_id,
        i.product_id, i.product_code, i.product_name, i.product_description,
        i.product_brand, i.quantity, i.unit_price_with_tax, i.total_amount
      from jsonb_populate_recordset(null::public.sale_items,p_items) i;
    get diagnostics inserted_count = row_count;
  else
    q := jsonb_populate_record(null::public.quotations,p_header);
    if p_edit then
      update public.quotations set
        entity_id = q.entity_id,
        entity_name = q.entity_name,
        entity_ruc = q.entity_ruc,
        observations = q.observations,
        delivery_location = q.delivery_location,
        status = q.status,
        valid_until = q.valid_until,
        contact_person = q.contact_person,
        commission_percentage = q.commission_percentage,
        commission_base_amount = q.commission_base_amount,
        commission_amount = q.commission_amount,
        commission_notes = q.commission_notes,
        budget_ceiling_total = q.budget_ceiling_total,
        updated_at = clock_timestamp(), is_multi_product = line_count > 1, items_count = line_count
      where id = p_id and company_id = p_company and updated_at is not distinct from p_version
        and quotation_date >= date '2026-01-01'
      returning quotation_number into doc_number;
      if not found then raise exception 'El registro cambió o no está disponible. Vuelve a abrirlo'; end if;
      delete from public.quotation_items where quotation_id = p_id;
      if exists (select from public.quotation_items where quotation_id = p_id) then
        raise exception 'No se pudieron sustituir las líneas';
      end if;
    else
      select quotation_number into doc_number from public.quotations
        where id = p_id and company_id = p_company and created_by = actor;
      if found then return jsonb_build_object('id',p_id,'number',doc_number,'replay',true); end if;
      select (coalesce(max(substring(quotation_number from '[0-9]+$')::bigint),0)+1)::text into serial
        from public.quotations where company_id = p_company and starts_with(quotation_number,prefix)
          and substring(quotation_number from length(prefix)+1) ~ '^[0-9]+$';
      doc_number := prefix || lpad(serial,greatest(length(serial),4),'0');
      insert into public.quotations(id,company_id,company_name,company_ruc,created_by,quotation_number,is_multi_product,items_count,
        entity_id, entity_name, entity_ruc, observations,
        delivery_location, status, valid_until, contact_person,
        commission_percentage, commission_base_amount, commission_amount, commission_notes,
        budget_ceiling_total)
      values (p_id,p_company,company.name,coalesce(company.ruc,''),actor,doc_number,line_count > 1,line_count,
        q.entity_id, q.entity_name, q.entity_ruc, q.observations,
        q.delivery_location, q.status, q.valid_until, q.contact_person,
        q.commission_percentage, q.commission_base_amount, q.commission_amount, q.commission_notes,
        q.budget_ceiling_total);
    end if;
    insert into public.quotation_items(quotation_id,
        product_id, product_code, product_name, product_description,
        product_brand, quantity, platform_unit_price_with_tax, platform_total,
        supplier_unit_price_with_tax, supplier_total, offer_unit_price_with_tax, offer_total_with_tax,
        budget_ceiling_unit_price_with_tax, budget_ceiling_total, reference_image_url)
      select p_id,
        i.product_id, i.product_code, i.product_name, i.product_description,
        i.product_brand, i.quantity, i.platform_unit_price_with_tax, i.platform_total,
        i.supplier_unit_price_with_tax, i.supplier_total, i.offer_unit_price_with_tax, i.offer_total_with_tax,
        i.budget_ceiling_unit_price_with_tax, i.budget_ceiling_total, i.reference_image_url
      from jsonb_populate_recordset(null::public.quotation_items,p_items) i;
    get diagnostics inserted_count = row_count;
  end if;
  if inserted_count <> line_count then raise exception 'No se guardaron todas las líneas'; end if;
  return jsonb_build_object('id',p_id,'number',doc_number,'replay',false);
end $$;

revoke execute on function public.atlas_save_order(text,uuid,jsonb,jsonb,uuid,boolean,timestamptz),
  public.atlas_record_movement(uuid,uuid,jsonb), public.atlas_move_delivery(uuid,uuid,text,text) from public, anon;
grant execute on function public.atlas_save_order(text,uuid,jsonb,jsonb,uuid,boolean,timestamptz),
  public.atlas_record_movement(uuid,uuid,jsonb), public.atlas_move_delivery(uuid,uuid,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
