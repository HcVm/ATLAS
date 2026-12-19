const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { PGlite } = require("@electric-sql/pglite")

test("Cobranzas pagina sin truncar, conserva indicadores y respeta el año de Lima", async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text, name text);
    insert into supabase_migrations.schema_migrations values ('20261218163513','atlas_demo_policy_compatibility');
    create table sales(id int primary key, company_id uuid, sale_number text, entity_ruc text,
      entity_name text, total_sale numeric, sale_status text, sale_date timestamptz, created_at timestamptz);
    create table deliveries(id int primary key, delivery_status text, actual_delivery_date date);
    create table collection_tracking(id int primary key, sale_id int, delivery_id int,
      collection_status text, days_in_current_status int, status_start_date timestamptz, created_at timestamptz);
    insert into sales
      select n, case when n=1206 then gen_random_uuid() else '00000000-0000-0000-0000-000000000001'::uuid end,
        'VEN-'||n,'RUC-'||n,'Cliente '||n,100,'firmado',
        case when n=1 then '2026-01-01 04:59:00+00' else '2026-01-01 05:00:00+00' end::timestamptz,now()
      from generate_series(1,1206) n;
    insert into collection_tracking select id,id,id,case when id=2 then 'pagado' else 'verde' end,0,now(),now() from sales;
    insert into deliveries select id,'signed_guide',current_date from sales;
  `)
  await db.exec(readFileSync("database/20261218235657_atlas_edu_collections_page.sql", "utf8"))
  const load = async (page, search="", status="all", year=2026) => (await db.query(
    "select atlas_collections_page('00000000-0000-0000-0000-000000000001',$1,$2,$3,$4) result",
    [year,status,search,page])).rows[0].result
  const first = await load(1)
  assert.equal(first.total,1204)
  assert.equal(first.counts.verde,1203)
  assert.equal(first.rows.length,25)
  assert.equal(first.rows[0].id,1205)
  assert.equal(first.rows[0].deliveries.delivery_status,"signed_guide")
  assert.equal((await load(2)).rows[0].id,1180)
  const last = await load(999)
  assert.equal(last.page,49)
  assert.deepEqual(last.rows.map(x=>x.id),[5,4,3,2])
  assert.equal((await load(1,"","all",2025)).total,1)
  assert.equal((await load(1,"","all",null)).total,1204)
  assert.equal((await load(1,"","pagado",null)).total,0)
  assert.equal((await load(1,"ven-1205")).total,1)
  assert.equal((await load(1,"RUC-1204")).total,1)
  assert.equal((await load(1,"%")).total,0)
  const filtered = await load(1,"CLIENTE 2","pagado")
  assert.equal(filtered.total,1)
  assert.equal(filtered.counts.verde,1203)
  assert.equal(filtered.rows[0].id,2)
})
