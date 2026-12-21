begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version='20261218163513' and name='atlas_demo_policy_compatibility')
    then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Este catálogo se comparte entre empresas. No ampliar los permisos de lectura.
create policy atlas_open_data_insert on public.open_data_entries
  as restrictive for insert to authenticated
  with check ((select public.is_admin(auth.uid())));
create policy atlas_open_data_update on public.open_data_entries
  as restrictive for update to authenticated
  using ((select public.is_admin(auth.uid())))
  with check ((select public.is_admin(auth.uid())));
create policy atlas_open_data_delete on public.open_data_entries
  as restrictive for delete to authenticated
  using ((select public.is_admin(auth.uid())));
commit;
