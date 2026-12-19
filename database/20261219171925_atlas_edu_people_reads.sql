begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;


create index atlas_profiles_department_company on public.profiles(department_id,company_id);
create index atlas_hr_files_recent on public.hr_documents(profile_id,created_at desc,id desc);

-- Alcance general del panel, limitado por las políticas de cada tabla.
create function public.atlas_hr_summary()
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp
set timezone='America/Lima' as $$
with daily as (
  select attendance_date,count(*) present,count(*) filter(where is_late) late
  from public.attendance where attendance_date between current_date-4 and current_date group by attendance_date
), recent as (
  select f.id,f.name,f.created_at,jsonb_build_object('full_name',p.full_name) profiles
  from public.hr_documents f left join public.profiles p on p.id=f.profile_id
  order by f.created_at desc,f.id desc limit 5
)
select jsonb_build_object('activeEmployees',(select count(*) from public.profiles),
  'days',(select jsonb_agg(jsonb_build_object('date',current_date-i,'present',coalesce(d.present,0),
    'late',coalesce(d.late,0)) order by i desc) from generate_series(0,4) i
    left join daily d on d.attendance_date=current_date-i),
  'documents',coalesce((select jsonb_agg(to_jsonb(r) order by created_at desc,id desc) from recent r),'[]'::jsonb));
$$;

-- Personal se asigna por el departamento. Los datos privados se consultan al abrir la ficha.
create function public.atlas_personnel_page(p_company uuid,p_search text,p_page int,p_status text)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
with directory as materialized (
  select p.id,p.full_name,p.email,d.name department,coalesce(e.status::text,'active') status
  from public.profiles p join public.departments d on d.id=p.department_id
  left join public.hr_employee_details e on e.id=p.id
  where d.company_id=p_company
), matches as materialized (
  select id,full_name from directory where (p_status='all' or status=p_status)
    and (p_search='' or strpos(lower(full_name),lower(p_search))>0 or strpos(lower(email),lower(p_search))>0
      or strpos(lower(department),lower(p_search))>0)
), bounds as (
  select count(*) total,least(greatest(1,p_page),greatest(1,(count(*)+24)/25)) page from matches
), chosen as (
  select id from matches order by full_name,id limit 25 offset (select (page-1)*25 from bounds)
), detail as (
  select p.id,p.full_name,p.email,p.avatar_url,p.phone,p.role,p.department_id,
    jsonb_build_object('name',d.department) departments,
    jsonb_build_object('status',d.status,'job_title',e.job_title,'start_date',e.start_date) hr_employee_details
  from chosen x join directory d using(id) join public.profiles p on p.id=x.id
  left join public.hr_employee_details e on e.id=x.id
)
select jsonb_build_object('total',total,'page',page,
  'stats',(select jsonb_build_object('total',count(*),'active',count(*) filter(where status='active'),
    'onLeave',count(*) filter(where status='on_leave'),'terminated',count(*) filter(where status='terminated')) from directory),
  'rows',coalesce((select jsonb_agg(to_jsonb(r) order by full_name,id) from detail r),'[]'::jsonb))
from bounds;
$$;

create function public.atlas_users_page(p_company uuid,p_search text,p_page int)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
with matches as materialized (
  select p.id,p.full_name,p.email,p.avatar_url,p.role,p.created_at,
    case when d.id is not null then jsonb_build_object('name',d.name) end departments,
    case when c.id is not null then jsonb_build_object('id',c.id,'name',c.name,'code',c.code,'color',c.color) end companies
  from public.profiles p left join public.departments d on d.id=p.department_id
  left join public.companies c on c.id=p.company_id
  where (p_company is null or p.company_id=p_company) and (p_search=''
    or strpos(lower(p.full_name),lower(p_search))>0 or strpos(lower(p.email),lower(p_search))>0
    or strpos(lower(d.name),lower(p_search))>0 or strpos(lower(c.name),lower(p_search))>0
    or strpos(lower(c.code),lower(p_search))>0)
), bounds as (
  select count(*) total,least(greatest(1,p_page),greatest(1,(count(*)+24)/25)) page from matches
), chosen as (
  select * from matches order by created_at desc,id limit 25 offset (select (page-1)*25 from bounds)
)
select jsonb_build_object('total',total,'page',page,
  'rows',coalesce((select jsonb_agg(to_jsonb(r) order by created_at desc,id) from chosen r),'[]'::jsonb))
from bounds where exists(select from public.profiles where id=(select auth.uid()) and role::text in ('admin','support'));
$$;

create function public.atlas_departments_page(p_company uuid,p_search text,p_page int)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
with matches as materialized (
  select d.id,d.name,d.description,d.created_at,d.color,c.name company_name,
    count(*) over(partition by c.id) "groupTotal",
    case when c.id is not null then jsonb_build_object('id',c.id,'name',c.name,'code',c.code) end companies
  from public.departments d left join public.companies c on c.id=d.company_id
  where (p_company is null or d.company_id=p_company)
    and (p_search='' or strpos(lower(d.name),lower(p_search))>0 or strpos(lower(d.description),lower(p_search))>0)
), bounds as (
  select count(*) total,least(greatest(1,p_page),greatest(1,(count(*)+24)/25)) page from matches
), chosen as (
  select * from matches order by company_name nulls last,name,id limit 25 offset (select (page-1)*25 from bounds)
), members as (
  select department_id,count(*) n from public.profiles p join chosen d on p.department_id=d.id
  where p_company is null or p.company_id=p_company group by department_id
)
select jsonb_build_object('total',total,'page',page,
  'rows',coalesce((select jsonb_agg((to_jsonb(r)-'company_name')||jsonb_build_object('userCount',coalesce(m.n,0))
    order by r.company_name nulls last,r.name,r.id) from chosen r left join members m on m.department_id=r.id),'[]'::jsonb))
from bounds where exists(select from public.profiles where id=(select auth.uid()) and role::text='admin');
$$;

revoke execute on function public.atlas_hr_summary(),public.atlas_users_page(uuid,text,int),
  public.atlas_personnel_page(uuid,text,int,text),public.atlas_departments_page(uuid,text,int) from public,anon;
grant execute on function public.atlas_hr_summary(),public.atlas_users_page(uuid,text,int),
  public.atlas_personnel_page(uuid,text,int,text),public.atlas_departments_page(uuid,text,int) to authenticated;
notify pgrst,'reload schema';
commit;
