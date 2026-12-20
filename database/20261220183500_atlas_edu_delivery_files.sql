begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca de ATLASedu'; end if;
end $guard$;

-- Solo ATLASedu. Cambiar el bucket a privado con la API de Storage al desplegar.
create function public.atlas_delivery_file_access(folder text, writing boolean)
returns boolean language sql stable security invoker set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select from public.deliveries d
    join public.sales s on s.id = d.sale_id
    join public.profiles p on p.id = (select auth.uid())
    left join public.departments dep on dep.id = p.department_id and dep.company_id = p.company_id
    where d.id = case when folder ~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then folder::uuid end
      and (p.role = 'admin' or p.company_id = s.company_id)
      and (
        p.role in ('admin','supervisor')
        or (lower(trim(dep.name)) = 'ventas' and s.created_by = p.id)
        or (not writing and lower(trim(dep.name)) in
          ('contabilidad','administración','administracion','operaciones','jefatura de ventas',
           'acuerdos marco','acuerdos','cobranza','cobranzas'))
      )
  )
$$;
revoke execute on function public.atlas_delivery_file_access(text,boolean) from public, anon;
grant execute on function public.atlas_delivery_file_access(text,boolean) to authenticated;

-- Mantener las restricciones comunes de empresa y demo, además de las de este recurso.
create policy atlas_attachment_read on public.delivery_attachments as restrictive for select to authenticated
  using (public.atlas_delivery_file_access(delivery_id::text, false));
create policy atlas_attachment_add on public.delivery_attachments as restrictive for insert to authenticated
  with check (public.atlas_delivery_file_access(delivery_id::text, true)
    -- Una restauración tras un borrado fallido debe conservar la autoría original.
    and exists (select from storage.objects o where o.bucket_id = 'delivery-attachments'
      and o.name = delivery_attachments.file_url and o.owner_id = delivery_attachments.uploaded_by::text)
    and split_part(file_url, '/', 1) = delivery_id::text
    and split_part(split_part(file_url, '/', 2), '.', 1) = id::text
    and file_url !~ '/.*/');
create policy atlas_attachment_delete on public.delivery_attachments as restrictive for delete to authenticated
  using (public.atlas_delivery_file_access(delivery_id::text, true));
create policy atlas_attachment_immutable on public.delivery_attachments as restrictive for update to authenticated
  using (false) with check (false);

drop policy "Anyone can read delivery attachments" on storage.objects;
drop policy "Anyone can upload delivery attachments" on storage.objects;
drop policy "Users can delete their own delivery attachments" on storage.objects;
create policy atlas_delivery_read on storage.objects for select to authenticated
  using (bucket_id = 'delivery-attachments'
    and public.atlas_delivery_file_access(split_part(name, '/', 1), false));
create policy atlas_delivery_add on storage.objects for insert to authenticated
  with check (bucket_id = 'delivery-attachments'
    and public.atlas_delivery_file_access(split_part(name, '/', 1), true));
create policy atlas_delivery_delete on storage.objects for delete to authenticated
  using (bucket_id = 'delivery-attachments'
    and public.atlas_delivery_file_access(split_part(name, '/', 1), true));
commit;
