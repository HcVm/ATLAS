const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { PGlite } = require("@electric-sql/pglite")

test("Cobranzas conserva notas y evita que un borrador antiguo revierta la venta", async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns int language sql as $$select 1$$;
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text,name text);
    insert into supabase_migrations.schema_migrations values ('20261218163513','atlas_demo_policy_compatibility');
    create table profiles(id int,role text,department_id int);
    create table departments(id int,name text);
    insert into profiles values(1,'user',1);
    insert into departments values(1,'Ventas');
    create table sales(id uuid primary key,sale_status text,sale_date timestamptz);
    create table collection_tracking(id uuid primary key,sale_id uuid);
    create table collection_notes(id uuid primary key,sale_id uuid,collection_tracking_id uuid,
      collection_sale_status text,attended_by text,action_taken text,instructions_given text,next_steps text,notes text);
    create function apply_status() returns trigger language plpgsql as $$
    begin
      update public.sales set sale_status=new.collection_sale_status where id=new.sale_id;
      return new;
    end; $$;
    create trigger status after insert on collection_notes for each row execute function apply_status();
    insert into sales values(gen_random_uuid(),'firmado','2026-03-01');
    insert into collection_tracking select gen_random_uuid(),id from sales;
  `)
  await db.exec(readFileSync("database/20261221160821_atlas_edu_collection_notes.sql","utf8"))
  const save = async (key, expected, requested, action = "Seguimiento") => (await db.query(`
    select atlas_add_collection_note(md5($1)::uuid,id,sale_id,$2,$3,jsonb_build_object(
      'action_taken',$4::text,'attended_by','Demo','instructions_given','Verificar','next_steps','Consultar'
    )) as result from collection_tracking`, [key,expected,requested,action])).rows[0].result
  assert.deepEqual(await save("a","firmado",null), {saved:true,status:"firmado"})
  assert.deepEqual(await save("b","firmado","girado"), {saved:true,status:"girado"})
  assert.deepEqual(await save("c","firmado","devengado"), {saved:false,status:"girado"})
  assert.deepEqual(await save("c","girado",null), {saved:true,status:"girado"})
  assert.deepEqual(await save("d","firmado",null), {saved:true,status:"girado"})
  assert.deepEqual(await save("a","firmado",null), {saved:true,status:"girado"})
  await assert.rejects(save("a","firmado",null,"Distinto"), /otra nota/)
  assert.equal((await db.query("select * from collection_notes")).rows.length,4)
  assert.equal((await db.query("select sale_status from sales")).rows[0].sale_status,"girado")
  await db.exec("update sales set sale_date='2025-01-01'")
  await assert.rejects(save("e","girado",null), /no rows/)
  await db.exec("update departments set name='Almacén'")
  await assert.rejects(save("f","girado",null), /Sin acceso/)
})
