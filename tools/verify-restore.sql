-- Ejecutar antes de importar filas. Abortar si falta una protección del inventario de ATLASedu.
begin read only;
do $verify$
declare
  tables_checked integer;
  unsafe text;
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version='20261218163513' and name='atlas_demo_policy_compatibility')
    or not exists (select from supabase_migrations.schema_migrations
    where version='20261223155404' and name='atlas_edu_backup_settings') then
    raise exception 'Historial incompleto o destino incorrecto';
  end if;
  select count(*),string_agg(t.tablename,', ' order by t.tablename)
    filter (where not t.rowsecurity or not exists (
      select from pg_catalog.pg_policies p where p.schemaname=t.schemaname and p.tablename=t.tablename
    )) into tables_checked,unsafe
  from pg_catalog.pg_tables t where t.schemaname='public';
  if tables_checked<>84 or unsafe is not null then
    raise exception 'No importar datos. Tablas: %, sin RLS o políticas: %', tables_checked, unsafe;
  end if;
end $verify$;
rollback;
