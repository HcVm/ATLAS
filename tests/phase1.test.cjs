const test = require("node:test")
const assert = require("node:assert/strict")
const { randomUUID } = require("node:crypto")
const { readFileSync } = require("node:fs")
const { PGlite } = require("@electric-sql/pglite")
const { fiscalYear, fiscalYears, isClosedYear, hasPendingDelivery } = require("../lib/fiscal-year.ts")

// Ejecuta el cliente con un doble de Supabase, sin credenciales ni peticiones de red.
function client(atomic, supabase) {
  const ts = require("typescript")
  const vm = require("node:vm")
  const { outputText } = ts.transpileModule(readFileSync("lib/stable-writes.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const context = {
    exports: {},
    process: { env: { NEXT_PUBLIC_ATLAS_ATOMIC_WRITES: String(atomic) } },
    require(name) {
      assert.equal(name, "@/lib/supabase")
      return { supabase }
    },
  }
  vm.runInNewContext(outputText, context)
  return context.exports
}

test("Una RPC fallida nunca se repite por la ruta anterior", async () => {
  let calls = 0
  const service = client(true, {
    rpc(name) {
      assert.equal(name, "atlas_move_delivery")
      calls++
      return { error: new Error("Conexión interrumpida") }
    },
  })
  await assert.rejects(service.moveDelivery("d","s","shipped","signed_guide","u"), /interrumpida/)
  assert.equal(calls, 1)
})

test("Sin migración, un fallo de cobranza se informa y no se omite el historial", async () => {
  const inserts = []
  const service = client(false, {
    from(table) {
      return {
        update() { return this },
        eq() { return this },
        select() { return this },
        single() { return { error: null } },
        maybeSingle() { return { data: null, error: null } },
        insert() {
          inserts.push(table)
          return { error: table === "collection_tracking" ? new Error("Error") : null }
        },
      }
    },
  })
  await assert.rejects(service.moveDelivery("d","s","shipped","signed_guide","u"), /crear la cobranza/)
  assert.deepEqual(inserts, ["collection_tracking","delivery_status_history"])
})

test("Ejercicios en hora de Lima y entregas abiertas", () => {
  assert.equal(fiscalYear(new Date("2027-01-01T04:59:59Z")), "2026")
  assert.equal(fiscalYear(new Date("2027-01-01T05:00:00Z")), "2027")
  assert.deepEqual(fiscalYears("2027"), ["2027", "2026", "2025"])
  assert.equal(isClosedYear("2025"), true)
  assert.equal(isClosedYear("2026"), false)
  const pending = (sale_status, ...states) => hasPendingDelivery({
    sale_status, deliveries: states.map(delivery_status => ({ delivery_status })),
  })
  assert.equal(pending("rechazada", "pending"), false)
  assert.equal(pending("firmado"), false)
  assert.equal(pending("comprometido", "signed_guide", "shipped"), true)
  assert.equal(pending("devengado", "delivered", "cancelled"), false)
})

// Esquema mínimo derivado de los nombres de columnas generados. No reproduce las políticas de producción.
async function fixture(t) {
  const db = new PGlite()
  t.after(() => db.close())
  const raw = readFileSync("lib/database.types.ts")
  const types = raw.toString(raw[0] === 0xff ? "utf16le" : "utf8")
  const actor = randomUUID()
  await db.exec(`create role authenticated; create role anon; create schema auth;
    create function auth.uid() returns uuid language sql as $$select '${actor}'::uuid$$;
    create function generate_lot_number(p_product_code text,p_date date) returns text language sql
      as $$select gen_random_uuid()::text$$;`)
  for (const table of ["companies","sales","sale_items","quotations","quotation_items","products","inventory_movements",
    "product_lots","product_serials","deliveries","delivery_status_history","collection_tracking"]) {
    const row = types.split("      " + table + ": {")[1].split("Row: {")[1].split("}")[0]
    const fields = [...row.matchAll(/(\w+): (\w+)/g)].map(([,name,type]) => {
      if (name === "id") return "id uuid primary key default gen_random_uuid()"
      if (/(_id|_by)$/.test(name)) return name + " uuid"
      if (name === "updated_at") return "updated_at timestamptz default now()"
      if (name.endsWith("_date")) return name + " date default current_date"
      if (name === "quantity") return "quantity int check(quantity > 0)"
      return name + " " + ({number:"numeric",boolean:"boolean"}[type] || "text")
    })
    await db.exec("create table " + table + "(" + fields.join(",") + ")")
  }
  const sql = readFileSync("database/phase1.sql", "utf8")
  await db.exec(readFileSync("database/phase1-checks.sql", "utf8"))
  await db.exec("create schema supabase_migrations; create table supabase_migrations.schema_migrations(version text, name text)")
  await assert.rejects(db.exec(sql), /Falta la marca del entorno ATLASedu/)
  await db.exec("rollback")
  await db.exec("insert into supabase_migrations.schema_migrations values ('20261218163513','atlas_demo_policy_compatibility')")
  await db.exec(sql)
  await db.exec(sql)
  const company = randomUUID()
  await db.query("insert into companies(id,code,name) values ($1,'ABC','Prueba')",[company])
  const one = async (sql, args=[]) => (await db.query(sql,args)).rows[0]
  return {db,company,one}
}

test("Ventas y cotizaciones revierten fallos, reconocen reintentos y rechazan ediciones obsoletas", async t => {
  const {db,company,one} = await fixture(t)
  for (const kind of ["sale","quotation"]) {
    const id = randomUUID()
    const save = (quantity,edit=false,version=null,key=id) => one(
      "select atlas_save_order($1,$2,$3,$4,$5,$6,$7) as result",
      [kind,company,JSON.stringify({entity_name:"Prueba"}),JSON.stringify([{quantity}]),key,edit,version])
    await assert.rejects(save(-1), /check constraint/)
    assert.equal((await one("select count(*)::int n from "+kind+"s")).n,0)
    const first = await save(3)
    assert.match(first.result.number, /-ABC-0001$/)
    assert.equal((await save(3)).result.replay,true)
    assert.match((await save(1,false,null,randomUUID())).result.number, /-ABC-0002$/)
    const version = (await one("select updated_at::text v from "+kind+"s where id=$1",[id])).v
    await assert.rejects(save(-1,true,version), /check constraint/)
    assert.equal((await one("select quantity from "+kind+"_items where "+kind+"_id=$1",[id])).quantity,3)
    await save(4,true,version)
    await assert.rejects(save(1,true,version), /registro cambió/)
    await db.query("update "+kind+"s set "+kind+"_date='2025-12-31' where id=$1",[id])
    const closed = (await one("select updated_at::text v from "+kind+"s where id=$1",[id])).v
    await assert.rejects(save(1,true,closed), /registro cambió/)
  }
})

test("La firma, el historial y la cobranza se confirman juntos", async t => {
  const {db,one} = await fixture(t)
  const ids = [randomUUID(),randomUUID()]
  await db.query("insert into deliveries(id,sale_id,delivery_status) values ($1,$2,'shipped')",ids)
  const sign = () => one("select atlas_move_delivery($1,$2,'shipped','signed_guide')",ids)
  await db.exec("alter table collection_tracking add constraint fail check(false)")
  await assert.rejects(sign(), /check constraint/)
  assert.equal((await one("select delivery_status from deliveries")).delivery_status,"shipped")
  await db.exec("alter table collection_tracking drop constraint fail")
  await sign()
  await sign()
  for (const table of ["delivery_status_history","collection_tracking"]) {
    assert.equal((await one("select count(*)::int n from "+table)).n,1)
  }
  await assert.rejects(one("select atlas_move_delivery($1,$2,'shipped','pending')",ids), /entrega cambió/)
})

test("Movimiento, saldo, lote y series se revierten ante un fallo", async t => {
  const {db,one,company} = await fixture(t)
  const product_id = randomUUID()
  await db.query("insert into products(id,company_id,current_stock) values ($1,$2,10)",[product_id,company])
  const move = (movement_type,quantity,id=randomUUID()) => one("select atlas_record_movement($1,$2,$3)",
    [id,company,JSON.stringify({product_id,movement_type,quantity})])
  const balance = async () => (await one("select current_stock::int n from products")).n
  const key = randomUUID()
  await move("salida",7,key)
  await move("salida",7,key)
  await assert.rejects(move("salida",7),/Stock insuficiente/)
  await db.exec("alter table product_serials add constraint fail check(false)")
  await assert.rejects(move("entrada",2),/check constraint/)
  assert.equal(await balance(),3)
  assert.equal((await one("select count(*)::int n from product_lots")).n,0)
  await db.exec("alter table product_serials drop constraint fail")
  await move("entrada",2)
  assert.equal(await balance(),5)
  assert.equal((await one("select count(*)::int n from product_serials")).n,2)
  await move("ajuste",12)
  assert.equal(await balance(),12)
})

test("Supervisor tramita entregas de su empresa y crea una sola cobranza al firmar", async t => {
  const { db, company, one } = await fixture(t)
  const sale = randomUUID(), delivery = randomUUID(), outside = randomUUID()
  await db.exec(`create table profiles(id uuid primary key, company_id uuid, role text);
    alter table deliveries enable row level security;
    alter table delivery_status_history enable row level security;
    alter table collection_tracking enable row level security;
    grant usage on schema auth to authenticated;
    grant select on profiles, sales to authenticated;
    grant select,update on deliveries to authenticated;
    grant select,insert on delivery_status_history,collection_tracking to authenticated;`)
  await db.exec(readFileSync("database/20261220180000_atlas_edu_supervisor_deliveries.sql", "utf8"))
  await db.query("insert into profiles values(auth.uid(),$1,'supervisor')", [company])
  await db.query("insert into sales(id,company_id) values($1,$2),($3,gen_random_uuid())", [sale, company, outside])
  await db.query("insert into deliveries(id,sale_id,delivery_status) values($1,$2,'shipped'),(gen_random_uuid(),$3,'shipped')", [delivery,sale,outside])
  await db.exec("set role authenticated")
  assert.equal((await one("select count(*)::int n from deliveries")).n,1)
  for (let i = 0; i < 2; i++) await db.query("select atlas_move_delivery($1,$2,'shipped','signed_guide')",[delivery,sale])
  assert.equal((await one("select count(*)::int n from delivery_status_history")).n,1)
  assert.equal((await one("select count(*)::int n from collection_tracking")).n,1)
  await db.exec("reset role; update profiles set role='user'; set role authenticated")
  assert.equal((await one("select count(*)::int n from deliveries")).n,0)
})
