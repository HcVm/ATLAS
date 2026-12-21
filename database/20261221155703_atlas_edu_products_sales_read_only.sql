begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Conservar el aislamiento por empresa y las políticas de lectura existentes.
-- Las reglas restrictivas se combinan con los permisos previos sin conceder acceso.
create policy atlas_products_sales_read_only_insert on public.products
  as restrictive for insert to authenticated
  with check ((select not exists (
    select 1 from public.profiles p
    join public.departments d on d.id = p.department_id
    where p.id = auth.uid() and p.role not in ('admin','supervisor')
      and lower(trim(d.name)) = 'ventas'
  )));

create policy atlas_products_sales_read_only_update on public.products
  as restrictive for update to authenticated
  using ((select not exists (
    select 1 from public.profiles p
    join public.departments d on d.id = p.department_id
    where p.id = auth.uid() and p.role not in ('admin','supervisor')
      and lower(trim(d.name)) = 'ventas'
  )));

create policy atlas_products_sales_read_only_delete on public.products
  as restrictive for delete to authenticated
  using ((select not exists (
    select 1 from public.profiles p
    join public.departments d on d.id = p.department_id
    where p.id = auth.uid() and p.role not in ('admin','supervisor')
      and lower(trim(d.name)) = 'ventas'
  )));
commit;
