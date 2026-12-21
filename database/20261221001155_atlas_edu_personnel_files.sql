begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261220184631' and name = 'atlas_edu_storage_scope')
  then raise exception 'Falta la marca de ATLASedu'; end if;
end $guard$;

create function public.atlas_manage_personnel_files(employee text)
returns boolean language sql stable security invoker set search_path = pg_catalog, public, pg_temp
as $$
  select public.is_hr_admin_or_manager() and exists (
    select from public.profiles actor
    join public.profiles target on target.company_id = actor.company_id
    where actor.id = (select auth.uid()) and target.id::text = employee
  )
$$;
revoke all on function public.atlas_manage_personnel_files(text) from public, anon;
grant execute on function public.atlas_manage_personnel_files(text) to authenticated;

drop policy "RRHH y Admin gestionar documentos" on public.hr_documents;
drop policy "RRHH y Admin ver todo documentos" on public.hr_documents;
-- Se mantiene la política de consulta del expediente propio.
create policy personnel_manage on public.hr_documents for all to authenticated
  using (public.atlas_manage_personnel_files(profile_id::text))
  with check (public.atlas_manage_personnel_files(profile_id::text)
    and split_part(file_url, '/', 1) = profile_id::text);

drop policy "Allow authenticated deletes" on storage.objects;
drop policy "Allow authenticated uploads" on storage.objects;
drop policy "Allow authenticated view" on storage.objects;
create policy personnel_read on storage.objects for select to authenticated
  using (bucket_id = 'hr-documents' and (
    public.atlas_manage_personnel_files(split_part(name, '/', 1))
    or (split_part(name, '/', 1) = (select auth.uid())::text and exists (
      select from public.hr_documents d where d.profile_id = (select auth.uid()) and d.file_url = objects.name
    ))
  ));
create policy personnel_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'hr-documents' and public.atlas_manage_personnel_files(split_part(name, '/', 1)));
create policy personnel_delete on storage.objects for delete to authenticated
  using (bucket_id = 'hr-documents' and public.atlas_manage_personnel_files(split_part(name, '/', 1)));
commit;
