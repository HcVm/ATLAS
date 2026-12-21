const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { PGlite } = require("@electric-sql/pglite")

test("Productos permite consulta a Ventas y conserva la edición de Almacén en su empresa", async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text,name text);
    insert into supabase_migrations.schema_migrations values ('20261218163513','atlas_demo_policy_compatibility');
    create role authenticated;
    create schema auth;
    create function auth.uid() returns int language sql as $$select current_setting('demo.actor')::int$$;
    create table profiles(id int, role text, department_id int);
    create table departments(id int, name text);
    insert into profiles values (1,'user',1),(2,'user',2),(3,'supervisor',1);
    insert into departments values (1,'Ventas'),(2,'Almacén');
    create table products(id int,company_id int,name text);
    insert into products values (1,1,'Local'),(2,2,'Otra empresa');
    alter table products enable row level security;
    grant usage on schema auth to authenticated;
    grant select on profiles,departments to authenticated;
    grant all on products to authenticated;
    create policy base on products for all to authenticated using (company_id=1);
  `)
  await db.exec(readFileSync("database/20261221155703_atlas_edu_products_sales_read_only.sql", "utf8"))
  await db.exec("set role authenticated; set demo.actor='1'")
  assert.deepEqual((await db.query("select name from products")).rows, [{name:"Local"}])
  await assert.rejects(db.query("insert into products values (3,1,'Nuevo')"), /row-level security/)
  assert.equal((await db.query("update products set name='Cambio' returning id")).rows.length, 0)
  assert.equal((await db.query("delete from products returning id")).rows.length, 0)
  for (const actor of [2,3]) {
    await db.exec(`set demo.actor='${actor}'`)
    assert.deepEqual((await db.query("update products set name='Cambio' returning id")).rows, [{id:1}])
  }
})
