-- Solo atlas-restore-test vacío de actividad. Carga secuencial SQL, sin medir HTTP.
-- La transacción crea dos históricos independientes y siempre revierte sus filas.
begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

set local statement_timeout='45s';
do $guard$
begin
  if exists (select from auth.users where email not like '%@atlas.example.com' or banned_until is null or banned_until<=now())
    or (select count(*) from auth.users)<>9 then raise exception 'Se requiere la copia aislada de ensayo'; end if;
end $guard$;
with seed as (
  select distinct on (s.company_id) s.* from public.sales s join public.companies c on c.id=s.company_id
  where c.name in ('Atlas Demo Norte','Atlas Demo Sur') and sale_date>='2026-01-01'
  order by s.company_id,s.sale_date desc
), inserted as (
  insert into public.sales(company_id,company_name,company_ruc,entity_id,entity_name,entity_ruc,quotation_code,payment_method,total_sale,created_by,sale_date,sale_number,sale_status,is_multi_product)
  select company_id,company_name,company_ruc,entity_id,entity_name,entity_ruc,'TEST-'||n,payment_method,20,created_by,
    date '2026-01-02'+(n%350),'LOAD-'||n,'comprometido',true
  from seed cross join generate_series(1,1200) n returning id
)
insert into public.sale_items(sale_id,product_code,product_name,quantity,unit_price_with_tax,total_amount)
select id,'LAB-'||i,'EnsayoAtlas'||i,1,10,10 from inserted cross join generate_series(1,2) i;

do $test$
declare
  actor record;
  t timestamptz;
  ms int[];
  page_data jsonb;
  result jsonb='{}';
  term text;
  other uuid;
begin
  for actor in
    select p.id,p.company_id,c.name,u.raw_app_meta_data
    from public.profiles p join public.companies c on c.id=p.company_id
    join auth.users u on u.id=p.id join public.departments d on d.id=p.department_id
    where c.name in ('Atlas Demo Norte','Atlas Demo Sur') and d.name='Ventas'
  loop
    select id into strict other from public.companies
      where name in ('Atlas Demo Norte','Atlas Demo Sur') and id<>actor.company_id;
    perform set_config('request.jwt.claim.sub',actor.id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated',
      'sub',actor.id,'app_metadata',actor.raw_app_meta_data)::text,true);
    set local role authenticated;
    ms:='{}';
    foreach term in array array['','','EnsayoAtlas2',''] loop
      t:=clock_timestamp();
      page_data:=public.atlas_sales_page_v2(actor.company_id,2026,term,1,true,'all',null);
      ms:=ms||round(extract(epoch from clock_timestamp()-t)*1000)::int;
      if (page_data->>'total')::int is distinct from (case when term='' then 1207 else 1200 end)
        or jsonb_array_length(page_data->'rows') is distinct from 25 then
        raise exception 'Resultado inesperado en %',actor.name;
      end if;
    end loop;
    page_data:=public.atlas_sales_page_v2(other,2026,'',1,false,'all',null);
    if page_data->>'total' is distinct from '0' or page_data->'rows' is distinct from '[]'::jsonb
      or page_data#>>'{stats,totalSales}' is distinct from '0' then
      raise exception 'Fallo de aislamiento en %',actor.name;
    end if;
    reset role;
    result:=result||jsonb_build_object(actor.name,ms);
  end loop;
  if not (result ?& array['Atlas Demo Norte','Atlas Demo Sur']) then raise exception 'Faltan perfiles';end if;
  perform set_config('test.times',result::text,true);
end $test$;
select current_setting('test.times')::jsonb as milliseconds;
rollback;
