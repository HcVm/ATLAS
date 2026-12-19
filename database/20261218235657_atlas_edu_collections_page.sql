begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Las tarjetas cuentan todo el ejercicio. El listado añade búsqueda y estado.
-- El detalle y las entregas se recuperan solo para las 25 filas de la página.
create function public.atlas_collections_page(
  p_company uuid, p_year integer, p_status text, p_search text, p_page integer
) returns jsonb language sql stable security invoker
set search_path = pg_catalog, pg_temp
set timezone = 'America/Lima'
as $page$
with scope as materialized (
  select c.id, c.collection_status, c.status_start_date,
    (p_status = 'all' or c.collection_status = p_status) and (
      coalesce(p_search,'') = '' or
      strpos(lower(s.entity_name),lower(p_search)) > 0 or
      strpos(s.entity_ruc,p_search) > 0 or
      strpos(lower(s.sale_number),lower(p_search)) > 0
    ) as matches
  from public.collection_tracking c
  join public.sales s on s.id = c.sale_id
  where s.company_id = p_company and (
    (p_year is null and c.collection_status <> 'pagado') or
    (s.sale_date >= make_date(p_year,1,1) and s.sale_date < make_date(p_year+1,1,1))
  )
), summary as (
  select count(*) filter (where matches) as total,
    jsonb_build_object(
      'pendiente', count(*) filter (where collection_status='pendiente'),
      'verde', count(*) filter (where collection_status='verde'),
      'amarillo', count(*) filter (where collection_status='amarillo'),
      'rojo', count(*) filter (where collection_status='rojo')
    ) as counts from scope
), bounds as (
  select *, least(greatest(1,p_page), greatest(1,(total+24)/25)) as page from summary
), chosen as (
  select id from scope where matches
  order by status_start_date desc, id desc
  limit 25 offset (select (page-1)*25 from bounds)
), details as (
  select c.id,c.delivery_id,c.sale_id,c.collection_status,c.days_in_current_status,c.status_start_date,c.created_at,
    jsonb_build_object('id',s.id,'sale_number',s.sale_number,'entity_name',s.entity_name,
      'entity_ruc',s.entity_ruc,'total_sale',s.total_sale,'sale_status',s.sale_status,
      'sale_date',s.sale_date,'created_at',s.created_at,'company_id',s.company_id) as sales,
    case when d.id is not null then jsonb_build_object('id',d.id,'delivery_status',d.delivery_status,
      'actual_delivery_date',d.actual_delivery_date) end as deliveries
  from chosen join public.collection_tracking c using(id)
  join public.sales s on s.id=c.sale_id
  left join public.deliveries d on d.id=c.delivery_id
)
select jsonb_build_object('page',page,'total',total,'counts',counts,'rows',
  coalesce((select jsonb_agg(to_jsonb(d) order by d.status_start_date desc,d.id desc) from details d),'[]'::jsonb))
from bounds;
$page$;

revoke execute on function public.atlas_collections_page(uuid,integer,text,text,integer) from public, anon;
grant execute on function public.atlas_collections_page(uuid,integer,text,text,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
