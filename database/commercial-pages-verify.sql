begin;
-- Exclusivo de ATLASedu. Exige la migración de la copia de desarrollo.
do $guard$
begin
  if not exists (select from supabase_migrations.schema_migrations
    where version = '20261218163513' and name = 'atlas_demo_policy_compatibility')
  then raise exception 'Falta la marca del entorno ATLASedu'; end if;
end $guard$;
do $verify$
declare
  u record; r jsonb; n int; checks int:=0; amount numeric; pending int; own boolean;
begin
  for u in select p.id,p.company_id,p.role,d.name dept,a.raw_app_meta_data meta from public.profiles p
    join public.departments d on d.id=p.department_id join auth.users a on a.id=p.id
    where a.raw_app_meta_data->>'atlas_demo'='true' loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated','app_metadata',u.meta)::text,true);
    set local role authenticated;
    foreach own in array array[true,false] loop
      r:=public.atlas_sales_page(u.company_id,2026,'',1,own);
      select count(*),coalesce(sum(total_sale),0),count(*) filter(where sale_status is distinct from 'rechazada' and (
        exists(select from public.deliveries d where d.sale_id=s.id and d.delivery_status not in ('delivered','cancelled','signed_guide'))
        or (sale_status is distinct from 'firmado' and not exists(select from public.deliveries d where d.sale_id=s.id))))
        into n,amount,pending from public.sales s where company_id=u.company_id and sale_date>='2026-01-01 00:00-05'
        and sale_date<'2027-01-01 00:00-05' and (not own or created_by=u.id)
        and (u.role in ('admin','supervisor') or u.dept in
          ('Administración','Operaciones','Jefatura de Ventas','Contabilidad','Acuerdos Marco','acuerdos marco')
          or (u.dept='Ventas' and created_by=u.id));
      if n<>(r->>'total')::int or amount<>(r#>>'{stats,totalAmount}')::numeric or pending<>(r#>>'{stats,pendingDeliveries}')::int
        or jsonb_array_length(r->'rows')<>least(n,25) then raise exception 'Ventas % %',u.dept,own; end if;
      r:=public.atlas_quotations_page(u.company_id,2026,'',1,own);
      select count(distinct q.id),coalesce(sum(coalesce(nullif(i.offer_total_with_tax,0),i.platform_total,0)),0)
        into n,amount from public.quotations q left join public.quotation_items i on i.quotation_id=q.id
        where q.company_id=u.company_id and quotation_date>='2026-01-01 00:00-05' and quotation_date<'2027-01-01 00:00-05'
        and (not own or q.created_by=u.id) and (u.role in ('admin','supervisor')
          or u.dept in ('Administración','Operaciones','Jefatura de Ventas') or (u.dept='Ventas' and q.created_by=u.id));
      if n<>(r->>'total')::int or amount<>(r#>>'{stats,totalQuotedAmount}')::numeric
        or jsonb_array_length(r->'rows')<>least(n,25) then raise exception 'Cotizaciones % %',u.dept,own; end if;
      checks:=checks+2;
    end loop;
    reset role;
  end loop;
  if checks<32 then raise exception 'Faltan cuentas'; end if;
end $verify$;
select 'ok' result;
rollback;
