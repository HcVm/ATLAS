const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { PGlite } = require("@electric-sql/pglite")

test("Ventas y cotizaciones: ejercicio, paginación, búsqueda, permisos y datos de detalle", async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const company = "10000000-0000-0000-0000-000000000001"
  const actor = "20000000-0000-0000-0000-000000000001"
  const voucher = "30000000-0000-0000-0000-000000000001"
  await db.exec(`
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text,name text);
    insert into supabase_migrations.schema_migrations values ('20261218163513','atlas_demo_policy_compatibility');
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$select '${actor}'::uuid$$;
    create table profiles(id uuid,full_name text,department_id int,role text);
    create table departments(id int,name text);
    insert into departments values(1,'Ventas');
    insert into profiles values('${actor}','Demo',1,'admin');
    create table sales_entities(id int,name text,ruc text,fiscal_address text,client_type text);
    insert into sales_entities values(1,'Entidad','12345','Centro','public');
    create table sales(id int primary key,sale_number text,entity_id int,company_id uuid,created_by uuid,
      sale_date timestamptz,total_sale numeric,sale_status text,quotation_code text,
      is_multi_product boolean,warranty_number text,linked_warranty_number text);
    insert into sales select n,'VEN-'||n,1,case when n=1204 then gen_random_uuid() else '${company}'::uuid end,
      case when n=5 then auth.uid() else gen_random_uuid() end,
      case when n=1 then '2026-01-01 04:59:59+00' when n=1203 then '2027-01-01 05:00+00'
        else '2027-01-01 04:59:59.999+00' end::timestamptz,
      10,case when n=3 then 'rechazada' when n=4 then 'firmado' else 'comprometido' end,
      'COT-'||n,n=5,'G-'||n,'L-'||n from generate_series(1,1204) n;
    create view sales_with_items as select * from sales;
    alter table sales_entities add column executing_unit text;
    alter table sales add column delivery_start_date date, add column delivery_end_date date,
      add column final_destination text, add column payment_method text, add column warehouse_manager text,
      add column physical_order text, add column ocam text, add column exp_siaf text, add column project_meta text,
      add column observations text, add column created_at timestamptz, add column updated_at timestamptz,
      add column internal_only text default 'privado';
    create table sale_items(sale_id int,product_name text,product_code text,quantity int default 1);
    insert into sale_items values(5,'Monitor'),(5,'Teclado');
    insert into sale_items values(6,'Cable','B1',3);
    create table deliveries(sale_id int,delivery_status text);
    insert into deliveries values(2,'delivered'),(2,'signed_guide'),(5,'delivered'),(5,'pending');
    create table payment_vouchers(id uuid,sale_id int,uploaded_by uuid,status text,admin_confirmed boolean,
      accounting_confirmed boolean,file_name text,file_url text,uploaded_at timestamptz,notes text);
    insert into payment_vouchers(id,sale_id,uploaded_by,status) values('${voucher}',5,auth.uid(),'confirmed');
    create table quotations as select id,company_id,created_by,sale_date quotation_date,quotation_code quotation_number,
      entity_id,'Entidad' entity_name,'12345' entity_ruc,'Demo' company_name,'Persona' contact_person,
      case when id=5 then 'approved' else 'sent' end status from sales;
    create table quotation_items(id int,quotation_id int,product_name text,product_description text,product_brand text,
      product_code text,offer_total_with_tax numeric,platform_total numeric,created_at timestamptz,
      item_commission_amount numeric,reference_image_url text);
    create index on quotation_items(quotation_id);
    insert into quotation_items values(1,5,'Monitor','Pantalla','Marca','A1',0,100,now(),3,'image'),
      (2,5,'Teclado','USB','Marca2','B2',50,90,now(),5,null),
      (3,6,'Cable','HDMI','Marca','A3',null,25,now(),0,null);
  `)
  await db.exec(readFileSync("database/20261219000453_atlas_edu_commercial_pages.sql","utf8"))
  await db.exec(readFileSync("database/20261221153941_atlas_edu_commercial_stages.sql","utf8"))
  await db.exec(readFileSync("database/20261223153650_atlas_edu_sales_performance.sql","utf8"))
  await db.exec(readFileSync("database/20261223154907_atlas_edu_sales_plan.sql","utf8"))
  const load = async (module, search="", page=1, own=false, year=2026, target=null, stage="all") => {
    const args = [company,year,search,page,own,stage]
    if (target) args.push(target)
    const params = args.map((_,i) => "$"+(i+1)).join(",")
    return (await db.query("select atlas_"+module+"_page_v2("+params+") data",args)).rows[0].data
  }
  for (const m of ["sales","quotations"]) {
    const first=await load(m)
    assert.equal(first.total,1201)
    assert.equal(first.rows.length,25)
    assert.equal(first.rows[0].id,1202)
    assert.equal((await load(m,"",2)).rows[0].id,1177)
    assert.deepEqual((await load(m,"",999)).rows.map(r=>r.id),[2])
    assert.equal((await load(m,"",1,false,2025)).total,1)
    assert.equal((await load(m,"",1,false,2027)).total,1)
    assert.equal((await load(m,"12345")).total,1201)
    assert.equal((await load(m,"%_")).total,0)
    assert.equal((await load(m,"",1,true)).total,1)
    const matched=await load(m,"teCLAdo")
    assert.deepEqual(matched.stats,first.stats)
    assert.equal(matched.total,1)
    assert.equal(matched.rows[0].profiles.full_name,"Demo")
  }
  for (const [module,stage,id,amount] of [["sales","rechazada",3,10],["quotations","approved",5,150]]) {
    const filtered=await load(module,"",20,false,2026,null,stage)
    assert.equal(filtered.page,1)
    assert.equal(filtered.total,1)
    assert.deepEqual(filtered.rows.map(row=>row.id),[id])
    assert.deepEqual(filtered.stages[stage],{count:1,amount})
    assert.deepEqual(filtered.stages.all,{count:1201,amount:module==="sales"?12010:175})
    const search=await load(module,"Monitor",1,true,2026,null,stage)
    assert.equal(search.stages.all.count,1)
    assert.equal(search.total,module==="sales"?0:1)
    assert.deepEqual((await load(module,"nonexistent")).stages,{all:{count:0,amount:0}})
  }
  const sale=await load("sales","",1,false,2026,voucher)
  const multi=sale.rows[0]
  assert.deepEqual([multi.display_product_name,multi.display_product_code,multi.total_items,multi.total_quantity],
    ["Múltiples productos","MULTI",2,2])
  for (const key of ["internal_only","company_id","company_ruc","company_name","quotation_id"])
    assert.equal(Object.hasOwn(multi,key),false)
  const single=(await load("sales","Cable")).rows[0]
  assert.deepEqual([single.display_product_name,single.display_product_code,single.total_items,single.total_quantity],
    ["Cable","B1",1,3])
  const empty=(await load("sales")).rows[0]
  assert.deepEqual([empty.display_product_name,empty.display_product_code,empty.total_items,empty.total_quantity],
    [null,null,0,0])
  assert.equal(sale.rows[0].payment_vouchers[0].id,voucher)
  assert.equal(sale.rows[0].warranty_number,"G-5")
  assert.equal(sale.rows[0].linked_warranty_number,"L-5")
  assert.deepEqual(sale.stats,{totalSales:1201,totalAmount:12010,averageTicket:10,pendingDeliveries:1198})
  const quote=await load("quotations","marca2")
  assert.equal(quote.stats.totalQuotedAmount,175)
  assert.equal(quote.stats.approvedQuotations,1)
  assert.equal(quote.rows[0].quotation_items.length,2)
  assert.equal(quote.rows[0].quotation_items[0].item_commission_amount,3)
  assert.equal(quote.rows[0].sales_entities.fiscal_address,"Centro")
  for (const s of ["usb","B2","Persona","Demo","cot-1202"]) assert.ok((await load("quotations",s)).total>0)
  await db.exec("update profiles set role='user'")
  for (const m of ["sales","quotations"]) assert.equal((await load(m)).total,1)
  await db.exec("update departments set name='Contabilidad'")
  assert.equal((await load("sales")).total,1201)
  assert.equal((await load("quotations")).total,0)
})
