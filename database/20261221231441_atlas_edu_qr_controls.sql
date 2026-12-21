begin;
do $guard$
begin
  if not exists(select from supabase_migrations.schema_migrations
    where version='20261218163513' and name='atlas_demo_policy_compatibility')
    then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Registros internos. Los navegadores nunca necesitan acceder directamente.
revoke all on public.document_verifications, public.suspicious_download_attempts,
  public.quotation_validations from public, anon, authenticated;
create policy atlas_internal_document_log on public.document_verifications
  as restrictive for all to anon, authenticated using (false) with check (false);
create policy atlas_internal_download_log on public.suspicious_download_attempts
  as restrictive for all to anon, authenticated using (false) with check (false);
drop policy "Allow authenticated insert" on public.quotation_validations;
drop policy "Allow authenticated update" on public.quotation_validations;
drop policy "Allow public read for validation" on public.quotation_validations;
create policy atlas_internal_quotation_qr on public.quotation_validations
  as restrictive for all to anon, authenticated using (false) with check (false);

-- La vigencia del enlace de consulta es independiente de la oferta comercial.
alter table public.quotation_validations alter column expires_at
  set default ((now() at time zone 'America/Lima') + interval '90 days');

-- Contadores compartidos entre instancias. No se guardan IP, series ni códigos QR.
create table atlas_private.qr_windows (
  bucket timestamptz not null,
  subject text not null,
  hits integer not null,
  primary key(bucket,subject)
);
alter table atlas_private.qr_windows enable row level security;
revoke all on atlas_private.qr_windows from public,anon,authenticated;
grant usage on schema atlas_private to service_role;
grant select,insert,update,delete on atlas_private.qr_windows to service_role;

create function public.atlas_take_qr_request(p_subject text,p_limit integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare current_bucket timestamptz:=date_trunc('minute',statement_timestamp());
begin
  if p_limit is null or p_limit not between 1 and 120 or p_subject is null
    or p_subject !~ '^[0-9a-f]{64}$' then return false; end if;
  delete from atlas_private.qr_windows where bucket < current_bucket - interval '2 minutes';
  insert into atlas_private.qr_windows as w (bucket,subject,hits) values(current_bucket,p_subject,1)
    on conflict(bucket,subject) do update set hits=w.hits+1 where w.hits<p_limit;
  return found;
end $$;
revoke all on function public.atlas_take_qr_request(text,integer) from public,anon,authenticated;
grant execute on function public.atlas_take_qr_request(text,integer) to service_role;
commit;
