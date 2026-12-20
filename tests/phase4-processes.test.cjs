const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { load, client } = require("./phase2-fixtures.cjs")

const capabilities = load("lib/role-capabilities.ts")
const margin = load("lib/quotation-margin.ts")
const lifecycle = load("lib/operation-lifecycle.ts", {
  "@/lib/role-capabilities": capabilities,
})
const profitability = load("lib/profitability.ts", {
  "@/lib/operation-lifecycle": lifecycle,
})

test("computeQuotationEconomics calcula márgenes, comisión sin IGV y alertas", () => {
  const healthy = margin.computeQuotationEconomics(
    [
      {
        product_code: "P-01",
        product_name: "Laptop",
        quantity: 2,
        platform_unit_price_with_tax: 1180,
        supplier_unit_price_with_tax: 800,
        offer_unit_price_with_tax: 1180,
        budget_ceiling_unit_price_with_tax: 1200,
      },
    ],
    5,
  )

  assert.equal(healthy.finalTotal, 2360)
  assert.equal(healthy.supplierTotal, 1600)
  assert.equal(Math.round(healthy.commissionBaseAmount), 2000)
  assert.equal(Math.round(healthy.commissionAmount), 100)
  assert.equal(healthy.estimatedGrossMargin, 760)
  assert.equal(healthy.netContribution, 660)
  assert.equal(healthy.hasCompleteSupplierCosts, true)
  assert.equal(healthy.exceededCeilingItems.length, 0)
  assert.equal(healthy.warnings.length, 0)

  const risky = margin.computeQuotationEconomics(
    [
      {
        product_code: "P-02",
        product_name: "Monitor",
        quantity: 1,
        platform_unit_price_with_tax: 500,
        supplier_unit_price_with_tax: 480,
        offer_unit_price_with_tax: 550,
        budget_ceiling_unit_price_with_tax: 520,
      },
      {
        product_code: "P-03",
        product_name: "Mouse",
        quantity: 3,
        platform_unit_price_with_tax: 50,
        supplier_unit_price_with_tax: null,
        offer_unit_price_with_tax: null,
        budget_ceiling_unit_price_with_tax: null,
      },
    ],
    10,
  )

  assert.equal(risky.hasCompleteSupplierCosts, false)
  assert.equal(risky.missingCostCount, 1)
  assert.equal(risky.exceededCeilingItems.length, 1)
  assert.equal(risky.exceededCeilingItems[0].product_code, "P-02")
  assert.ok(risky.warnings.some((w) => w.includes("costo de proveedor")))
  assert.ok(risky.warnings.some((w) => w.includes("techo presupuestal")))

  const negative = margin.computeQuotationEconomics(
    [
      {
        product_code: "P-04",
        product_name: "Impresora",
        quantity: 1,
        platform_unit_price_with_tax: 1000,
        supplier_unit_price_with_tax: 990,
        offer_unit_price_with_tax: 1000,
      },
    ],
    10,
  )
  assert.ok(negative.netMarginPct < 0)
  assert.ok(negative.warnings.some((w) => w.includes("negativo")))
})

test("evaluateOperationLifecycle separa bloqueo documental de deuda vencida por tipo de cliente", () => {
  // Gobierno por OCAM/SIAF de respaldo
  assert.equal(
    lifecycle.resolveClientKind(null, { ocam: "OCAM-123" }),
    "government",
  )
  assert.equal(lifecycle.resolveClientKind("private", { ocam: "OCAM-123" }), "private")

  // Caso 1: Gobierno entregado pero sin guía firmada ni comprobante confirmado -> Bloqueo Documental (NO deuda vencida)
  const docBlocked = lifecycle.evaluateOperationLifecycle({
    sale: { sale_status: "confirmed", client_type: "government", ocam: "OCAM-10", exp_siaf: "0044" },
    deliveries: [{ delivery_status: "delivered", tracking_number: null }],
    vouchers: [{ file_name: "F001-12.pdf", admin_confirmed: true, accounting_confirmed: false }],
    collections: [{ collection_status: "rojo", days_in_current_status: 45, payment_deadline_days: 30 }],
    attachmentsCount: 0,
  })
  assert.equal(docBlocked.clientKind, "government")
  assert.equal(docBlocked.blockKind, "blocked_documentation")
  assert.equal(docBlocked.blockLabel, "Bloqueo Documental")
  assert.equal(docBlocked.totalCount, 5)
  assert.ok(docBlocked.blockingReasons.some((r) => r.includes("guía firmada")))
  assert.ok(docBlocked.blockingReasons.some((r) => r.includes("Contabilidad")))

  // Caso 2: Gobierno con documentación completa y cobranza vencida -> Deuda Vencida
  const overdue = lifecycle.evaluateOperationLifecycle({
    sale: { sale_status: "confirmed", client_type: "government", ocam: "OCAM-10", exp_siaf: "0044" },
    deliveries: [{ delivery_status: "signed_guide", tracking_number: "G-900" }],
    vouchers: [{ file_name: "F001-12.pdf", admin_confirmed: true, accounting_confirmed: true }],
    collections: [{ collection_status: "amarillo", days_in_current_status: 35, payment_deadline_days: 30 }],
    attachmentsCount: 2,
  })
  assert.equal(overdue.blockKind, "overdue_payment")
  assert.equal(overdue.blockLabel, "Deuda Vencida")
  assert.equal(overdue.responsibleArea, "Cobranzas")

  // Caso 3: Privado con entrega completada y comprobante confirmado, dentro de plazo
  const privateOk = lifecycle.evaluateOperationLifecycle({
    sale: { sale_status: "confirmed", client_type: "private" },
    deliveries: [{ delivery_status: "delivered", tracking_number: "G-12" }],
    vouchers: [{ file_name: "B001-3.pdf", admin_confirmed: true, accounting_confirmed: true }],
    collections: [{ collection_status: "verde", days_in_current_status: 5, payment_deadline_days: 30 }],
  })
  assert.equal(privateOk.clientKind, "private")
  assert.equal(privateOk.totalCount, 4)
  assert.equal(privateOk.completedCount, 3)
  assert.equal(privateOk.blockKind, "awaiting_payment")

  // Caso 4: Operación completa
  const done = lifecycle.evaluateOperationLifecycle({
    sale: { sale_status: "paid", client_type: "private" },
    deliveries: [{ delivery_status: "delivered" }],
    vouchers: [{ file_name: "F001.pdf", admin_confirmed: true, accounting_confirmed: true }],
    collections: [{ collection_status: "pagado", days_in_current_status: 0 }],
  })
  assert.equal(done.blockKind, "completed")
  assert.equal(done.completedCount, done.totalCount)

  // Caso 5: En despacho
  const logistics = lifecycle.evaluateOperationLifecycle({
    sale: { sale_status: "confirmed", client_type: "government", ocam: "OCAM-1" },
    deliveries: [],
    vouchers: [],
    collections: [],
  })
  assert.equal(logistics.blockKind, "blocked_logistics")
  assert.equal(logistics.responsibleArea, "Logística / Almacén")

  // Caso 6: Cancelada
  const cancelled = lifecycle.evaluateOperationLifecycle({
    sale: { sale_status: "rechazada", client_type: "private" },
    deliveries: [],
    vouchers: [],
    collections: [],
  })
  assert.equal(cancelled.blockKind, "cancelled")
})

test("Las series conservan signos literales en la búsqueda exacta y distinguen un error de una ausencia", async () => {
  let failure = false
  const trace = load("lib/serial-traceability.ts", {
    "@/lib/supabase": { supabase: client((table, methods, calls) => {
      assert.equal(table, "product_serials")
      assert.deepEqual(methods.eq, ["company_id","demo"])
      if (!methods.ilike) assert.ok(calls.some(([name,args]) =>
        name === "eq" && args[0] === "serial_number" && args[1] === "QA_123"))
      return failure ? {error:new Error("lectura interrumpida")} : {data:[]}
    }) },
    "@/lib/global-search": { sanitizeSearchTerm: text => text.replace("_"," ") },
    "@/lib/role-capabilities": capabilities,
  })
  assert.equal(await trace.readSerialTraceability(" QA_123 ","demo"),null)
  failure = true
  await assert.rejects(trace.readSerialTraceability("QA_123","demo"), /lectura interrumpida/)
})

test("readSerialTraceability reúne lote, venta, garantía, entrega y tickets tolerando RLS", async () => {
  const db = client((table) => {
    if (table === "product_serials") {
      return {
        data: [
          {
            id: "ser-1",
            serial_number: "SN-ABC-001",
            product_id: "prod-1",
            product_code: "LAP-01",
            product_name: "Laptop Pro",
            lot_id: "lot-1",
            sale_id: "sale-1",
            status: "delivered",
            created_at: "2026-04-01T10:00:00Z",
          },
        ],
      }
    }
    if (table === "product_lots") {
      return {
        data: {
          id: "lot-1",
          lot_number: "L-2026-01",
          quantity: 10,
          status: "delivered",
          generated_date: "2026-04-01T10:00:00Z",
          ingress_date: "2026-04-02T10:00:00Z",
          delivery_date: "2026-04-10T10:00:00Z",
        },
      }
    }
    if (table === "products") {
      return { data: null, error: new Error("RLS denied") }
    }
    if (table === "sales") {
      return {
        data: {
          id: "sale-1",
          sale_number: "VEN-2026-ARM-0001",
          sale_date: "2026-04-05",
          entity_name: "MINSA",
          entity_ruc: "20131373237",
          ocam: "OCAM-77",
          exp_siaf: "0110",
          sale_status: "confirmed",
          total_sale: 4500,
          warranty_number: "CG-2026-009",
          linked_warranty_number: null,
        },
      }
    }
    if (table === "deliveries") {
      return {
        data: [
          {
            id: "del-1",
            delivery_status: "signed_guide",
            tracking_number: "G-555",
            actual_delivery_date: "2026-04-10",
            estimated_delivery_date: "2026-04-09",
            delivery_address: "Lima",
          },
        ],
      }
    }
    if (table === "support_tickets") {
      return {
        data: [
          {
            id: "tk-1",
            ticket_number: "TK-001",
            title: "Revisión SN-ABC-001",
            status: "open",
            priority: "high",
            created_at: "2026-05-01T12:00:00Z",
          },
        ],
      }
    }
    return { data: [] }
  })

  const searchMod = load("lib/global-search.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/role-capabilities": capabilities,
    "@/lib/operation-lifecycle": lifecycle,
    "@/lib/profitability": profitability,
  })
  const traceMod = load("lib/serial-traceability.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/global-search": searchMod,
    "@/lib/role-capabilities": capabilities,
  })

  const rec = await traceMod.readSerialTraceability("SN-ABC-001", "comp-1")
  assert.ok(rec)
  assert.equal(rec.serial.serial_number, "SN-ABC-001")
  assert.equal(rec.lot.lot_number, "L-2026-01")
  assert.equal(rec.product, null) // RLS tolerada
  assert.deepEqual(rec.unavailable, ["Producto"])
  assert.equal(rec.sale.warranty_number, "CG-2026-009")
  assert.equal(rec.supportTickets.length, 1)
  assert.deepEqual(
    rec.events.map((e) => e.type),
    ["lot", "ingress", "sale", "delivery", "support"],
  )
})

test("readOperationDossier enriquece con lifecycle, client_type y garantías", async () => {
  const db = client((table) => {
    if (table === "sales") {
      return {
        data: {
          id: "s1",
          sale_number: "V-010",
          sale_date: "2026-05-02",
          entity_id: "e1",
          entity_name: "Essalud",
          entity_ruc: "20131257750",
          entity_executing_unit: null,
          ocam: "OCAM-9",
          exp_siaf: "0120",
          physical_order: null,
          quotation_code: "COT-9",
          sale_status: "confirmed",
          total_sale: 2400,
          final_destination: "Lima",
          delivery_start_date: null,
          delivery_end_date: null,
          warehouse_manager: "Luis",
          observations: null,
          warranty_number: "CG-100",
          linked_warranty_number: null,
          profiles: [{ full_name: "Ana" }],
        },
      }
    }
    if (table === "sales_entities") return { data: [{ id: "e1", client_type: "government" }] }
    if (table === "deliveries") {
      return {
        data: [{ id: "d1", delivery_status: "signed_guide", tracking_number: "G-1", actual_delivery_date: "2026-05-05" }],
      }
    }
    if (table === "delivery_attachments") return { data: [{ id: "a1", delivery_id: "d1" }] }
    if (table === "payment_vouchers") {
      return { data: [{ id: "v1", file_name: "F001.pdf", status: "pending", admin_confirmed: true, accounting_confirmed: false, uploaded_at: "2026-05-06" }] }
    }
    if (table === "collection_tracking") {
      return { data: [{ id: "c1", collection_status: "rojo", days_in_current_status: 40, payment_deadline_days: 30, status_start_date: "2026-05-07" }] }
    }
    return { data: [] }
  })

  const { readOperationDossier } = load("lib/global-search.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/role-capabilities": capabilities,
    "@/lib/operation-lifecycle": lifecycle,
    "@/lib/profitability": profitability,
  })

  const dossier = await readOperationDossier("s1")
  assert.equal(dossier.sale.client_type, "government")
  assert.equal(dossier.sale.warranty_number, "CG-100")
  assert.equal(dossier.attachmentsCount, 1)
  assert.equal(dossier.lifecycle.blockKind, "blocked_documentation")
})

test("flujos de Fase 4 están integrados en cotizaciones, ventas, lotes y expediente", () => {
  const quotations = readFileSync("app/(dashboard)/quotations/page.tsx", "utf8")
  const qForm = readFileSync("components/quotations/multi-product-quotation-form.tsx", "utf8")
  const sales = readFileSync("app/(dashboard)/sales/page.tsx", "utf8")
  const sForm = readFileSync("components/sales/multi-product-sale-form.tsx", "utf8")
  const lots = readFileSync("app/(dashboard)/warehouse/lots-serials/page.tsx", "utf8")
  const dossier = readFileSync("components/operations/operation-dossier-dialog.tsx", "utf8")

  assert.match(quotations, /Duplicar Cotización/)
  assert.match(quotations, /Convertir a Venta/)
  assert.match(qForm, /computeQuotationEconomics/)
  assert.match(sales, /fromQuotation/)
  assert.match(sForm, /initialQuotationCode/)
  assert.match(lots, /SerialTraceDialog/)
  assert.match(dossier, /Checklist Operativo y Documental/)
})
