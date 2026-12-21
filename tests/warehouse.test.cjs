const { test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { PGlite } = require("@electric-sql/pglite")
const { movementRange, collectWarehouseRows } = require("../lib/warehouse-pages.ts")

const db = new PGlite()
const company = "00000000-0000-0000-0000-000000000001"
const other = "00000000-0000-0000-0000-000000000002"
const actor = "00000000-0000-0000-0000-000000000003"
const dept = "00000000-0000-0000-0000-000000000004"

before(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text,name text);
    insert into supabase_migrations.schema_migrations values('20261218163513','atlas_demo_policy_compatibility');
    create schema auth;
    create function auth.uid() returns uuid language sql as $$ select '${actor}'::uuid $$;
    create table profiles(id uuid, role text, company_id uuid, department_id uuid, full_name text);
    insert into profiles values ('${actor}','user','${company}','${dept}','Ana');
    create table departments(id uuid,name text,color text);
    insert into departments values ('${dept}','Ventas','blue');
    create table brands(id uuid,name text,color text,company_id uuid);
    insert into brands values ('${dept}','A','blue','${company}');
    create table product_categories(like brands);
    create table products(id uuid primary key, company_id uuid, name text, code text, barcode text,
      description text, unit_of_measure text, minimum_stock int,current_stock int,cost_price numeric,
      sale_price numeric, location text,is_active boolean,brand_id uuid,category_id uuid);
    insert into products(id,company_id,name,code,barcode,minimum_stock,current_stock,cost_price,is_active,brand_id)
      select md5(n::text)::uuid,'${company}','Modelo','P-'||n,'B-'||n,1,n%3,10,n<>1203,
        case when n=1 then '${dept}'::uuid end from generate_series(1,1203) n;
    insert into products(id,company_id,name,is_active) values ('${other}','${other}','Externo',true);
    create table inventory_movements(id uuid primary key, company_id uuid, product_id uuid, movement_type text,
      quantity int, sale_price numeric, entry_price numeric, exit_price numeric,total_amount numeric,
      purchase_order_number text,destination_entity_name text,destination_address text,destination_department_id uuid,
      supplier text,reason text,notes text,movement_date timestamp,created_at timestamp,created_by uuid);
    insert into inventory_movements(id,company_id,product_id,movement_type,movement_date,created_at,supplier)
      select id,company_id,id,'entrada',case when code='P-1' then '2026-12-18 23:59:59.999999'::timestamp
        else '2026-12-19'::timestamp end,now(),'Proveedor' from products;
    create table inventory_movement_attachments(id uuid,movement_id uuid,created_at timestamp);
    insert into inventory_movement_attachments values (gen_random_uuid(),md5('1')::uuid,now());
    create table peru_departments(id uuid,name text);
    create table attendance(company_id uuid, attendance_date date, is_late boolean);
    create table documents(id uuid,title text,document_number text,status text,created_at timestamp,
      company_id uuid,created_by uuid,current_department_id uuid);
    insert into documents
      select md5(n::text)::uuid,'Doc '||n,n::text,'pending',timestamp '2026-11-01'+n*interval '1 day',
        case when n=10 then '${other}'::uuid else '${company}'::uuid end,
        case when n=8 then '${actor}'::uuid end,case when n<>9 and n<>8 then '${dept}'::uuid end
      from generate_series(1,10) n;
    create table document_movements(id uuid,document_id uuid,notes text,created_at timestamp,
      from_department_id uuid,to_department_id uuid,moved_by uuid);
    insert into document_movements select id,id,title,created_at,current_department_id,null,created_by from documents;
  `)
  await db.exec(readFileSync("database/20261219035402_atlas_edu_warehouse_dashboard.sql", "utf8"))
  await db.exec(readFileSync("database/20261221154522_atlas_edu_stock_counts.sql", "utf8"))
})
after(() => db.close())

async function query(name, args) {
  const placeholders = args.map((_, i) => "$" + (i+1)).join(",")
  return (await db.query(`select atlas_${name}(${placeholders}) as result`, args)).rows[0].result
}
const list = (name, filters = {}, page = 1, exporting = false, id = company) =>
  query(name + "_page", [id, JSON.stringify(filters), page, exporting])

test("Paginación y exportación completa con nombres y fechas repetidos", async () => {
  for (const name of ["products","movements"]) {
    const first = await list(name)
    assert.equal(first.rows.length,25)
    assert.equal(first.total,1203)
    const last = await list(name,{},100)
    assert.equal(last.page,49)
    assert.equal(last.rows.length,3)
    const all = await collectWarehouseRows(page => list(name,{},page,true))
    assert.equal(new Set(all.map(row=>row.id)).size,1203)
    assert.deepEqual(all.slice(-3).map(row=>row.id),last.rows.map(row=>row.id))
    assert.equal(await list(name,{},1,true,other),null)
  }
})

test("Las tarjetas de stock cuentan todo el catálogo filtrado antes de paginar", async () => {
  const totals = (await list("products", {stock:"low"}, 2)).stockCounts
  for (const stock of ["all", "available", "low", "out"]) {
    assert.equal(totals[stock], (await list("products", {stock})).total)
  }
  assert.equal((await list("products", {brand:dept, search:"b-1"})).stockCounts.all, 1)
})

test("Inventario distingue agotados, mínimos e inactivos", async () => {
  assert.equal((await list("products",{stock:"low"})).total,802)
  assert.equal((await list("products",{stock:"out"})).total,401)
  assert.equal((await list("products",{brand:dept,search:"b-1"})).total,1)
  const s = await query("warehouse_summary",[company])
  assert.equal(s.totalProducts,1202)
  assert.equal(s.totalValue,12030)
  assert.equal(s.lowStockProducts,401)
  assert.equal(s.outOfStockProducts,400)
  assert.equal(s.recentMovements.length,5)
  assert.equal(await query("warehouse_summary",[other]),null)
})

test("Movimientos incluye la última fracción de segundo del día y agrupa adjuntos", async () => {
  const filters = { ...movementRange("all","2026-12-18","2026-12-18"), type:"entrada", search:"provee" }
  const result = await list("movements",filters)
  assert.equal(result.total,1)
  assert.equal(result.rows[0].attachments.length,1)
  assert.equal(result.rows[0].products.code,"P-1")
  assert.equal((await list("movements",filters,1,true)).rows[0].attachments,null)
  assert.equal((await list("movements",{...filters,type:"salida"})).total,0)
})

test("Dashboard ordena y limita después de filtrar por autor, departamento y empresa", async () => {
  const d = await query("dashboard_summary",[other])
  assert.equal(d.stats.totalDocuments,8)
  assert.equal(d.stats.pendingDocuments,8)
  assert.equal(d.department.name,"Ventas")
  const expected = ["Doc 8","Doc 7","Doc 6","Doc 5","Doc 4"]
  assert.deepEqual(d.recentDocuments.map(row=>row.title),expected)
  assert.deepEqual(d.recentMovements.map(row=>row.documents.title),expected)
})

test("Exportación rechaza lotes incompletos y repetidos", async () => {
  for (const rows of [[{id:"a"}],[{id:"a"},{id:"a"}]]) {
    await assert.rejects(collectWarehouseRows(async page=>({page,total:2,rows})),/cambió/)
  }
})
