begin;
do $guard$
begin
  if not exists(select from supabase_migrations.schema_migrations
    where version='20261218163513' and name='atlas_demo_policy_compatibility')
    then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

alter table public.user_settings
  add column notifications_movements boolean not null default true,
  add column notifications_sales boolean not null default false;
alter table public.user_settings enable row level security;
revoke all on public.user_settings from public, anon, authenticated;
grant select, delete on public.user_settings to authenticated;
-- PostgREST incluye la clave de conflicto en las columnas de actualización.
grant insert (user_id,notifications_email,notifications_push,notifications_document_updates,
  notifications_movements,notifications_sales),
  update (user_id,notifications_email,notifications_push,notifications_document_updates,
  notifications_movements,notifications_sales)
  on public.user_settings to authenticated;
create policy atlas_own_settings on public.user_settings for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

-- Numeración por RPC, sin escritura directa de contadores desde el cliente.
revoke insert, update, delete, truncate, references, trigger
  on public.document_number_sequences from public, anon, authenticated;

-- Estos dos predicados solo necesitan filas visibles para el invocador.
create or replace function public.is_hr_admin_or_manager() returns boolean
language sql stable security invoker set search_path='' as $$
  select public.is_admin(auth.uid()) or exists(
    select from public.profiles p join public.departments d
      on d.id=p.department_id and d.company_id=p.company_id
    where p.id=auth.uid() and d.name ilike any(array[
      '%recursos humanos%', '%rrhh%', '%administraci%', '%gerencia%']))
$$;
create or replace function public.is_ticket_closed(ticket_uuid uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select from public.support_tickets t where t.id=ticket_uuid and t.status='closed')
$$;

-- Las reglas de RR. HH. existentes se intersectan con los perfiles de la empresa.
create policy atlas_employee_scope on public.hr_employee_details as restrictive for all to authenticated
  using ((select public.is_admin(auth.uid())) or exists(
    select from public.profiles p where p.id=hr_employee_details.id
      and p.company_id=(select atlas_private.my_company())));
create policy atlas_leave_scope on public.hr_leave_requests as restrictive for all to authenticated
  using ((select public.is_admin(auth.uid())) or exists(
    select from public.profiles p where p.id=hr_leave_requests.profile_id
      and p.company_id=(select atlas_private.my_company())));

-- Un ticket no visible tampoco se considera abierto. Exigir padre, autor y estado a la vez.
create policy atlas_comment_ticket on public.support_comments as restrictive for all to authenticated
  using (exists(select from public.support_tickets t where t.id=support_comments.ticket_id));
create policy atlas_attachment_ticket on public.support_attachments as restrictive for all to authenticated
  using (exists(select from public.support_tickets t where t.id=support_attachments.ticket_id));
drop policy "Prevent comments on closed tickets" on public.support_comments;
drop policy "Prevent attachments on closed tickets" on public.support_attachments;
create policy atlas_comment_author on public.support_comments as restrictive for insert to authenticated
  with check (user_id=(select auth.uid()) and not public.is_ticket_closed(ticket_id));
create policy atlas_attachment_author on public.support_attachments as restrictive for insert to authenticated
  with check (uploaded_by=(select auth.uid()) and not public.is_ticket_closed(ticket_id)
    and (comment_id is null or exists(select from public.support_comments c
      where c.id=support_attachments.comment_id and c.ticket_id=support_attachments.ticket_id)));
commit;
