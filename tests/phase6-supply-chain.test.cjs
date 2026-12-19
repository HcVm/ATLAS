const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { load, client } = require("./phase2-fixtures.cjs")

const capabilities = load("lib/role-capabilities.ts")
const supply = load("lib/supply-chain.ts")
const listReads = load("lib/list-reads.ts")

test("analyzeSupplyChain calcula ATP, faltantes, lotes pendientes y libera reservas canceladas/entregadas", () => {
  const refDate = new Date("2026-05-10T12:00:00Z")

  const summary = supply.analyzeSupplyChain(
    {
      products: [
        { id: "p1", code: "LAP-1", name: "Laptop", current_stock: 10, minimum_stock: 5, cost_price: 1000 },
        { id: "p2", code: "MON-1", name: "Monitor", current_stock: 8, minimum_stock: 4, cost_price: 500 },
        { id: "p3", code: "MOU-1", name: "Mouse", current_stock: 20, minimum_stock: 5, cost_price: 30 },
      ],
      movements: [
        {
          id: "m1",
          product_id: "p1",
          movement_type: "entrada",
          quantity: 10,
          entry_price: 950,
          supplier: "Mayorista Norte SAC",
          purchase_order_number: "OC-01",
          movement_date: "2026-05-01",
        },
        {
          id: "m2",
          product_id: "p1",
          movement_type: "entrada",
          quantity: 5,
          entry_price: 900,
          supplier: "Mayorista Norte SAC",
          purchase_order_number: "OC-00",
          movement_date: "2026-04-15",
        },
        {
          id: "m3",
          product_id: "p2",
          movement_type: "entrada",
          quantity: 8,
          entry_price: 480,
          supplier: "Distribuidora Sur",
          purchase_order_number: "OC-02",
          movement_date: "2026-05-02",
        },
      ],
      sales: [
        // Venta abierta atrasada que compromete 12 Laptops (déficit 2 vs físico 10)
        { id: "s1", sale_number: "V-1", entity_name: "MINSA", sale_status: "confirmed", delivery_end_date: "2026-05-05" },
        // Venta cancelada: NO debe reservar 50 Laptops
        { id: "s2", sale_number: "V-2", entity_name: "Otro", sale_status: "rechazada", delivery_end_date: "2026-05-01" },
        // Venta ya entregada a tiempo: libera reserva de 6 Monitores y suma a SLA
        { id: "s3", sale_number: "V-3", entity_name: "Essalud", sale_status: "confirmed", delivery_end_date: "2026-05-08" },
        // Venta vence hoy sin entrega en Kanban
        { id: "s4", sale_number: "V-4", entity_name: "Privado", sale_status: "confirmed", delivery_end_date: "2026-05-10" },
        // Venta futura con entrega retrasada (para SLA histórico)
        { id: "s5", sale_number: "V-5", entity_name: "Gobierno", sale_status: "confirmed", delivery_end_date: "2026-05-02" },
      ],
      saleItems: [
        { sale_id: "s1", product_id: "p1", product_code: "LAP-1", quantity: 12 },
        { sale_id: "s2", product_id: "p1", product_code: "LAP-1", quantity: 50 },
        { sale_id: "s3", product_id: "p2", product_code: "MON-1", quantity: 6 },
        { sale_id: "s4", product_id: "p2", product_code: "MON-1", quantity: 5 },
        { sale_id: "s5", product_id: "p3", product_code: "MOU-1", quantity: 3 },
      ],
      deliveries: [
        { sale_id: "s1", delivery_status: "preparing", estimated_delivery_date: "2026-05-05" },
        { sale_id: "s3", delivery_status: "delivered", estimated_delivery_date: "2026-05-08", actual_delivery_date: "2026-05-07" },
        { sale_id: "s5", delivery_status: "signed_guide", estimated_delivery_date: "2026-05-02", actual_delivery_date: "2026-05-04" },
      ],
      lots: [
        { id: "l1", product_id: "p1", quantity: 4, status: "pending", is_archived: false },
        { id: "l2", product_id: "p1", quantity: 9, status: "pending", is_archived: true }, // archivado ignorado
      ],
    },
    refDate,
  )

  const lap = summary.productMap.get("p1")
  assert.equal(lap.physicalStock, 10)
  assert.equal(lap.reservedStock, 12) // s2 rechazada excluida
  assert.equal(lap.pendingLotStock, 4) // l2 archivado excluido
  assert.equal(lap.availableToPromise, 0)
  assert.equal(lap.netShortage, 2)
  assert.equal(lap.reorderGap, 5)
  assert.equal(lap.recommendedPurchaseQty, 5)
  assert.equal(lap.riskLevel, "critical_shortage")
  assert.equal(lap.lastSupplier, "Mayorista Norte SAC")
  assert.equal(lap.lastPurchasePrice, 950)
  assert.equal(lap.estimatedRestockCost, 4750) // 5 * 950

  const mon = summary.productMap.get("p2")
  assert.equal(mon.reservedStock, 5) // s3 ya entregada liberó reserva
  assert.equal(mon.availableToPromise, 3)
  assert.equal(mon.netShortage, 0)
  assert.equal(mon.riskLevel, "low_available")

  // Proveedores y variación de precio
  const norte = summary.suppliers.find((s) => s.supplierName === "Mayorista Norte SAC")
  assert.ok(norte)
  assert.equal(norte.distinctOrdersCount, 2)
  assert.equal(norte.activeShortageCount, 1)
  const lapDetail = norte.products.find((p) => p.productId === "p1")
  assert.equal(lapDetail.lastUnitPrice, 950)
  assert.equal(lapDetail.previousUnitPrice, 900)
  assert.equal(lapDetail.priceChangePct, 5.56)

  // Cola logística y SLA (s3 a tiempo, s5 tarde -> 50%)
  assert.equal(summary.kpis.measuredDeliveriesCount, 2)
  assert.equal(summary.kpis.onTimeDeliveryRatePct, 50)
  assert.equal(summary.kpis.overdueDispatchesCount, 1)
  assert.equal(summary.kpis.dueTodayDispatchesCount, 1)
  assert.equal(summary.kpis.pendingSignedGuideCount, 1) // s3 entregada sin guía firmada
  assert.equal(summary.kpis.shortageAtRiskOrdersCount, 1) // s1

  const exportRows = supply.buildPurchasePlanExportRows(summary.purchasePlan)
  assert.equal(exportRows.length, 2)
  assert.equal(exportRows[0]["Prioridad"], "Crítica (Faltante)")
})

test("evaluateSaleStockRisk agrupa líneas repetidas y detecta insuficiente y stock ajustado", () => {
  const map = new Map([
    [
      "p1",
      {
        productId: "p1",
        code: "LAP-1",
        name: "Laptop",
        physicalStock: 10,
        reservedStock: 6,
        availableToPromise: 4,
        minimumStock: 3,
        lastSupplier: "Proveedor A",
        lastPurchasePrice: 1200,
      },
    ],
    [
      "p2",
      {
        productId: "p2",
        code: "MOU-1",
        name: "Mouse",
        physicalStock: 10,
        reservedStock: 0,
        availableToPromise: 10,
        minimumStock: 5,
        lastSupplier: "Proveedor B",
        lastPurchasePrice: 25,
      },
    ],
  ])

  const report = supply.evaluateSaleStockRisk(
    [
      { product_id: "p1", quantity: 3 },
      { product_id: "p1", quantity: 2 }, // suma 5 > ATP 4 -> insuficiente (déficit 1)
      { product_id: "p2", quantity: 6 }, // queda 4 <= min 5 -> ajustado
    ],
    map,
  )

  assert.equal(report.hasRisk, true)
  assert.equal(report.criticalCount, 1)
  assert.equal(report.warningCount, 1)
  const p1 = report.items.find((i) => i.productId === "p1")
  assert.equal(p1.status, "insufficient")
  assert.equal(p1.deficit, 1)
  assert.equal(p1.suggestedSupplier, "Proveedor A")
})

test("readSupplyChainDataset y readQuickStockCommitment manejan ventas legacy y RLS parcial", async () => {
  const db = client((table) => {
    if (table === "products") {
      return {
        data: [
          { id: "p1", code: "EQ-1", name: "Equipo 1", current_stock: 5, minimum_stock: 2, cost_price: 200, brands: [{ name: "ACME" }] },
        ],
      }
    }
    if (table === "sales") {
      return {
        data: [
          {
            id: "s1",
            sale_number: "V-10",
            entity_name: "Entidad",
            sale_status: "confirmed",
            delivery_end_date: "2026-06-01",
            product_id: "p1",
            product_code: "EQ-1",
            quantity: 3,
          },
        ],
      }
    }
    if (table === "sale_items") return { data: [] }
    if (table === "product_lots") return { data: null, error: new Error("RLS denied") }
    return { data: [] }
  })

  const reads = load("lib/supply-chain-reads.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/list-reads": listReads,
    "@/lib/supply-chain": supply,
  })

  const ds = await reads.readSupplyChainDataset("comp-1")
  assert.equal(ds.productMap.get("p1").reservedStock, 3)
  assert.equal(ds.productMap.get("p1").availableToPromise, 2)
  assert.equal(ds.productMap.get("p1").brandName, "ACME")

  const quick = await reads.readQuickStockCommitment("comp-1", ["p1"])
  assert.equal(quick.get("p1").physicalStock, 5)
})

test("permisos y navegación de Fase 6 (/warehouse/supply-chain) están cableados", () => {
  assert.equal(capabilities.getCommercialPermissions("admin", null).canAccessSupplyChain, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Almacén").canAccessSupplyChain, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Logística").canAccessSupplyChain, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Compras").canAccessSupplyChain, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Jefatura de Ventas").canAccessSupplyChain, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Ventas").canAccessSupplyChain, false)

  assert.ok(capabilities.getAccessibleModules("user", "Almacén").some((m) => m.href === "/warehouse/supply-chain"))
  assert.ok(!capabilities.getAccessibleModules("user", "Mesa de Partes").some((m) => m.href === "/warehouse/supply-chain"))

  const sidebar = readFileSync("components/layout/app-sidebar.tsx", "utf8")
  const saleForm = readFileSync("components/sales/multi-product-sale-form.tsx", "utf8")
  const page = readFileSync("app/(dashboard)/warehouse/supply-chain/page.tsx", "utf8")

  assert.match(sidebar, /url:\s*"\/warehouse\/supply-chain"/)
  assert.match(saleForm, /evaluateSaleStockRisk/)
  assert.match(page, /readSupplyChainDataset/)
})
