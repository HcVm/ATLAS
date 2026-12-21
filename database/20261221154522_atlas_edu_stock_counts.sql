begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Las listas y exportaciones comparten filtros. Solo se unen detalles para el lote solicitado.
create or replace function public.atlas_products_page(p_company uuid,p_filters jsonb,p_page int,p_export boolean)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $products$
with catalog as materialized (
  select p.id,p.name, p.current_stock>0 as available, p.current_stock=0 as out_of_stock,
    coalesce(p.current_stock,0)<=coalesce(p.minimum_stock,0) as low
  from public.products p
  where p.company_id=p_company
    and (coalesce(p_filters->>'brand','all')='all' or p.brand_id=nullif(p_filters->>'brand','all')::uuid)
    and (coalesce(p_filters->>'category','all')='all' or p.category_id=nullif(p_filters->>'category','all')::uuid)
    and (coalesce(p_filters->>'search','')='' or strpos(lower(p.name),lower(p_filters->>'search'))>0
      or strpos(lower(p.code),lower(p_filters->>'search'))>0 or strpos(lower(p.barcode),lower(p_filters->>'search'))>0)
), scope as materialized (
  select id,name from catalog
  where case coalesce(p_filters->>'stock','all')
    when 'all' then true when 'low' then low
    when 'out' then out_of_stock when 'available' then available else false end
), bounds as (
  select count(*) total, case when p_export then greatest(p_page,1)
    else least(greatest(1,p_page),greatest(1,(count(*)+24)/25)) end page from scope
), chosen as (
  select id from scope order by name,id limit (case when p_export then 250 else 25 end)
    offset (select (page-1)*(case when p_export then 250 else 25 end) from bounds)
), detail as (
  select p.id,p.name,p.description,p.code,p.barcode,p.unit_of_measure,p.minimum_stock,p.current_stock,
    p.cost_price,p.sale_price,p.location,p.is_active,
    case when b.id is not null then jsonb_build_object('id',b.id,'name',b.name,'color',b.color) end brands,
    case when c.id is not null then jsonb_build_object('id',c.id,'name',c.name,'color',c.color) end product_categories
  from chosen x join public.products p on p.id=x.id
  left join public.brands b on b.id=p.brand_id and b.company_id=p_company
  left join public.product_categories c on c.id=p.category_id and c.company_id=p_company
)
select jsonb_build_object('total',total,'page',page,
  'stockCounts',case when not p_export then (select jsonb_build_object(
    'all',count(*),'available',count(*) filter(where available),
    'low',count(*) filter(where low),'out',count(*) filter(where out_of_stock)
  ) from catalog) end,
  'rows',coalesce((select jsonb_agg(to_jsonb(d) order by d.name,d.id) from detail d),'[]'::jsonb),
  'brands',case when not p_export then coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'color',color)
    order by name,id) from public.brands where company_id=p_company),'[]'::jsonb) end,
  'categories',case when not p_export then coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'color',color)
    order by name,id) from public.product_categories where company_id=p_company),'[]'::jsonb) end)
from bounds
where exists (select from public.profiles a where a.id=auth.uid() and (a.role='admin' or a.company_id=p_company));
$products$;

commit;
