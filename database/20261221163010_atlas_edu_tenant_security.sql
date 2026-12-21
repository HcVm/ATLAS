begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Solo esquemas sin CREATE para clientes. No modificar funciones de extensiones.
do $secure$
declare f record;
begin
  if exists (select from pg_namespace where nspname in ('public','extensions')
    and (has_schema_privilege('authenticated',oid,'CREATE') or has_schema_privilege('anon',oid,'CREATE')))
    then raise exception 'Esquema no confiable'; end if;
  for f in select p.oid::regprocedure signature, p.proname, p.pronargs, p.prosecdef, p.proconfig
    from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind='f'
      and not exists (select from pg_depend d where d.classid='pg_proc'::regclass
        and d.objid=p.oid and d.deptype='e')
  loop
    if not exists (select from unnest(f.proconfig) v where v like 'search_path=%') then
      execute format('alter function %s set search_path=pg_catalog,public,extensions,pg_temp',f.signature);
    end if;
    -- Mantener los auxiliares usados por RLS y la única firma usada en Documentos.
    if f.prosecdef and f.proname not in ('is_admin','is_hr_admin_or_manager','is_ticket_closed')
      and not (f.proname='generate_document_number' and f.pronargs=3) then
      execute format('revoke execute on function %s from public,anon,authenticated',f.signature);
    end if;
  end loop;
end $secure$;

-- Resolver la empresa propia sin volver a entrar en las políticas de profiles.
create schema atlas_private;
revoke all on schema atlas_private from public,anon,authenticated;
grant usage on schema atlas_private to authenticated;
create function atlas_private.my_company() returns uuid
language sql stable security definer set search_path='' as $$
  select company_id from public.profiles where id=(select auth.uid())
$$;
revoke all on function atlas_private.my_company() from public,anon;
grant execute on function atlas_private.my_company() to authenticated;

-- No convertir los predicados de RLS en consultas sobre usuarios o tickets ajenos.
create or replace function public.is_admin(user_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.profiles p where p.id=user_id and p.role='admin'
    and (user_id=auth.uid() or auth.role()='service_role'))
$$;
create or replace function public.is_ticket_closed(ticket_uuid uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.support_tickets t where t.id=ticket_uuid and t.status='closed'
    and (public.is_admin(auth.uid()) or t.company_id=atlas_private.my_company() or auth.role()='service_role'))
$$;

create policy atlas_profile_scope on public.profiles as restrictive for all to authenticated
  using (id=(select auth.uid()) or (select public.is_admin(auth.uid()))
    or company_id=(select atlas_private.my_company()))
  with check ((select public.is_admin(auth.uid())) or
    (id=(select auth.uid()) and company_id is not distinct from (select atlas_private.my_company())));

-- AND con los permisos existentes. Los administradores globales conservan el cambio de empresa.
do $scope$
declare t text;
begin
  foreach t in array array['sales','quotations','sales_entities','payment_vouchers',
    'documents','document_number_sequences','document_sequences_detailed','departments',
    'support_tickets','product_categories','product_entry_price_history','product_exit_price_history',
    'internal_products','internal_product_categories','internal_inventory_movements',
    'internal_product_serials','internal_product_price_history','attendance','employee_requests',
    'work_schedules','fixed_assets','fixed_asset_accounts','depreciation_records','equipment_inventory']
  loop
    execute format('create policy atlas_company_scope on public.%I as restrictive for all to authenticated
      using ((select public.is_admin(auth.uid())) or company_id=(select atlas_private.my_company()))
      with check ((select public.is_admin(auth.uid())) or company_id=(select atlas_private.my_company()))',t);
  end loop;
  -- La visibilidad del padre se evalúa con los permisos del invocador.
  foreach t in array array['sale_items','deliveries','collection_notes','collection_tracking'] loop
    execute format('create policy atlas_sale_scope on public.%I as restrictive for all to authenticated
      using (exists (select from public.sales s where s.id=%I.sale_id))',t,t);
  end loop;
end $scope$;

create policy atlas_quote_scope on public.quotation_items as restrictive for all to authenticated
  using (exists (select from public.quotations q where q.id=quotation_items.quotation_id));
create policy atlas_delivery_scope on public.delivery_status_history as restrictive for all to authenticated
  using (exists (select from public.deliveries d where d.id=delivery_status_history.delivery_id));

-- Impedir combinaciones de claves ajenas incluso en las operaciones del administrador.
create function atlas_private.validate_commercial_links() returns trigger
language plpgsql security definer set search_path='' as $$
declare tenant uuid;
begin
  if tg_table_name='quotation_items' then
    select company_id into tenant from public.quotations where id=new.quotation_id;
  elsif tg_table_name in ('sale_items','collection_tracking') then
    select company_id into tenant from public.sales where id=new.sale_id;
  else
    tenant:=new.company_id;
  end if;
  if tg_table_name in ('sales','sale_items','quotation_items') then
    if new.product_id is not null and not exists (select from public.products
      where id=new.product_id and company_id=tenant) then
      raise exception 'Producto fuera de empresa' using errcode='42501';
    end if;
  end if;
  if tg_table_name='sales' then
    if new.quotation_id is not null and not exists (select from public.quotations
      where id=new.quotation_id and company_id=tenant) then
      raise exception 'Cotización fuera de empresa' using errcode='42501';
    end if;
  elsif tg_table_name='payment_vouchers' then
    if new.sale_id is not null and not exists (select from public.sales
      where id=new.sale_id and company_id=tenant) then
      raise exception 'Venta fuera de empresa' using errcode='42501';
    end if;
  elsif tg_table_name='collection_tracking' then
    if new.delivery_id is not null and not exists (select from public.deliveries
      where id=new.delivery_id and sale_id=new.sale_id) then
      raise exception 'Entrega fuera de venta' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function atlas_private.validate_commercial_links() from public,anon,authenticated;
create trigger atlas_validate_links before insert or update of product_id,quotation_id,company_id on public.sales
  for each row execute function atlas_private.validate_commercial_links();
create trigger atlas_validate_links before insert or update of product_id,sale_id on public.sale_items
  for each row execute function atlas_private.validate_commercial_links();
create trigger atlas_validate_links before insert or update of product_id,quotation_id on public.quotation_items
  for each row execute function atlas_private.validate_commercial_links();
create trigger atlas_validate_links before insert or update of company_id,sale_id on public.payment_vouchers
  for each row execute function atlas_private.validate_commercial_links();
create trigger atlas_validate_links before insert or update of sale_id,delivery_id on public.collection_tracking
  for each row execute function atlas_private.validate_commercial_links();

create or replace function public.generate_document_number(p_company_id uuid,p_department_id uuid,p_user_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare company_code text; dept text; author text; yr integer:=extract(year from current_date); seq integer;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid()
    or not (public.is_admin(auth.uid()) or coalesce(p_company_id=atlas_private.my_company(),false))
  then raise exception 'Empresa o autor no autorizado' using errcode='42501'; end if;
  select c.code,public.get_initials_from_name(d.name),coalesce(public.get_initials_from_name(p.full_name),'XX')
    into strict company_code,dept,author from public.companies c
    join public.departments d on d.company_id=c.id join public.profiles p on p.id=p_user_id
    where c.id=p_company_id and d.id=p_department_id and c.code is not null;
  insert into public.document_number_sequences(company_id,department_id,year,last_number)
    values(p_company_id,p_department_id,yr,1)
    on conflict(company_id,department_id,year) do update set last_number=document_number_sequences.last_number+1
    returning last_number into seq;
  return format('%s-%s-%s-%s-%s',company_code,dept,author,yr,lpad(seq::text,greatest(3,length(seq::text)),'0'));
end $$;
commit;
