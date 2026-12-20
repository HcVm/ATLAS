const { test } = require("node:test")
const assert = require("node:assert/strict")
const { load, lists, client } = require("./phase2-fixtures.cjs")

test("Finanzas incluye todas las líneas de una venta grande y ordena cada página", async () => {
  const items = Array.from({ length: 1201 }, (_, id) => ({ id, sale_id: "s", quantity: 1 }))
  const ranges = []
  const db = client((table, methods) => {
    if (table === "sales") return { data: [{ id: "s" }] }
    if (table !== "sale_items") return { data: [] }
    assert.deepEqual(methods.order, ["id"])
    ranges.push(methods.range)
    const [from, to] = methods.range
    return { data: items.slice(from, to + 1) }
  })
  const finance = load("lib/finance-reads.ts", { "@/lib/supabase": { supabase: db }, "@/lib/list-reads": lists })
  const result = await finance.readFinanceDataset("demo", "all")
  assert.equal(result.records[0].items.length, 1201)
  assert.deepEqual(ranges, [[0,499],[500,999],[1000,1499]])
})

test("una página fallida invalida el bloque completo, incluso si ya había resultados", async () => {
  await assert.rejects(lists.fetchChunks(["a"], 1, async (_, from) =>
    from ? { error: new Error("falló la segunda página") } : { data: Array(500).fill(1) }
  ), /segunda página/)
  await assert.rejects(lists.fetchChunks(["a"], 1, async () => ({ data: null })), /incompleta/)
  await assert.rejects(lists.fetchChunks(["a"], 0, async () => ({ data: [] })), RangeError)
})

test("la muestra comercial conserva el orden, el límite por grupo y la concurrencia acotada", async () => {
  let calls = 0, active = 0, peak = 0
  const keys = [4, 3, 2, 1, 0]
  const rows = await lists.fetchChunks(keys, 1, async ([key], from, to) => {
    calls++
    peak = Math.max(peak, ++active)
    assert.deepEqual([from, to], [0,499])
    await new Promise(resolve => setTimeout(resolve, key))
    active--
    return { data: Array(500).fill(key) }
  }, true)
  assert.equal(calls, 5)
  assert.equal(peak, 3)
  assert.deepEqual(rows, keys.flatMap(k => Array(500).fill(k)))
})

test("los permisos parciales se identifican y una caída de red nunca se presenta como ausencia de comprobantes", async () => {
  let error = { code: "42501" }
  const db = client(table => {
    if (table === "sales") return { data: [{ id: "s" }] }
    if (table === "payment_vouchers") return { data: null, error }
    return { data: [] }
  })
  const finance = load("lib/finance-reads.ts", { "@/lib/supabase": { supabase: db }, "@/lib/list-reads": lists })
  const result = await finance.readFinanceDataset("demo", "all")
  assert.deepEqual(result.restrictedSources, ["Comprobantes"])
  assert.equal(result.salesCount, 1)
  error = new Error("sin conexión")
  await assert.rejects(finance.readFinanceDataset("demo", "all"), /sin conexión/)
})

test("la verificación de tareas exige sesión y empresa y devuelve solo un conteo por RLS", async () => {
  let signedIn = false, calls = 0
  const db = client((table, methods) => {
    calls++
    assert.equal(table, "tasks")
    assert.deepEqual(methods.select[1], { count: "exact", head: true })
    assert.deepEqual(methods.eq, ["task_boards.company_id", "demo"])
    assert.equal(methods.lt[0], "task_boards.board_date")
    return { count: 1201, error: null }
  })
  db.auth.getUser = async () => ({ data: { user: signedIn ? { id: "user" } : null } })
  const { GET, POST } = load("app/api/migrate-pending-tasks/route.ts", {
    "next/server": { NextResponse: Response },
    "@/lib/list-reads": lists,
    "@supabase/supabase-js": { createClient: () => ({}) },
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => db },
    "@/lib/automation-engine": load("lib/automation-engine.ts"),
  })
  const req = { headers: new Headers(), nextUrl: new URL("https://example.org") }
  assert.equal((await GET(req)).status, 401)
  assert.equal((await POST()).status, 401)
  signedIn = true
  assert.equal((await GET(req)).status, 400)
  req.nextUrl.searchParams.set("companyId", "demo")
  const response = await GET(req)
  const json = await response.json()
  assert.deepEqual(Object.keys(json).sort(), ["currentDate", "pendingMigrations"])
  assert.equal(json.pendingMigrations, 1201)
  assert.equal(calls, 1)
})
