begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- La regla por departamento exige la misma empresa del perfil que ya permite
-- sales_company_access. Ambas son permisivas ALL sin WITH CHECK independiente.
-- No suprimir reglas si han cambiado en el destino. La restrictiva queda intacta.
do $policies$
begin
  if exists (select from pg_policies where schemaname='public' and tablename='sales'
    and policyname='Users can manage sales based on department and role') then
    if (select count(*) from pg_policies
      where schemaname='public' and tablename='sales' and permissive='PERMISSIVE'
        and roles='{public}' and cmd='ALL' and with_check is null
        and (policyname,md5(qual)) in (
          ('Users can manage sales based on department and role','6177db49c99e8f6b447df60a15b91bae'),
          ('sales_company_access','5d98dc77b4ade40e3fb5753053c749c3')
        )) <> 2 then
      raise exception 'Revisar las políticas de sales antes de consolidarlas';
    end if;
    drop policy "Users can manage sales based on department and role" on public.sales;
  end if;
end $policies$;

-- PL/pgSQL reutiliza el plan por conexión. auth.uid() se resuelve en cada ejecución.
-- Reutilizar la venta filtrada y agregar sus artículos una vez por fila de la página.
-- Proyectar solo los campos del contrato público, sin serializar la fila de sales.
create or replace function public.atlas_sales_page_v2(
  p_company uuid, p_year integer, p_search text, p_page integer, p_own boolean, p_stage text,
  p_voucher uuid default null
) returns jsonb language plpgsql stable security invoker
set search_path = pg_catalog, pg_temp set timezone = 'America/Lima'
set plan_cache_mode = force_generic_plan
as $sales$
begin
  return (
with scope as materialized (
  select s.id,s.sale_date,s.total_sale,s.sale_status,s as sale,
    case when p_voucher is not null then exists (
      select from public.payment_vouchers v where v.id=p_voucher and v.sale_id=s.id
    ) when coalesce(p_search,'')='' then true
    else strpos(lower(s.sale_number),lower(p_search))>0
      or strpos(lower(s.quotation_code),lower(p_search))>0
      or exists (select from public.sales_entities e where e.id=s.entity_id
        and (strpos(lower(e.name),lower(p_search))>0 or strpos(e.ruc,p_search)>0))
      or (s.is_multi_product and strpos(lower('Múltiples productos'),lower(p_search))>0)
      or exists (select from public.sale_items i where i.sale_id=s.id
        and strpos(lower(i.product_name),lower(p_search))>0)
    end as matches
  from public.sales s
  where s.company_id=p_company and s.sale_date>=make_date(p_year,1,1)
    and s.sale_date<make_date(p_year+1,1,1)
    and (not p_own or s.created_by=(select auth.uid()))
    and ((select exists (
      select from public.profiles a left join public.departments dept on dept.id=a.department_id
      where a.id=auth.uid() and (a.role in ('admin','supervisor')
        or dept.name in ('Administración','Operaciones','Jefatura de Ventas','Contabilidad','Acuerdos Marco','acuerdos marco'))
    )) or (s.created_by=(select auth.uid()) and (select exists (
      select from public.profiles a join public.departments dept on dept.id=a.department_id
      where a.id=auth.uid() and dept.name='Ventas'
    ))))
), stages as (
  select case when grouping(sale_status)=1 then 'all' else coalesce(sale_status,'unknown') end as stage,
    count(*) as records, coalesce(sum(total_sale),0) as amount
  from scope where matches group by grouping sets ((), (sale_status))
), summary as (
  select count(*) filter(where matches and (p_stage='all' or sale_status=p_stage)) as total,
    jsonb_build_object(
      'totalSales',count(*),
      'totalAmount',coalesce(sum(total_sale),0),
      'averageTicket',coalesce(avg(coalesce(total_sale,0)),0),
      'pendingDeliveries',count(*) filter(where sale_status is distinct from 'rechazada'
        and coalesce((
          select bool_or(d.delivery_status is null or d.delivery_status not in ('delivered','signed_guide','cancelled'))
          from public.deliveries d where d.sale_id=scope.id
        ),sale_status is distinct from 'firmado'))
    ) as stats
  from scope
), bounds as (
  select *, least(greatest(1,p_page),greatest(1,(total+24)/25)) as page from summary
), chosen as (
  select id,sale from scope where matches and (p_stage='all' or sale_status=p_stage) order by sale_date desc,id desc
  limit 25 offset (select (page-1)*25 from bounds)
)
select jsonb_build_object('stats',stats,
  'stages',(select jsonb_object_agg(stage,jsonb_build_object('count',records,'amount',amount)) from stages),
  'total',total,'page',page,'rows',coalesce((
  select jsonb_agg(
    jsonb_build_object(
      'id',s.id,'sale_number',s.sale_number,'sale_date',s.sale_date,
      'delivery_start_date',s.delivery_start_date,'delivery_end_date',s.delivery_end_date,
      'sale_status',s.sale_status,'quotation_code',s.quotation_code,'entity_id',s.entity_id,
      'entity_name',e.name,'entity_ruc',e.ruc,'entity_executing_unit',e.executing_unit,
      'final_destination',s.final_destination,'payment_method',s.payment_method,
      'warehouse_manager',s.warehouse_manager,'physical_order',s.physical_order,
      'ocam',s.ocam,'exp_siaf',s.exp_siaf,'project_meta',s.project_meta,
      'observations',s.observations,'total_sale',s.total_sale,'is_multi_product',s.is_multi_product,
      'created_at',s.created_at,'updated_at',s.updated_at,'created_by',s.created_by,
      'display_product_name',case when s.is_multi_product then 'Múltiples productos' else items.product_name end,
      'display_product_code',case when s.is_multi_product then 'MULTI' else items.product_code end,
      'total_items',items.total_items,'total_quantity',items.total_quantity
    ) ||
    jsonb_build_object(
      'warranty_number',s.warranty_number,'linked_warranty_number',s.linked_warranty_number,
      'profiles',case when p.id is not null then jsonb_build_object('full_name',p.full_name) end,
      'payment_vouchers',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',pv.id,'status',pv.status,'admin_confirmed',pv.admin_confirmed,
          'accounting_confirmed',pv.accounting_confirmed,'file_name',pv.file_name,'file_url',pv.file_url,
          'uploaded_at',pv.uploaded_at,'uploaded_by',pv.uploaded_by,'notes',pv.notes,
          'profiles',case when up.id is not null then jsonb_build_object('full_name',up.full_name) end
        ) order by pv.uploaded_at,pv.id)
        from public.payment_vouchers pv left join public.profiles up on up.id=pv.uploaded_by
        where pv.sale_id=s.id
      ),'[]'::jsonb)
    ) order by s.sale_date desc,s.id desc)
  from (select (sale).* from chosen) s
  left join public.sales_entities e on e.id=s.entity_id
  left join public.profiles p on p.id=s.created_by
  cross join lateral (
    select count(*) as total_items,coalesce(sum(i.quantity),0) as total_quantity,
      (array_agg(i.product_name))[1] as product_name,(array_agg(i.product_code))[1] as product_code
    from public.sale_items i where i.sale_id=s.id
  ) items
),'[]'::jsonb)) from bounds
  );
end;
$sales$;
commit;
