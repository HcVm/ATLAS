begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Las estadísticas anuales conservan su alcance. Las tarjetas agrupan toda la búsqueda.
-- El ámbito de empresa, autor y ejercicio se aplica antes de contar o paginar.
create function public.atlas_sales_page_v2(
  p_company uuid, p_year integer, p_search text, p_page integer, p_own boolean, p_stage text,
  p_voucher uuid default null
) returns jsonb language sql stable security invoker
set search_path = pg_catalog, pg_temp set timezone = 'America/Lima'
as $sales$
with scope as materialized (
  select s.id,s.sale_date,s.total_sale,s.sale_status,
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
  select id from scope where matches and (p_stage='all' or sale_status=p_stage) order by sale_date desc,id desc
  limit 25 offset (select (page-1)*25 from bounds)
)
select jsonb_build_object('stats',stats,
  'stages',(select jsonb_object_agg(stage,jsonb_build_object('count',records,'amount',amount)) from stages),
  'total',total,'page',page,'rows',coalesce((
  select jsonb_agg(
    (to_jsonb(v)-array['company_name','company_ruc','quotation_id','company_id']) ||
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
        where pv.sale_id=v.id
      ),'[]'::jsonb)
    ) order by v.sale_date desc,v.id desc)
  from chosen c join public.sales_with_items v on v.id=c.id
  join public.sales s on s.id=c.id left join public.profiles p on p.id=v.created_by
),'[]'::jsonb)) from bounds;
$sales$;

create function public.atlas_quotations_page_v2(
  p_company uuid, p_year integer, p_search text, p_page integer, p_own boolean, p_stage text
) returns jsonb language sql stable security invoker
set search_path = pg_catalog, pg_temp set timezone = 'America/Lima'
as $quotes$
with scope as materialized (
  select q.id,q.status,q.quotation_date,lines.amount,
    (coalesce(p_search,'')='' or strpos(lower(q.entity_name),lower(p_search))>0
      or strpos(lower(q.quotation_number),lower(p_search))>0
      or strpos(lower(q.entity_ruc),lower(p_search))>0
      or strpos(lower(q.company_name),lower(p_search))>0
      or strpos(lower(q.contact_person),lower(p_search))>0 or lines.matches) as matches
  from public.quotations q
  cross join lateral (
    -- Mantener la regla original: oferta cero o ausente usa el precio de plataforma.
    select coalesce(sum(coalesce(nullif(i.offer_total_with_tax,0),i.platform_total,0)),0) as amount,
      bool_or(case when coalesce(p_search,'')<>'' then
        strpos(lower(i.product_name),lower(p_search))>0 or strpos(lower(i.product_description),lower(p_search))>0
        or strpos(lower(i.product_code),lower(p_search))>0 or strpos(lower(i.product_brand),lower(p_search))>0
      else false end) as matches
    from public.quotation_items i where i.quotation_id=q.id
  ) lines
  where q.company_id=p_company and q.quotation_date>=make_date(p_year,1,1)
    and q.quotation_date<make_date(p_year+1,1,1)
    and (not p_own or q.created_by=(select auth.uid()))
    and ((select exists (
      select from public.profiles a left join public.departments dept on dept.id=a.department_id
      where a.id=auth.uid() and (a.role in ('admin','supervisor')
        or dept.name in ('Administración','Operaciones','Jefatura de Ventas'))
    )) or (q.created_by=(select auth.uid()) and (select exists (
      select from public.profiles a join public.departments dept on dept.id=a.department_id
      where a.id=auth.uid() and dept.name='Ventas'
    ))))
), stages as (
  select case when grouping(status)=1 then 'all' else coalesce(status,'unknown') end as stage,
    count(*) as records, coalesce(sum(amount),0) as amount
  from scope where matches group by grouping sets ((), (status))
), summary as (
  select count(*) filter(where matches and (p_stage='all' or status=p_stage)) as total,
    jsonb_build_object(
      'totalQuotations',count(*),
      'draftQuotations',count(*) filter(where status='draft'),
      'sentQuotations',count(*) filter(where status='sent'),
      'approvedQuotations',count(*) filter(where status='approved'),
      'totalQuotedAmount',coalesce(sum(amount),0),
      'averageQuotation',coalesce(avg(amount),0)
    ) as stats from scope
), bounds as (
  select *,least(greatest(1,p_page),greatest(1,(total+24)/25)) as page from summary
), chosen as (
  select id from scope where matches and (p_stage='all' or status=p_stage) order by quotation_date desc,id desc
  limit 25 offset (select (page-1)*25 from bounds)
)
select jsonb_build_object('stats',stats,
  'stages',(select jsonb_object_agg(stage,jsonb_build_object('count',records,'amount',amount)) from stages),
  'total',total,'page',page,'rows',coalesce((
  select jsonb_agg(to_jsonb(q)||jsonb_build_object(
    'profiles',case when p.id is not null then jsonb_build_object('full_name',p.full_name) end,
    'sales_entities',case when e.id is not null then jsonb_build_object('fiscal_address',e.fiscal_address,'client_type',e.client_type) end,
    'quotation_items',coalesce((
      select jsonb_agg(to_jsonb(i)-array['quotation_id','created_at','updated_at','final_unit_price_with_tax']
        order by i.created_at,i.id) from public.quotation_items i where i.quotation_id=q.id
    ),'[]'::jsonb)
  ) order by q.quotation_date desc,q.id desc)
  from chosen c join public.quotations q on q.id=c.id
  left join public.profiles p on p.id=q.created_by
  left join public.sales_entities e on e.id=q.entity_id
),'[]'::jsonb)) from bounds;
$quotes$;

revoke execute on function public.atlas_sales_page_v2(uuid,integer,text,integer,boolean,text,uuid),
  public.atlas_quotations_page_v2(uuid,integer,text,integer,boolean,text) from public, anon;
grant execute on function public.atlas_sales_page_v2(uuid,integer,text,integer,boolean,text,uuid),
  public.atlas_quotations_page_v2(uuid,integer,text,integer,boolean,text) to authenticated;
notify pgrst, 'reload schema';
commit;
