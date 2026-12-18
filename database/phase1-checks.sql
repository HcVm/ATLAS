-- Solo lectura. Ejecutar antes de la migración y repetir tras las pruebas en una copia.
begin read only;
select company_id, sale_number, count(*) from public.sales
 where sale_number <> '' group by company_id, sale_number having count(*) > 1;
select company_id, quotation_number, count(*) from public.quotations
 where quotation_number <> '' group by company_id, quotation_number having count(*) > 1;
select delivery_id, count(*) from public.collection_tracking
 group by delivery_id having count(*) > 1;
select d.id, d.sale_id from public.deliveries d
 where d.delivery_status = 'signed_guide' and not exists
 (select from public.collection_tracking c where c.delivery_id = d.id and c.sale_id = d.sale_id);
select company_id, id, current_stock from public.products where current_stock < 0;
select event_object_table, trigger_name, event_manipulation, action_statement
 from information_schema.triggers where event_object_schema = 'public'
 and event_object_table in ('sales','sale_items','quotations','quotation_items','products','inventory_movements',
 'deliveries','delivery_status_history','collection_tracking','product_lots','product_serials');
select tablename, policyname, cmd, roles from pg_policies where schemaname = 'public'
 and tablename in ('companies','sales','sale_items','quotations','quotation_items','products','inventory_movements',
 'deliveries','delivery_status_history','collection_tracking','product_lots','product_serials');
select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname = 'generate_lot_number';
commit;
