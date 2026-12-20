begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca de ATLASedu'; end if;
end $guard$;

-- No modifica las políticas de entregas ni las de expedientes de personal.
create function public.atlas_file_reader(b text, k text, uploader text)
returns boolean language sql stable security invoker set search_path = pg_catalog, public, pg_temp
as $$
  with file as (select split_part(k,'/',1) folder, '/api/files/' || b || '/' || k url)
  select exists (
    select from public.profiles p cross join file f
    left join public.departments dep on dep.id = p.department_id and dep.company_id = p.company_id
    where p.id = (select auth.uid()) and case
      when b = 'chat-files' then exists (
        select from public.chat_participants c where c.conversation_id::text=f.folder
          and c.user_id=p.id and c.is_active is true)
      when p.role='admin' then true
      when b='candidates_cv' then lower(dep.name) in ('recursos humanos','rrhh','rr. hh.') and exists (
        select from public.job_postings j where j.id::text=f.folder and j.company_id=p.company_id)
      when b='documents' and f.folder='firmas' then exists (
        select from public.company_settings s where s.company_id=p.company_id and s.signature_url=f.url)
      when b='support-attachments' then exists (
        select from public.support_tickets t where t.id::text=f.folder
          and (p.id in (t.created_by,t.assigned_to) or p.role::text='support'
            or (t.company_id=p.company_id and lower(dep.name) in ('sistemas','tecnología','soporte técnico'))))
      when uploader=p.id::text then true
      when b in ('documents','document_attachments') then exists (
        select from public.documents d where d.company_id=p.company_id
          and (d.file_url=f.url or exists (select from public.document_attachments a
            where a.document_id=d.id and a.file_url=f.url)))
      when b='request-attachments' then exists (
        select from public.employee_requests r where r.company_id=p.company_id
          and r.supporting_documents ? f.url and (r.user_id=p.id or p.role='supervisor'
          or exists (select from public.request_approvers a where a.approver_user_id=p.id
            and a.is_active and a.company_id=r.company_id and a.department_id=r.department_id
            and r.request_type::text=any(a.request_types::text[]))))
      when b='payment-vouchers' then exists (
        select from public.sales s where s.company_id=p.company_id
          and s.id::text=split_part(split_part(k,'/',2),'_',1)
          and (s.created_by=p.id or p.role='supervisor' or lower(dep.name) in ('contabilidad','cobranza','cobranzas')))
      when b='inventory-attachments' then exists (
        select from public.inventory_movement_attachments a join public.inventory_movements m on m.id=a.movement_id
        where a.file_url=f.url and m.company_id=p.company_id
          and (p.role='supervisor' or lower(dep.name) in ('almacén','almacen','contabilidad')))
      else false end
  )
$$;
revoke execute on function public.atlas_file_reader(text,text,text) from public,anon;
grant execute on function public.atlas_file_reader(text,text,text) to authenticated;

-- El filtro restrictivo se suma a las políticas permisivas antiguas.
create policy atlas_private_files_read on storage.objects for select to authenticated
  using (bucket_id in ('candidates_cv','chat-files','documents','document_attachments',
    'inventory-attachments','payment-vouchers','request-attachments','support-attachments'));
create policy atlas_private_files_scope on storage.objects as restrictive for select to authenticated
  using (bucket_id not in ('candidates_cv','chat-files','documents','document_attachments',
    'inventory-attachments','payment-vouchers','request-attachments','support-attachments')
    or public.atlas_file_reader(bucket_id,name,owner_id));
create policy atlas_private_files_insert on storage.objects as restrictive for insert to authenticated
  with check (case
    when bucket_id in ('inventory-attachments','request-attachments','document_attachments')
      then split_part(name,'/',1)=(select auth.uid())::text
    when bucket_id in ('chat-files','support-attachments','payment-vouchers')
      then public.atlas_file_reader(bucket_id,name,null)
    when bucket_id='documents' then split_part(name,'/',1)='documents' or
      (split_part(name,'/',1)='firmas' and exists(select from public.profiles where id=(select auth.uid()) and role='admin'))
    when bucket_id='images' then split_part(name,'/',1) <> 'firmas'
    else true end);
create policy atlas_file_changes on storage.objects as restrictive for update to authenticated
  using (bucket_id not in ('images','documents') or owner_id=(select auth.uid())::text
    or exists(select from public.profiles where id=(select auth.uid()) and role='admin'))
  with check (bucket_id not in ('images','documents') or split_part(name,'/',1) <> 'firmas');
create policy atlas_file_deletes on storage.objects as restrictive for delete to authenticated
  using (bucket_id not in ('images','support-attachments') or owner_id=(select auth.uid())::text
    or exists(select from public.profiles where id=(select auth.uid()) and role='admin'));
create policy atlas_avatar_admin on storage.objects for insert to authenticated
  with check (bucket_id='avatars' and exists(select from public.profiles where id=(select auth.uid()) and role='admin'));
-- Solo el servidor comprueba la publicación, incluida la autoría del objeto.
create function public.atlas_published_file(b text, k text) returns boolean
language sql stable security invoker set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select from storage.objects o
    where o.bucket_id=b and o.name=k and (b='document_attachments' or (b='documents' and k like 'documents/%'))
      and exists (select from public.documents d where d.is_public and (
        (d.created_by::text=o.owner_id and d.file_url='/api/files/'||b||'/'||k)
        or exists (select from public.document_attachments a where a.document_id=d.id
          and a.uploaded_by::text=o.owner_id and a.file_url='/api/files/'||b||'/'||k)
      ))
  )
$$;
revoke execute on function public.atlas_published_file(text,text) from public,anon,authenticated;
grant execute on function public.atlas_published_file(text,text) to service_role;
notify pgrst, 'reload schema';
commit;
