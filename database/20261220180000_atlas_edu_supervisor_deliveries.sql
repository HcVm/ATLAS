begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- El tablero y atlas_move_delivery usan la sesión de quien mueve la entrega.
-- La autorización depende del perfil protegido y de la empresa de la venta.
create function public.atlas_supervises_sale(target uuid)
returns boolean language sql stable security invoker set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select from public.profiles p join public.sales s on s.company_id = p.company_id
    where p.id = (select auth.uid()) and p.role = 'supervisor' and s.id = target
  )
$$;
revoke execute on function public.atlas_supervises_sale(uuid) from public, anon;
grant execute on function public.atlas_supervises_sale(uuid) to authenticated;

create policy atlas_supervisor_read on public.deliveries for select to authenticated
  using (public.atlas_supervises_sale(sale_id));
create policy atlas_supervisor_move on public.deliveries for update to authenticated
  using (public.atlas_supervises_sale(sale_id))
  with check (public.atlas_supervises_sale(sale_id));

create policy atlas_supervisor_read on public.delivery_status_history for select to authenticated
  using (exists (select from public.deliveries d where d.id = delivery_id and public.atlas_supervises_sale(d.sale_id)));
create policy atlas_supervisor_record on public.delivery_status_history for insert to authenticated
  with check (changed_by = (select auth.uid()) and exists (
    select from public.deliveries d where d.id = delivery_id and public.atlas_supervises_sale(d.sale_id)
      and d.delivery_status = new_status
  ));

create policy atlas_supervisor_read on public.collection_tracking for select to authenticated
  using (public.atlas_supervises_sale(sale_id));
create policy atlas_supervisor_begin on public.collection_tracking for insert to authenticated
  with check (collection_status = 'pendiente' and public.atlas_supervises_sale(sale_id) and exists (
    select from public.deliveries d where d.id = delivery_id and d.sale_id = collection_tracking.sale_id
      and d.delivery_status = 'signed_guide'
  ));
commit;
