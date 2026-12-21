begin;
do $guard$
begin
  if not exists(select from supabase_migrations.schema_migrations
    where version='20261218163513' and name='atlas_demo_policy_compatibility')
    then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Incluso si se conceden permisos de tabla en el futuro, los clientes no deben tocar las cuotas.
create policy atlas_qr_internal_only on atlas_private.qr_windows
  as restrictive for all to anon, authenticated using (false) with check (false);
commit;
