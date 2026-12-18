begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Respetar las políticas de cada tabla también a través de sus vistas.
alter view public.anonymous_download_summary set (security_invoker = true);
alter view public.attendance_stats set (security_invoker = true);
alter view public.available_equipment set (security_invoker = true);
alter view public.chat_conversations_with_details set (security_invoker = true);
alter view public.complete_download_stats set (security_invoker = true);
alter view public.open_data_view set (security_invoker = true);
alter view public.products_low_stock set (security_invoker = true);
alter view public.quotations_with_items set (security_invoker = true);
alter view public.quotations_with_totals set (security_invoker = true);
alter view public.requests_with_details set (security_invoker = true);
alter view public.sales_with_items set (security_invoker = true);
alter view public.sales_with_totals set (security_invoker = true);
alter view public.tech_users_view set (security_invoker = true);
alter view public.tracking_document_movements set (security_invoker = true);

-- Consultar el rol vigente, sin depender de una lista materializada.
create or replace function public.is_admin_safe() returns boolean
language sql stable security invoker set search_path = pg_catalog, public, pg_temp
as $$ select public.is_admin(auth.uid()) $$;
revoke select on public.admin_users from public, anon, authenticated;

-- Realtime necesita la propia fila. Las rutas del servidor consultan el grupo
-- tras verificar la sesión y gestionan altas, bajas y marcas de lectura.
alter policy "Users can view participants of their conversations" on public.chat_participants
  to authenticated using (user_id = (select auth.uid()));
alter policy atlas_demo_access on public.chat_participants
  to authenticated using (user_id = (select auth.uid())) with check (false);
revoke insert, update, delete on public.chat_participants from public, anon, authenticated;
commit;
