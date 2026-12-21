begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- El disparador de collection_notes actualiza la venta. Serializar la lectura
-- y el alta impide que una nota sobrescriba el estado de otra sesión.
create function public.atlas_add_collection_note(
  p_id uuid, p_tracking uuid, p_sale uuid, p_expected text, p_requested text, p_note jsonb
) returns jsonb language plpgsql security invoker
set search_path = pg_catalog, pg_temp set timezone = 'America/Lima'
as $note$
declare
  actual text;
  target text;
  prior public.collection_notes%rowtype;
begin
  if not exists (
    select from public.profiles p left join public.departments d on d.id=p.department_id
    where p.id=auth.uid() and (p.role in ('admin','supervisor') or lower(trim(d.name)) in
      ('contabilidad','administración','administracion','cobranzas','cobranza','ventas','operaciones'))
  ) then raise exception 'Sin acceso a cobranzas'; end if;

  select s.sale_status into strict actual
  from public.sales s join public.collection_tracking c on c.sale_id=s.id
  where s.id=p_sale and c.id=p_tracking and s.sale_date >= date '2026-01-01'
  for update of s;

  select * into prior from public.collection_notes where id=p_id;
  if found then
    if prior.sale_id is distinct from p_sale or prior.collection_tracking_id is distinct from p_tracking
      or prior.action_taken is distinct from p_note->>'action_taken'
      or prior.attended_by is distinct from p_note->>'attended_by'
      or prior.instructions_given is distinct from p_note->>'instructions_given'
      or prior.next_steps is distinct from p_note->>'next_steps'
      or prior.notes is distinct from p_note->>'notes'
      or (p_requested is not null and prior.collection_sale_status is distinct from p_requested)
    then raise exception 'El identificador ya corresponde a otra nota'; end if;
    return jsonb_build_object('saved',true,'status',actual);
  end if;

  -- Una nota sin cambio explícito conserva el último estado confirmado.
  if p_requested is not null and actual is distinct from p_expected and actual is distinct from p_requested then
    return jsonb_build_object('saved',false,'status',actual);
  end if;
  target := coalesce(p_requested,actual);
  if target is null or target not in ('comprometido','devengado','girado','firmado') then
    raise exception 'El estado de la venta no admite notas de seguimiento';
  end if;
  insert into public.collection_notes(id,collection_tracking_id,sale_id,collection_sale_status,
    attended_by,action_taken,instructions_given,next_steps,notes)
  values(p_id,p_tracking,p_sale,target,p_note->>'attended_by',p_note->>'action_taken',
    p_note->>'instructions_given',p_note->>'next_steps',p_note->>'notes');
  return jsonb_build_object('saved',true,'status',target);
end;
$note$;
revoke execute on function public.atlas_add_collection_note(uuid,uuid,uuid,text,text,jsonb) from public,anon;
grant execute on function public.atlas_add_collection_note(uuid,uuid,uuid,text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
