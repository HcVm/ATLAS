const { test } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { PGlite } = require("@electric-sql/pglite")
const { randomUUID } = require("node:crypto")

test("Adjuntos de entregas en ATLASedu por empresa, rol, venta y autor", async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const [sales, other, supervisor, accounts, warehouse, external, delivery, file] =
    Array.from({ length: 8 }, () => randomUUID())
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema storage;
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text, name text);
    insert into supabase_migrations.schema_migrations values ('20261218163513','atlas_demo_policy_compatibility');
    create function auth.uid() returns uuid language sql as $$select current_setting('demo.actor')::uuid$$;
    create table profiles(id uuid, role text, company_id int, department_id int);
    create table departments(id int, company_id int, name text);
    create table sales(id int, created_by uuid, company_id int);
    create table deliveries(id uuid, sale_id int);
    create table delivery_attachments(id uuid, delivery_id uuid, uploaded_by uuid, file_url text);
    create table storage.objects(bucket_id text, name text, owner_id text);
    insert into departments values (1,1,'Ventas'),(2,1,'Contabilidad'),(3,1,'Almacén');
    insert into profiles values ('${sales}','user',1,1),('${other}','user',1,1),
      ('${supervisor}','supervisor',1,null),('${accounts}','user',1,2),
      ('${warehouse}','user',1,3),('${external}','supervisor',2,null);
    insert into sales values (1,'${sales}',1);
    insert into deliveries values ('${delivery}',1);
    alter table storage.objects enable row level security;
    alter table delivery_attachments enable row level security;
    create policy atlas_demo_access on delivery_attachments to authenticated using (true);
    create policy "Anyone can read delivery attachments" on storage.objects for select using (true);
    create policy "Anyone can upload delivery attachments" on storage.objects for insert with check (true);
    create policy "Users can delete their own delivery attachments" on storage.objects for delete using (true);
    grant usage on schema auth,storage to authenticated;
    grant select on all tables in schema public to authenticated;
    grant select,insert,delete on delivery_attachments,storage.objects to authenticated;
  `)
  await db.exec(readFileSync("database/20261220181906_atlas_edu_delivery_files.sql", "utf8"))
  await db.exec("set role authenticated")
  const actor = id => db.exec(`set demo.actor = '${id}'`)
  const path = delivery + "/" + file + ".txt"
  const insert = author => db.exec(`insert into delivery_attachments values ('${file}','${delivery}','${author}','${path}')`)
  await actor(sales)
  await db.exec(`insert into storage.objects values ('delivery-attachments','${path}','${sales}')`)
  await assert.rejects(insert(other), { code: "42501" })
  await insert(sales)
  for (const id of [other, warehouse, external, accounts, supervisor]) {
    await actor(id)
    for (const table of ["storage.objects", "delivery_attachments"]) {
      const result = await db.query("select * from " + table)
      assert.equal(result.rows.length, [accounts, supervisor].includes(id) ? 1 : 0)
      assert.equal((await db.query("delete from " + table + " returning *")).rows.length, id === supervisor ? 1 : 0)
    }
    if (id !== supervisor) await assert.rejects(db.exec(`insert into storage.objects values
      ('delivery-attachments','${delivery}/new.txt','${id}')`), { code: "42501" })
  }
})
