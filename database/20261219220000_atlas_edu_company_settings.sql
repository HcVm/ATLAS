begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Configuración extendida por empresa para operación multi-empresa en el Perú.
create table if not exists public.company_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  fiscal_city text not null default 'Lima',
  phone text,
  mobile text,
  contact_emails text[] not null default '{}',
  bank_name text,
  bank_account_type text check (bank_account_type in ('CORRIENTE', 'AHORROS')),
  bank_account_number text,
  bank_cci text,
  detraction_account text,
  legal_representative text,
  legal_representative_dni text,
  legal_representative_role text default 'Gerente General',
  signature_url text,
  quotation_prefix text,
  sale_prefix text,
  warranty_prefix text,
  presentation_prefix text,
  monitored_brands text[] not null default '{}',
  brand_aliases jsonb not null default '{}'::jsonb,
  business_sector text,
  presentation_summary text,
  whatsapp_url text,
  updated_at timestamptz not null default now()
);

create index if not exists atlas_company_settings_brands_gin
  on public.company_settings using gin (monitored_brands);

create or replace function public.atlas_touch_company_settings_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_company_settings_updated_at on public.company_settings;
create trigger trg_company_settings_updated_at
  before update on public.company_settings
  for each row
  execute function public.atlas_touch_company_settings_updated_at();

alter table public.company_settings enable row level security;

drop policy if exists company_settings_select_authenticated on public.company_settings;
create policy company_settings_select_authenticated
  on public.company_settings
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      left join public.departments d on d.id = p.department_id
      where p.id = (select auth.uid())
        and (
          p.role::text in ('admin', 'support')
          or p.company_id = company_settings.company_id
          or d.company_id = company_settings.company_id
        )
    )
  );

drop policy if exists company_settings_insert_admin on public.company_settings;
create policy company_settings_insert_admin
  on public.company_settings
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role::text = 'admin'
    )
  );

drop policy if exists company_settings_update_admin on public.company_settings;
create policy company_settings_update_admin
  on public.company_settings
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role::text = 'admin'
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role::text = 'admin'
    )
  );

drop policy if exists company_settings_delete_admin on public.company_settings;
create policy company_settings_delete_admin
  on public.company_settings
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role::text = 'admin'
    )
  );

revoke all on table public.company_settings from anon, public;
grant select, insert, update, delete on table public.company_settings to authenticated;

notify pgrst, 'reload schema';
commit;
