const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { load, client } = require("./phase2-fixtures.cjs")

const capabilities = load("lib/role-capabilities.ts")
const lifecycle = load("lib/operation-lifecycle.ts", {
  "@/lib/role-capabilities": capabilities,
})
const profitability = load("lib/profitability.ts", {
  "@/lib/operation-lifecycle": lifecycle,
})
const listReads = load("lib/list-reads.ts")

test("computeOperationProfitability respeta jerarquía de costos y evita inflar margen si faltan costos", () => {
  const costMap = new Map([
    ["p-entry", { productId: "p-entry", code: "E-1", catalogCost: 700, latestEntryCost: 650 }],
    ["p-cat", { productId: "p-cat", code: "C-1", catalogCost: 300, latestEntryCost: null }],
    ["p-miss", { productId: "p-miss", code: "M-1", catalogCost: null, latestEntryCost: null }],
  ])

  // Prioridad 1: entrada real gana a cotización y catálogo
  const entryOp = profitability.computeOperationProfitability(
    {
      sale: {
        id: "s1",
        sale_number: "V-001",
        sale_date: "2026-04-01",
        entity_name: "MINSA",
        entity_ruc: "20131373237",
        client_type: "government",
        ocam: "OCAM-1",
        sale_status: "confirmed",
        total_sale: 2360,
      },
      items: [{ product_id: "p-entry", product_code: "E-1", quantity: 2, total_amount: 2360 }],
      quotation: {
        commission_percentage: 5,
        route_distance_km: 100,
        items: [{ product_id: "p-entry", quantity: 2, platform_total: 2360, supplier_unit_price_with_tax: 680 }],
      },
      deliveries: [{ delivery_status: "signed_guide", tracking_number: "G-1" }],
      vouchers: [{ file_name: "F001.pdf", admin_confirmed: true, accounting_confirmed: true }],
      collections: [{ collection_status: "verde", days_in_current_status: 30, payment_deadline_days: 45 }],
      costMap,
    },
    {
      annualFinancingRatePct: 18,
      minTargetMarginPct: 15,
      includeFinancingCost: true,
      includeEstimatedFreight: false, // no duplicar flete por defecto
      freightRatePerKm: 3,
    },
    new Date("2026-05-01T12:00:00Z"),
  )

  assert.equal(entryOp.costSource, "real_entry")
  assert.equal(entryOp.realizedCost, 1300) // 2 * 650 (no 680 ni 700)
  assert.equal(entryOp.grossMargin, 1060)
  assert.equal(entryOp.quotedGrossMargin, 1000) // 2360 - 2*680
  assert.equal(entryOp.marginVarianceVsQuote, 60) // ahorró 60 en compra real vs cotizado
  assert.equal(entryOp.commissionAmount, 100) // (2360 / 1.18) * 5%
  assert.equal(entryOp.estimatedFreightCost, 0) // apagado por defecto
  assert.equal(entryOp.collectionDays, 30)
  assert.ok(entryOp.financingCost > 34 && entryOp.financingCost < 36)
  assert.equal(entryOp.hasCompleteCost, true)
  assert.equal(entryOp.belowTargetMargin, false)

  // Prioridad 2: costo cotizado cuando no hay entrada real
  const quoteOp = profitability.computeOperationProfitability(
    {
      sale: {
        id: "s2",
        sale_date: "2026-04-02",
        entity_name: "Privado SA",
        entity_ruc: "20500000001",
        client_type: "private",
        sale_status: "confirmed",
        total_sale: 1000,
      },
      items: [{ product_id: "p-cat", product_code: "C-1", quantity: 2, total_amount: 1000 }],
      quotation: {
        items: [{ product_id: "p-cat", quantity: 2, offer_total_with_tax: 1000, supplier_unit_price_with_tax: 400 }],
      },
      deliveries: [{ delivery_status: "delivered" }],
      vouchers: [{ file_name: "B001.pdf", admin_confirmed: true, accounting_confirmed: true }],
      collections: [{ collection_status: "verde", days_in_current_status: 10 }],
      costMap,
    },
    { ...profitability.DEFAULT_FINANCIAL_ASSUMPTIONS, includeEstimatedFreight: false },
  )
  assert.equal(quoteOp.costSource, "quoted_supplier")
  assert.equal(quoteOp.realizedCost, 800)

  // Prioridad 3: catálogo cuando no hay entrada real ni cotización
  const catOp = profitability.computeOperationProfitability(
    {
      sale: {
        id: "s3",
        sale_date: "2026-04-03",
        entity_name: "Privado SA",
        entity_ruc: "20500000001",
        client_type: "private",
        sale_status: "confirmed",
        total_sale: 1000,
      },
      items: [{ product_id: "p-cat", product_code: "C-1", quantity: 2, total_amount: 1000 }],
      deliveries: [],
      vouchers: [],
      collections: [],
      costMap,
    },
  )
  assert.equal(catOp.costSource, "catalog")
  assert.equal(catOp.realizedCost, 600)

  // Costo incompleto: NO inflar margen a 100%
  const missOp = profitability.computeOperationProfitability(
    {
      sale: {
        id: "s4",
        sale_date: "2026-04-04",
        entity_name: "Privado SA",
        entity_ruc: "20500000001",
        client_type: "private",
        sale_status: "confirmed",
        total_sale: 500,
      },
      items: [{ product_id: "p-miss", product_code: "M-1", quantity: 1, total_amount: 500 }],
      deliveries: [],
      vouchers: [],
      collections: [],
      costMap,
    },
  )
  assert.equal(missOp.hasCompleteCost, false)
  assert.equal(missOp.costSource, "missing")
  assert.equal(missOp.grossMargin, null)
  assert.equal(missOp.netContribution, null)
  assert.equal(missOp.missingCostItems, 1)
})

test("summarizeFinancialPortfolio separa bloqueo documental, deuda vencida, aging, DSO y excluye canceladas", () => {
  const costMap = new Map([
    ["p1", { productId: "p1", catalogCost: 700, latestEntryCost: 700 }],
  ])

  const baseSale = {
    entity_name: "MINSA",
    entity_ruc: "20131373237",
    client_type: "government",
    ocam: "OCAM-9",
    sale_status: "confirmed",
    owner_name: "Ana",
  }

  const docBlocked = profitability.computeOperationProfitability({
    sale: { ...baseSale, id: "s1", sale_number: "V1", sale_date: "2026-03-01", total_sale: 1000 },
    items: [{ product_id: "p1", quantity: 1, total_amount: 1000 }],
    deliveries: [{ delivery_status: "delivered" }],
    vouchers: [{ file_name: "F1.pdf", admin_confirmed: true, accounting_confirmed: false }],
    collections: [{ collection_status: "rojo", days_in_current_status: 45, payment_deadline_days: 30 }],
    costMap,
  })

  const overdue = profitability.computeOperationProfitability({
    sale: { ...baseSale, id: "s2", sale_number: "V2", sale_date: "2026-03-10", total_sale: 2000, entity_name: "Essalud", entity_ruc: "20131257750" },
    items: [{ product_id: "p1", quantity: 2, total_amount: 2000 }],
    deliveries: [{ delivery_status: "signed_guide", tracking_number: "G-2" }],
    vouchers: [{ file_name: "F2.pdf", admin_confirmed: true, accounting_confirmed: true }],
    collections: [{ collection_status: "rojo", days_in_current_status: 70, payment_deadline_days: 30 }],
    costMap,
  })

  const collected = profitability.computeOperationProfitability({
    sale: { ...baseSale, id: "s3", sale_number: "V3", sale_date: "2026-04-05", total_sale: 1500, client_type: "private", ocam: null, owner_name: "Luis" },
    items: [{ product_id: "p1", quantity: 1, total_amount: 1500 }],
    deliveries: [{ delivery_status: "delivered" }],
    vouchers: [{ file_name: "B3.pdf", admin_confirmed: true, accounting_confirmed: true }],
    collections: [{ collection_status: "pagado", days_in_current_status: 10 }],
    costMap,
  })

  const cancelled = profitability.computeOperationProfitability({
    sale: { ...baseSale, id: "s4", sale_number: "V4", sale_date: "2026-04-10", total_sale: 9999, sale_status: "rechazada" },
    items: [{ product_id: "p1", quantity: 1, total_amount: 9999 }],
    deliveries: [],
    vouchers: [],
    collections: [],
    costMap,
  })

  const summary = profitability.summarizeFinancialPortfolio([docBlocked, overdue, collected, cancelled])

  assert.equal(summary.activeCount, 3)
  assert.equal(summary.cancelledCount, 1)
  assert.equal(summary.totalRevenue, 4500) // excluye 9999 rechazada
  assert.equal(summary.docBlockedAmount, 1000)
  assert.equal(summary.docBlockedCount, 1)
  assert.equal(summary.overdueDebtAmount, 2000)
  assert.equal(summary.overdueDebtCount, 1)
  assert.equal(summary.collectedAmount, 1500)
  assert.equal(summary.collectedCount, 1)
  assert.equal(summary.totalOpenReceivables, 3000)
  assert.equal(summary.averageOpenDays, Math.round((45 * 1000 + 70 * 2000) / 3000))

  const b31_60 = summary.agingBuckets.find((b) => b.key === "31_60")
  const b61 = summary.agingBuckets.find((b) => b.key === "61_plus")
  assert.equal(b31_60.docBlockedAmount, 1000)
  assert.equal(b31_60.overdueAmount, 0)
  assert.equal(b61.overdueAmount, 2000)

  assert.equal(summary.byClientType.government.count, 2)
  assert.equal(summary.byClientType.private.count, 1)
  assert.equal(summary.bySeller.length, 2)
  assert.equal(summary.monthlyTrend.length, 2)
  assert.equal(summary.exceptions.docBlockedReceivables.length, 1)
  assert.equal(summary.exceptions.overdueReceivables.length, 1)

  const exportRows = profitability.buildProfitabilityExportRows([docBlocked, overdue])
  assert.equal(exportRows.length, 2)
  assert.equal(exportRows[0]["Estado Operativo"], "Bloqueo Documental")
  assert.equal(exportRows[1]["Estado Operativo"], "Deuda Vencida")
})

test("readFinanceDataset maneja ventas legacy single-product y tolera RLS parcial", async () => {
  const db = client((table) => {
    if (table === "sales") {
      return {
        data: [
          {
            id: "s-legacy",
            sale_number: "V-OLD",
            sale_date: "2026-02-15",
            entity_id: "e1",
            entity_name: "Entidad X",
            entity_ruc: "20100000001",
            ocam: "OCAM-5",
            exp_siaf: "001",
            quotation_code: "COT-5",
            sale_status: "confirmed",
            total_sale: 1200,
            payment_method: "transferencia",
            product_id: "p1",
            product_code: "PRD-1",
            product_name: "Equipo X",
            quantity: 2,
            unit_price_with_tax: 600,
            profiles: [{ full_name: "Carlos" }],
          },
        ],
      }
    }
    if (table === "sale_items") return { data: [] } // legacy sin filas en sale_items
    if (table === "products") return { data: [{ id: "p1", code: "PRD-1", name: "Equipo X", cost_price: 400, sale_price: 600, current_stock: 5 }] }
    if (table === "inventory_movements") return { data: [{ id: "m1", product_id: "p1", movement_type: "entrada", entry_price: 380, unit_cost: null, quantity: 5, movement_date: "2026-02-01" }] }
    if (table === "quotations") return { data: [{ id: "q1", quotation_number: "COT-5", commission_percentage: 4, commission_amount: null, route_distance_km: 50 }] }
    if (table === "payment_vouchers") return { data: null, error: new Error("RLS denied") }
    if (table === "sales_entities") return { data: [{ id: "e1", client_type: "government" }] }
    return { data: [] }
  })

  const { readFinanceDataset } = load("lib/finance-reads.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/list-reads": listReads,
  })

  const ds = await readFinanceDataset("comp-1", "2026")
  assert.equal(ds.salesCount, 1)
  assert.equal(ds.entryCostCount, 1)
  assert.equal(ds.records[0].items.length, 1)
  assert.equal(ds.records[0].items[0].product_id, "p1")
  assert.equal(ds.records[0].costMap.get("p1").latestEntryCost, 380)
  assert.equal(ds.records[0].sale.client_type, "government")
  assert.equal(ds.records[0].sale.owner_name, "Carlos")
})

test("canAccessFinance y navegación a /finance están correctamente cableados", () => {
  assert.equal(capabilities.getCommercialPermissions("admin", null).canAccessFinance, true)
  assert.equal(capabilities.getCommercialPermissions("supervisor", "Ventas").canAccessFinance, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Contabilidad").canAccessFinance, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Cobranzas").canAccessFinance, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Jefatura de Ventas").canAccessFinance, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Ventas").canAccessFinance, false)
  assert.equal(capabilities.getCommercialPermissions("user", "Mesa de Partes").canAccessFinance, false)

  assert.ok(capabilities.getAccessibleModules("admin", null).some((m) => m.href === "/finance"))
  assert.ok(capabilities.getAccessibleModules("user", "Contabilidad").some((m) => m.href === "/finance"))
  assert.ok(!capabilities.getAccessibleModules("user", "Mesa de Partes").some((m) => m.href === "/finance"))

  const sidebar = readFileSync("components/layout/app-sidebar.tsx", "utf8")
  const financePage = readFileSync("app/(dashboard)/finance/page.tsx", "utf8")
  const dossier = readFileSync("components/operations/operation-dossier-dialog.tsx", "utf8")
  assert.match(sidebar, /url:\s*"\/finance"/)
  assert.match(financePage, /summarizeFinancialPortfolio/)
  assert.match(dossier, /Rentabilidad y Costo Financiero/)
})
