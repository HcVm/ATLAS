begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

alter function public.is_admin(uuid) set search_path = pg_catalog, public, pg_temp;
alter function public.is_admin_safe() set search_path = pg_catalog, public, pg_temp;

-- La autorización se basa en perfiles protegidos y no en metadatos editables.
create or replace function public.check_is_admin(user_id uuid default auth.uid())
returns boolean language sql stable security invoker set search_path = pg_catalog, public, pg_temp
as $$ select public.is_admin(coalesce(user_id, auth.uid())) $$;

create or replace function public.get_user_company(user_id uuid default auth.uid())
returns uuid language sql stable security invoker set search_path = pg_catalog, public, pg_temp
as $$ select company_id from public.profiles where id = coalesce(user_id, auth.uid()) $$;

-- El registro ordinario queda pendiente de asignación por un administrador.
create function public.atlas_protect_profile() returns trigger
language plpgsql security invoker set search_path = pg_catalog, public, pg_temp as $$
begin
  if current_user in ('authenticated','anon') and not coalesce(public.is_admin(auth.uid()),false) then
    if tg_op = 'INSERT' then
      if new.role is distinct from 'user' or new.company_id is not null
        or new.department_id is not null or new.current_department_id is not null then
        raise exception 'Asignación de perfil reservada' using errcode = '42501';
      end if;
    elsif (new.id,new.role,new.company_id,new.department_id,new.current_department_id)
      is distinct from (old.id,old.role,old.company_id,old.department_id,old.current_department_id) then
      raise exception 'Asignación de perfil reservada' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.atlas_protect_profile() from public, anon, authenticated;
create trigger atlas_protect_profile before insert or update on public.profiles
for each row execute function public.atlas_protect_profile();

-- Una política restrictiva se combina con AND con los permisos heredados.
do $policies$
declare t text;
begin
  foreach t in array array['products','inventory_movements','product_lots','product_serials'] loop
    execute format('create policy atlas_inventory_company on public.%I as restrictive
      for all to authenticated
      using ((select public.is_admin(auth.uid())) or company_id = (select public.get_user_company()))
      with check ((select public.is_admin(auth.uid())) or company_id = (select public.get_user_company()))',t);
  end loop;
end $policies$;
commit;
