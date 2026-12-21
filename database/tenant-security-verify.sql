begin;
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;

do $test$
declare u record; other_company uuid; foreign_product uuid; own_sale uuid; companies uuid[]:='{}';
begin
  if exists(select from pg_proc where pronamespace='public'::regnamespace and prosecdef
    and (has_function_privilege('anon',oid,'execute') or
      (has_function_privilege('authenticated',oid,'execute') and oid not in (
        'public.is_admin(uuid)'::regprocedure,'public.is_hr_admin_or_manager()'::regprocedure,
        'public.is_ticket_closed(uuid)'::regprocedure,
        'public.generate_document_number(uuid,uuid,uuid)'::regprocedure))))
    then raise exception 'Permisos de funciones inesperados'; end if;

  for u in select p.id,p.company_id,p.department_id,a.raw_app_meta_data meta
    from public.profiles p join auth.users a on a.id=p.id
    join public.departments d on d.id=p.department_id
    where a.raw_app_meta_data->>'atlas_demo'='true' and p.role<>'admin' and d.name='Ventas'
  loop
    select company_id,id into strict other_company,foreign_product from public.products
      where company_id<>u.company_id limit 1;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','app_metadata',u.meta)::text,true);
    set local role authenticated;
    if atlas_private.my_company() is distinct from u.company_id
      or not exists(select from public.profiles where id=u.id)
      or exists(select from public.profiles where company_id is distinct from u.company_id)
      or exists(select from public.departments where company_id is distinct from u.company_id)
      or exists(select from public.sales where company_id is distinct from u.company_id)
      or exists(select from public.quotations where company_id is distinct from u.company_id)
      or exists(select from public.sale_items i where not exists(select from public.sales s where s.id=i.sale_id))
      or exists(select from public.quotation_items i where not exists(select from public.quotations q where q.id=i.quotation_id))
      then raise exception 'Visibilidad incorrecta'; end if;

    select id into strict own_sale from public.sales where company_id=u.company_id limit 1;
    perform public.generate_document_number(u.company_id,u.department_id,u.id);
    begin
      perform public.generate_document_number(other_company,u.department_id,u.id);
      raise exception 'Numeración ajena aceptada';
    exception when insufficient_privilege then null; end;
    begin
      update public.sales set product_id=foreign_product where id=own_sale;
      raise exception 'Se esperaba el rechazo explícito del producto ajeno';
    exception when insufficient_privilege then
      if sqlerrm<>'Producto fuera de empresa' then raise; end if;
    end;
    begin
      update public.profiles set company_id=other_company where id=u.id;
      if found then raise exception 'Reasignación propia de empresa'; end if;
    exception when insufficient_privilege then null; end;
    reset role;
    companies:=array_append(companies,u.company_id);
  end loop;
  if (select count(distinct c) from unnest(companies) c)<2 then raise exception 'Faltan empresas demo'; end if;
end $test$;
select 'ok' as tenant_security;
rollback;
