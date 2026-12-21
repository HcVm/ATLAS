const test = require("node:test")
const assert = require("node:assert/strict")
const dates = require("date-fns")
const { load, lists, client, initialRender } = require("./phase2-fixtures.cjs")

function slice(rows, range, limit = Infinity) {
  return { data: rows.slice(range[0], Math.min(range[1] + 1, range[0] + limit)) }
}

test("Stock bajo considera series, igualdad con el mínimo y productos en páginas posteriores", async () => {
  const rows = Array.from({ length: 1002 }, (_, n) => ({
    id: String(n), current_stock: 5, minimum_stock: 2, is_serialized: false, stock: [],
  }))
  Object.assign(rows[0], { is_serialized: true, stock: [{ count: 2 }] })
  Object.assign(rows[1], { is_serialized: true, stock: [{ count: 3 }], current_stock: 0 })
  Object.assign(rows[500], { is_serialized: true, stock: [] })
  rows[1001].current_stock = 1
  const supabase = client((table, q, calls) => {
    assert.equal(table, "internal_products")
    assert.deepEqual(calls.filter(([name]) => name === "eq").map(([, args]) => args),
      [["company_id", "c"], ["stock.company_id", "c"], ["stock.status", "in_stock"], ["category_id", "cat"]])
    assert.match(q.or[0], /teclado/)
    return slice(rows, q.range)
  })
  const { lowStockIds } = load("lib/internal-stock.ts", { "@/lib/supabase": { supabase }, "@/lib/list-reads": lists })
  assert.deepEqual(await lowStockIds("c", "cat", "teclado", new AbortController().signal), ["0", "500", "1001"])
})

test("Impresión cuenta una vez cada serie y conserva la fecha más reciente", async () => {
  const rows = Array.from({ length: 1101 }, (_, i) => ({
    product_id: "p", latest: i % 2 ? [] : [{ printed_at: new Date(i * 1000).toISOString() }],
  }))
  let reads = 0
  const supabase = client((table, q) => {
    reads++
    assert.equal(table, "internal_product_serials")
    assert.deepEqual(q.limit, [1, { referencedTable: "latest" }])
    return slice(rows, q.range)
  })
  const { serialPrintStats } = load("lib/internal-stock.ts", { "@/lib/supabase": { supabase }, "@/lib/list-reads": lists })
  const result = await serialPrintStats("c", ["p"], new AbortController().signal)
  assert.equal(reads, 3)
  assert.deepEqual(result.get("p"), { totalInStock: 1101, printedCount: 551, lastPrintAt: new Date(1100000).toISOString() })
})

test("Ranking sin saltos si el servidor devuelve menos filas de las solicitadas", async () => {
  const rows = Array.from({ length: 2101 }, (_, i) => ({
    orden_electronica: "o" + i, fecha_publicacion: dates.format(new Date(), "yyyy-MM-dd"),
    monto_total_entrega: 10, dep_entrega: "Lima", ruc_entidad: "1", razon_social_entidad: "Demo",
  }))
  const previous = rows.slice(0, 1050)
  const db = client((_, q) => {
    assert.equal(q.order[0], "id")
    return slice(q.lt ? previous : rows, q.range, 317)
  })
  const { getMarketStats } = load("lib/open-data.ts", { "@/lib/supabase-server": { createServerClient: () => db } })
  const result = await getMarketStats()
  assert.equal(result.totalOrders, rows.length)
  assert.equal(result.totalAmount, 21010)
  assert.equal(result.topEntities[0].amount, 21010)
  assert.equal(result.monthlyTrend.at(-1).orders, rows.length)
  assert.equal(result.growthRate, 100.1)
})

test("Carga incremental conserva alertas, errores de fila y órdenes excluidas", async () => {
  const mod = load("lib/open-data-processing.ts", {
    "@/lib/company-config": load("lib/company-config.ts"),
    "./spreadsheet": load("lib/spreadsheet.ts"),
  })
  const columns = [...mod.REQUIRED_COLUMNS, "marca_ficha_producto", "monto_total_entrega"]
  const row = ["OC-1", "Entidad", "11111111111", "Proveedor", "22222222222", "SOLARIS PERU", "25"]
  const result = await mod.processDataChunk([row, ["OC-0", ...row.slice(1)], ["OC-2", "Entidad", "x", ...row.slice(3)]],
    Object.fromEntries(columns.map((name, i) => [name, i])), "Test", "T", 1, ["SOLARIS PERU"])
  assert.equal(result.filteredCount, 1)
  assert.equal(result.processedData.length, 1)
  assert.equal(result.processedData[0].monto_total_entrega, 25)
  assert.equal(result.brandAlerts[0].brand_name, "SOLARIS PERU")
  assert.match(result.errors[0], /Fila 5009/)
})

function depreciation(db, source) {
  return load("app/api/fixed-assets/depreciation/route.ts", {
    "@supabase/ssr": { createServerClient: () => db }, "next/headers": { cookies: async () => ({}) },
    "next/server": { NextResponse: { json: body => body } },
  }, source).POST
}

const asset = { id: "a", acquisition_date: "2023-01-01", acquisition_cost: 1200, salvage_value: 0,
  book_value: 1200, depreciation_rate: 10, name: "Demo" }
const request = { json: async () => ({ company_id: "c", month: 2, year: 2024 }) }

test("Depreciación mensual, diaria, acumulado máximo y fecha futura", async () => {
  const inserted = []
  const db = client((table, q) => {
    if (q.insert) { inserted.push(q.insert[0]); return { data: { id: "new" } } }
    if (q.update) return {}
    if (table === "fixed_assets") return { data: [asset, { ...asset, id: "b", acquisition_date: "2024-02-29",
      fixed_asset_accounts: { depreciation_calculation_method: "daily" } },
      { ...asset, id: "c", acquisition_date: "2024-03-01" }, { ...asset, id: "d" }] }
    return { data: q.eq[1] === "d" ? { year: 2024, month: 1, accumulated_depreciation: 1198, closing_balance: 2 } : null }
  })
  const result = await depreciation(db)(request)
  assert.deepEqual([result.processed, result.skipped, result.errors], [3, 1, 0])
  assert.equal(inserted[0].depreciation_amount, 10)
  assert.equal(result.results[1].days_in_month, 1)
  assert.equal(inserted[2].depreciation_amount, 2)
})

test("Una depreciación retroactiva conserva los importes posteriores y encadena los saldos", async () => {
  let entries, updated
  const future = { id:"marzo", fixed_asset_id:"a", company_id:"c", year:2024, month:3,
    opening_balance:1190, depreciation_amount:10, accumulated_depreciation:20, closing_balance:1180 }
  const db = client((table, q) => {
    if (q.upsert) { entries = q.upsert[0]; return {data:[]} }
    if (q.update) { updated = q.update[0]; return {data:{id:"a"}} }
    if (table === "fixed_assets") return { data:[{...asset,book_value:1180}] }
    if (q.or) return {data:[future],count:1}
    return {data:q.order ? future : null}
  })
  const result = await depreciation(db)(request)
  assert.equal(result.processed,1)
  assert.deepEqual(entries.map(r=>[r.month,r.opening_balance,r.depreciation_amount,r.closing_balance]),
    [[2,1190,10,1180],[3,1180,10,1170]])
  assert.equal(entries[1].id,"marzo")
  assert.deepEqual(updated,{accumulated_depreciation:30,book_value:1170})
})

test("Una depreciación retroactiva con valor residual no infla la acumulada ni permite duplicados", async () => {
  let entries, updated, writes = 0
  const salvageAsset = { ...asset, salvage_value: 200, book_value: 1000 }
  const firstFuture = { id:"marzo-vr", fixed_asset_id:"a", company_id:"c", year:2024, month:3,
    opening_balance:1000, depreciation_amount:8.33, accumulated_depreciation:8.33, closing_balance:1191.67 }
  const db = client((table, q) => {
    if (q.upsert) { writes++; entries = q.upsert[0]; return {data:[]} }
    if (q.update) { writes++; updated = q.update[0]; return {data:{id:"a"}} }
    if (table === "fixed_assets") return { data:[salvageAsset] }
    if (q.or) return {data:[firstFuture],count:1}
    return {data:q.order ? firstFuture : null}
  })
  const result = await depreciation(db)(request)
  assert.equal(result.processed,1)
  assert.deepEqual(
    entries.map(r=>[r.month,r.opening_balance,r.depreciation_amount,r.accumulated_depreciation,r.closing_balance]),
    [[2,1000,8.33,8.33,1191.67],[3,1191.67,8.33,16.66,1183.34]],
  )
  assert.deepEqual(updated,{accumulated_depreciation:16.66,book_value:1183.34})

  let dupWrites = 0
  const dupDb = client((table, q) => {
    if (table === "profiles") return { data: { role: "admin", company_id: "c" } }
    if (q.insert || q.upsert || q.update) dupWrites++
    if (table === "fixed_assets") return { data:[salvageAsset] }
    return { data:q.order ? firstFuture : { id:"feb-dup" } }
  })
  const dupResult = await depreciation(dupDb)(request)
  assert.deepEqual([dupResult.processed, dupResult.errors, dupWrites], [0, 1, 0])
})

test("La depreciación avisa si el activo queda sin actualizar", async () => {
  const db = client((table,q) => {
    if (q.update) return {error:new Error("interrupción")}
    if (q.insert) return {data:{id:"new"}}
    return {data:table === "fixed_assets" ? [asset] : null}
  })
  const result = await depreciation(db)(request)
  assert.equal(result.processed,0)
  assert.equal(result.errors,1)
})

test("Un saldo ilegible o una depreciación ya registrada impiden volver a escribir", async () => {
  for (const latest of [{ year: 2024, month: 2 }, { year: 2024, month: 4 }, null]) {
    let writes = 0
    const db = client((table, q) => {
      if (table === "profiles") return { data: { role: "admin", company_id: "c" } }
      if (q.insert || q.update) writes++
      if (table === "fixed_assets") return { data: [asset] }
      if (!latest) return { error: new Error("saldo") }
      return { data: q.order ? latest : { id: "existing" } }
    })
    const result = await depreciation(db)(request)
    assert.equal(result.errors, 1)
    assert.equal(writes, 0)
  }
})

test("Supervisión distingue empresa propia, heredada y ajena en los totales", async () => {
  const employees = [{ id: "u", full_name: "Demo", department_id: "d", departments: { name: "Ventas" }, role: "user" }]
  const boards = ["c", null, "otra"].map((company_id, i) => ({
    id: String(i), company_id, user_id: "u", user_profile: { company_id: "c" }, board_date: "2025-06-01",
    tasks: [{ id: String(i), status: i ? "pending" : "completed", created_at: "2025-06-01T10:00:00Z" }],
  }))
  const db = client((table, q) => slice(table === "profiles" ? employees : boards, q.range))
  const read = initialRender("components/monitoring/task-analytics-dashboard.tsx", db, "TaskAnalyticsDashboard")
  const [stats] = await read()
  assert.equal(stats.totalTasks, 2)
  assert.equal(stats.completedTasks, 1)
  assert.equal(stats.roleStats[0].completionRate, 50)
  assert.equal(stats.departmentStats[0].totalTasks, 2)
})

test("Alertas conserva migración, inactividad, carga alta y baja productividad", async () => {
  const employees = ["u", "v"].map(id => ({ id, full_name: id }))
  const boards = [dates.format(new Date(), "yyyy-MM-dd"), "2020-01-01"].map((board_date, i) => ({
    id: String(i), user_id: "u", board_date, status: i ? "closed" : "active",
    tasks: Array.from({ length: 12 }, () => ({ status: "pending" })),
  }))
  const db = client((table, q) => slice(table === "profiles" ? employees : boards, q.range))
  const [alerts] = await initialRender("components/monitoring/real-time-alerts.tsx", db, "RealTimeAlerts")()
  assert.deepEqual(alerts.map(item => item.type).sort(),
    ["high_workload", "inactive_user", "low_productivity", "pending_migration"])
})

test("Soporte carga todo el historial, en paralelo con adjuntos y sin solicitar técnicos al consultar", async () => {
  const requested = []
  const comments = Array.from({ length: 1003 }, (_, id) => ({ id }))
  const db = client((table, q) => {
    requested.push(table)
    if (table === "support_tickets") return { data: { id: "t", status: "open" } }
    assert.deepEqual(q.eq, ["ticket_id", "t"])
    return slice(table === "support_comments" ? comments : [{ id: "a" }], q.range)
  })
  const read = initialRender("app/(dashboard)/support/[id]/page.tsx", db, "default")
  const [ticket, history, attachments, loading] = await read()
  assert.equal(ticket.id, "t")
  assert.equal(loading, false)
  assert.deepEqual(history, comments)
  assert.equal(attachments.length, 1)
  assert.deepEqual(requested, ["support_tickets", "support_comments", "support_attachments", "support_comments", "support_comments"])
})

test("Análisis semanal y PDF comparten los precios de todas las líneas y el nombre más largo", () => {
  const { weeklyPrices } = load("lib/weekly-prices.ts")
  const orders = Array.from({ length: 150000 }, (_, i) => ({
    product: i ? "Mesa" : "Mesa de oficina", partNumber: "ABC", unitPrice: i % 2 ? 10 : 20,
  }))
  orders.push({ product: "Silla", partNumber: "N/A", unitPrice: 5 })
  assert.deepEqual(weeklyPrices(orders), [
    { pn: "ABC", name: "Mesa de oficina", min: 10, max: 20, avg: 15, count: 150000 },
    { pn: "Silla", name: "Silla", min: 5, max: 5, avg: 5, count: 1 },
  ])
})

test("El tablero ejecutivo reutiliza las estadísticas enviadas por el servidor", async () => {
  const React = require("react")
  const { create, act } = require("react-test-renderer")
  const ui = new Proxy({}, { get: (_, key) => key })
  const { MarketStatsDashboard } = load("components/open-data/market-stats-dashboard.tsx", {
    react: React, "react/jsx-runtime": require("react/jsx-runtime"), recharts: ui,
    "@/components/ui/card": ui, "lucide-react": ui,
  })
  const initial = { totalAmount: 100, growthRate: 10, totalOrders: 4, totalSuppliers: 3,
    totalEntities: 2, avgOrderValue: 25, topCategories: [{ category: "Demo", amount: 100, percentage: 100 }] }
  let tree
  await act(async () => { tree = create(React.createElement(MarketStatsDashboard, { initialStats: initial })) })
  assert.match(JSON.stringify(tree.toJSON()), /Demo/)
  await act(async () => {
    tree.update(React.createElement(MarketStatsDashboard, { initialStats: {
      ...initial, topCategories: [{ category: "Otro mes", amount: 20, percentage: 100 }],
    } }))
  })
  assert.match(JSON.stringify(tree.toJSON()), /Otro mes/)
  act(() => tree.unmount())
})
