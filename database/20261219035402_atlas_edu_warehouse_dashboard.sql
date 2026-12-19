begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Las listas y exportaciones comparten filtros. Solo se unen detalles para el lote solicitado.
create function public.atlas_products_page(p_company uuid,p_filters jsonb,p_page int,p_export boolean)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $products$
with scope as materialized (
  select p.id,p.name from public.products p
  where p.company_id=p_company
    and (coalesce(p_filters->>'brand','all')='all' or p.brand_id=nullif(p_filters->>'brand','all')::uuid)
    and (coalesce(p_filters->>'category','all')='all' or p.category_id=nullif(p_filters->>'category','all')::uuid)
    and case coalesce(p_filters->>'stock','all')
      when 'all' then true when 'low' then coalesce(p.current_stock,0)<=coalesce(p.minimum_stock,0)
      when 'out' then p.current_stock=0 when 'available' then p.current_stock>0 else false end
    and (coalesce(p_filters->>'search','')='' or strpos(lower(p.name),lower(p_filters->>'search'))>0
      or strpos(lower(p.code),lower(p_filters->>'search'))>0 or strpos(lower(p.barcode),lower(p_filters->>'search'))>0)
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
  'rows',coalesce((select jsonb_agg(to_jsonb(d) order by d.name,d.id) from detail d),'[]'::jsonb),
  'brands',case when not p_export then coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'color',color)
    order by name,id) from public.brands where company_id=p_company),'[]'::jsonb) end,
  'categories',case when not p_export then coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'color',color)
    order by name,id) from public.product_categories where company_id=p_company),'[]'::jsonb) end)
from bounds
where exists (select from public.profiles a where a.id=auth.uid() and (a.role='admin' or a.company_id=p_company));
$products$;

create function public.atlas_movements_page(p_company uuid,p_filters jsonb,p_page int,p_export boolean)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $movements$
with scope as materialized (
  select m.id,m.movement_date from public.inventory_movements m
  where m.company_id=p_company and (coalesce(p_filters->>'type','all')='all' or m.movement_type=p_filters->>'type')
    and (p_filters->>'from' is null or m.movement_date>=(p_filters->>'from')::timestamp)
    and (p_filters->>'until' is null or m.movement_date<(p_filters->>'until')::timestamp)
    and (coalesce(p_filters->>'search','')=''
      or strpos(lower(m.purchase_order_number),lower(p_filters->>'search'))>0
      or strpos(lower(m.destination_entity_name),lower(p_filters->>'search'))>0
      or strpos(lower(m.supplier),lower(p_filters->>'search'))>0
      or exists(select from public.products p where p.id=m.product_id and p.company_id=p_company
        and (strpos(lower(p.name),lower(p_filters->>'search'))>0 or strpos(lower(p.code),lower(p_filters->>'search'))>0)))
), bounds as (
  select count(*) total, case when p_export then greatest(p_page,1)
    else least(greatest(1,p_page),greatest(1,(count(*)+24)/25)) end page from scope
), chosen as (
  select id from scope order by movement_date desc,id desc limit (case when p_export then 250 else 25 end)
    offset (select (page-1)*(case when p_export then 250 else 25 end) from bounds)
), detail as (
  select m.id,m.movement_type,m.quantity,m.sale_price,m.entry_price,m.exit_price,m.total_amount,m.purchase_order_number,
    m.destination_entity_name,m.destination_address,m.destination_department_id,m.supplier,m.reason,m.notes,
    m.movement_date,m.created_at,m.product_id,
    case when p.id is not null then jsonb_build_object('id',p.id,'name',p.name,'code',p.code,
      'unit_of_measure',p.unit_of_measure,'description',p.description) end products,
    case when u.id is not null then jsonb_build_object('full_name',u.full_name) end profiles,
    case when d.id is not null then jsonb_build_object('name',d.name) end peru_departments,
    case when not p_export then coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at,a.id)
      from public.inventory_movement_attachments a where a.movement_id=m.id),'[]'::jsonb) end attachments
  from chosen x join public.inventory_movements m on m.id=x.id
  left join public.products p on p.id=m.product_id and p.company_id=p_company
  left join public.profiles u on u.id=m.created_by
  left join public.peru_departments d on d.id=m.destination_department_id
)
select jsonb_build_object('total',total,'page',page,
  'rows',coalesce((select jsonb_agg(to_jsonb(d) order by d.movement_date desc,d.id desc) from detail d),'[]'::jsonb))
from bounds
where exists (select from public.profiles a where a.id=auth.uid() and (a.role='admin' or a.company_id=p_company));
$movements$;

create function public.atlas_warehouse_summary(p_company uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $warehouse$
with active as materialized (
  select id,name,code,current_stock,minimum_stock,cost_price from public.products
  where company_id=p_company and is_active
), recent as (
  select m.id,m.movement_type,m.quantity,m.movement_date,m.created_at,
    jsonb_build_object('name',p.name,'code',p.code) products
  from public.inventory_movements m left join public.products p on p.id=m.product_id and p.company_id=p_company
  where m.company_id=p_company order by m.created_at desc,m.id desc limit 5
)
select jsonb_build_object('totalProducts',count(*),'totalValue',coalesce(sum(current_stock*cost_price),0),
  'lowStockProducts',count(*) filter(where current_stock>0 and current_stock<=minimum_stock),
  'outOfStockProducts',count(*) filter(where current_stock=0),
  'totalMovements',(select count(*) from recent),
  'recentMovements',coalesce((select jsonb_agg(to_jsonb(r) order by created_at desc,id desc) from recent r),'[]'::jsonb),
  'topProducts',coalesce((select jsonb_agg(to_jsonb(t) order by current_stock desc nulls last,id)
    from (select id,name,code,current_stock from active order by current_stock desc nulls last,id limit 5) t),'[]'::jsonb))
from active
having exists (select from public.profiles a where a.id=auth.uid() and (a.role='admin' or a.company_id=p_company));
$warehouse$;

-- El perfil de la sesión determina el ámbito. Los contadores de personal
-- conservan el alcance original de las filas visibles por RLS.
create function public.atlas_dashboard_summary(p_company uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp
set timezone='America/Lima' as $dashboard$
with actor as materialized (
  select p.id,p.department_id,p.role in ('admin','supervisor') elevated,
    case when p.role='admin' then p_company else p.company_id end company_id,
    p.role='admin' and p_company is null global_scope,d.name department_name
  from public.profiles p left join public.departments d on d.id=p.department_id
  where p.id=(select auth.uid())
), docs as materialized (
  select d.id,d.status,d.created_at from public.documents d cross join actor a
  where (a.global_scope or d.company_id=a.company_id)
    and (a.elevated or d.created_by=a.id or d.current_department_id=a.department_id)
), recent_docs as (
  select d.id,d.title,d.document_number,d.status,d.created_at,
    case when dep.id is not null then jsonb_build_object('name',dep.name,'color',dep.color) end departments,
    jsonb_build_object('full_name',p.full_name) profiles
  from (select id from docs order by created_at desc nulls last,id desc limit 5) x
  join public.documents d on d.id=x.id
  left join public.departments dep on dep.id=d.current_department_id
  left join public.profiles p on p.id=d.created_by
), activity as materialized (
  select m.id,m.document_id,m.notes,m.created_at,
    jsonb_build_object('title',d.title,'document_number',d.document_number) documents,
    case when src.id is not null then jsonb_build_object('name',src.name,'color',src.color) end from_departments,
    case when dst.id is not null then jsonb_build_object('name',dst.name,'color',dst.color) end to_departments,
    jsonb_build_object('full_name',u.full_name) profiles
  from public.document_movements m join public.documents d on m.document_id=d.id cross join actor a
  left join public.departments src on src.id=m.from_department_id
  left join public.departments dst on dst.id=m.to_department_id
  left join public.profiles u on u.id=m.moved_by
  where (a.global_scope or d.company_id=a.company_id)
    and (a.elevated or d.created_by=a.id or m.from_department_id=a.department_id or m.to_department_id=a.department_id)
  order by m.created_at desc nulls last,m.id desc limit 5
), today as (
  select count(*) present,count(*) filter(where t.is_late) late from public.attendance t cross join actor a
  where t.attendance_date=current_date and (a.global_scope or t.company_id=a.company_id)
)
select jsonb_build_object(
  'stats',(select jsonb_build_object('totalDocuments',count(*),
    'pendingDocuments',count(*) filter(where status='pending'),
    'completedDocuments',count(*) filter(where status='completed'),
    'totalUsers',(select count(*) from public.profiles),
    'totalDepartments',(select count(*) from public.departments),
    'recentMovements',(select count(*) from activity),'presentToday',today.present,'lateToday',today.late) from docs),
  'department',case when a.department_name is not null then jsonb_build_object('name',a.department_name) end,
  'recentDocuments',coalesce((select jsonb_agg(to_jsonb(r) order by created_at desc nulls last,id desc) from recent_docs r),'[]'::jsonb),
  'recentMovements',coalesce((select jsonb_agg(to_jsonb(m) order by created_at desc nulls last,id desc) from activity m),'[]'::jsonb))
from actor a cross join today;
$dashboard$;

revoke execute on function public.atlas_dashboard_summary(uuid),public.atlas_warehouse_summary(uuid),
  public.atlas_products_page(uuid,jsonb,int,boolean),public.atlas_movements_page(uuid,jsonb,int,boolean)
  from public,anon;
grant execute on function public.atlas_dashboard_summary(uuid),public.atlas_warehouse_summary(uuid),
  public.atlas_products_page(uuid,jsonb,int,boolean),public.atlas_movements_page(uuid,jsonb,int,boolean)
  to authenticated;
notify pgrst, 'reload schema';
commit;
