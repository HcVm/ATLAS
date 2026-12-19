begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

-- Bandeja anual. El historial completo sigue disponible en el detalle.
create function public.atlas_documents_page(p_company uuid,p_year int,p_filter jsonb,p_page int,p_size int)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
with actor as (
  select id,role,department_id,case when role='admin' then p_company else company_id end company_id
  from public.profiles where id=(select auth.uid())
), visible as materialized (
  select d.id,d.title,d.description,d.document_number,d.created_at,d.status,d.created_by,d.current_department_id,
    m.arrived, d.current_department_id=a.department_id and d.status::text not in ('completed','cancelled')
      and coalesce(m.arrived,d.created_at)<=(p_filter->>'urgentBefore')::timestamp urgent
  from public.documents d cross join actor a
  left join lateral (
    select max(created_at) filter(where to_department_id=d.current_department_id) arrived,
      bool_or(a.department_id in (from_department_id,to_department_id)) involved
    from public.document_movements where document_id=d.id
  ) m on true
  where d.created_at>=make_date(p_year,1,1) and d.created_at<make_date(p_year+1,1,1)
    and ((a.role='admin' and p_company is null) or d.company_id=a.company_id)
    and (a.role='admin' or a.department_id is null or d.created_by=a.id or d.current_department_id=a.department_id or m.involved)
), matches as materialized (
  select id,row_number() over(order by
    case when p_filter->>'sort'='title_asc' then title end asc,
    case when p_filter->>'sort'='title_desc' then title end desc,
    case when p_filter->>'sort'='date_asc' then created_at end asc,
    created_at desc,id) pos
  from visible where (coalesce(p_filter->>'department','all')='all' or current_department_id=nullif(p_filter->>'department','all')::uuid)
    and (coalesce(p_filter->>'status','all')='all' or status::text=p_filter->>'status'
      or (p_filter->>'status'='urgent' and urgent))
    and (p_filter->>'start' is null or created_at>=(p_filter->>'start')::date)
    and (p_filter->>'end' is null or created_at<(p_filter->>'end')::date+1)
    and (coalesce(p_filter->>'search','')='' or strpos(lower(title),lower(p_filter->>'search'))>0
      or strpos(lower(document_number),lower(p_filter->>'search'))>0 or strpos(lower(description),lower(p_filter->>'search'))>0)
), bounds as (
  select count(*) total,case when p_size=9 then 9 else 10 end size from matches
), paging as (
  select *,least(greatest(1,p_page),greatest(1,(total+size-1)/size)) page from bounds
)
select jsonb_build_object('page',page,'total',total,
  'stats',(select jsonb_build_object('total',count(*),'pending',count(*) filter(where status='pending'),
    'completed',count(*) filter(where status='completed'),'urgent',count(*) filter(where urgent)) from visible),
  'rows',coalesce((select jsonb_agg((to_jsonb(v)-'urgent')||jsonb_build_object(
    'profiles',jsonb_build_object('full_name',u.full_name,'departments',jsonb_build_object('name',origin.name)),
    'departments',jsonb_build_object('name',dest.name)) order by x.pos)
    from matches x join visible v using(id)
    left join public.profiles u on u.id=v.created_by
    left join public.departments origin on origin.id=u.department_id
    left join public.departments dest on dest.id=v.current_department_id
    where x.pos>(page-1)*size and x.pos<=page*size),'[]'::jsonb))
from paging;
$$;

-- Período completo en lotes. El calendario semanal conserva el alcance de RLS.
create function public.atlas_attendance_batch(p_company uuid,p_start date,p_end date,p_offset int)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
select coalesce(jsonb_agg(to_jsonb(r) order by r.attendance_date desc,r.id),'[]'::jsonb)
from (
  select t.id,t.user_id,t.attendance_date,t.check_in_time,t.check_out_time,t.lunch_start_time,t.lunch_end_time,
    t.is_late,t.late_minutes,t.worked_hours,t.check_in_location,t.check_out_location,t.notes,
    case when p.id is not null then jsonb_build_object('full_name',p.full_name,'email',p.email,
      'avatar_url',p.avatar_url,'departments',jsonb_build_object('name',d.name)) end profiles
  from public.attendance t
  left join public.profiles p on p.id=t.user_id and (p_company is null or p.company_id=p_company)
  left join public.departments d on d.id=p.department_id
  where t.attendance_date between p_start and p_end and (p_company is null or t.company_id=p_company)
  order by t.attendance_date desc,t.id limit 500 offset greatest(0,p_offset)
) r;
$$;

create function public.atlas_notification_page(p_company uuid,p_tab text,p_page int)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
with mine as materialized (
  select id,read,created_at from public.notifications
  where user_id=(select auth.uid()) and (p_company is null or company_id=p_company)
), counts as (
  select count(*) total,count(*) filter(where read) seen,count(*) filter(where not read) unread from mine
), bounds as (
  select *,least(greatest(p_page,1),greatest(1,((case p_tab when 'read' then seen when 'unread' then unread else total end)+24)/25)) page
  from counts
)
select jsonb_build_object('counts',jsonb_build_object('all',total,'unread',unread,'read',seen),'page',page,
  'rows',coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id desc)
    from (select id from mine where p_tab='all' or read=(p_tab='read')
      order by created_at desc,id desc limit 25 offset (page-1)*25) x join public.notifications n using(id)),'[]'::jsonb))
from bounds;
$$;

create index atlas_chat_messages_recent on public.chat_messages(conversation_id,created_at desc,id desc);

-- Uso exclusivo de la ruta de servidor después de verificar la sesión.
create function public.atlas_chat_inbox(p_user uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object(
  'participants',coalesce((select jsonb_agg(jsonb_build_object('user_id',p.id,'full_name',p.full_name,
      'avatar_url',p.avatar_url,'email',p.email,'company_id',p.company_id,
      'company',case when co.id is not null then jsonb_build_object('name',co.name,'code',co.code,'color',co.color) end)
      order by p.id)
    from public.chat_participants cp join public.profiles p on p.id=cp.user_id
    left join public.companies co on co.id=p.company_id
    where cp.conversation_id=c.id and cp.is_active),'[]'::jsonb),
  'unread_count',(select count(*) from public.chat_messages m where m.conversation_id=c.id and m.sender_id<>p_user
    and m.created_at>coalesce(me.last_read_at,c.created_at)),
  'last_message',(select to_jsonb(m)||jsonb_build_object('sender',case when p.id is not null then
    jsonb_build_object('id',p.id,'full_name',p.full_name,'avatar_url',p.avatar_url) end)
    from public.chat_messages m left join public.profiles p on p.id=m.sender_id
    where m.conversation_id=c.id order by m.created_at desc,m.id desc limit 1))
  order by c.last_message_at desc,c.id),'[]'::jsonb)
from public.chat_participants me join public.chat_conversations c on c.id=me.conversation_id
where me.user_id=p_user and me.is_active and not exists(
  select from public.chat_conversation_deletions x where x.user_id=p_user and x.conversation_id=c.id);
$$;

revoke execute on function public.atlas_chat_inbox(uuid) from public,anon,authenticated;
grant execute on function public.atlas_chat_inbox(uuid) to service_role;
revoke execute on function public.atlas_documents_page(uuid,int,jsonb,int,int),
  public.atlas_attendance_batch(uuid,date,date,int),public.atlas_notification_page(uuid,text,int) from public,anon;
grant execute on function public.atlas_documents_page(uuid,int,jsonb,int,int),
  public.atlas_attendance_batch(uuid,date,date,int),public.atlas_notification_page(uuid,text,int) to authenticated;
notify pgrst,'reload schema';
commit;
