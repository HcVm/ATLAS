const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { load, client } = require("./phase2-fixtures.cjs")

const capabilities = load("lib/role-capabilities.ts")
const ci = load("lib/commercial-intelligence.ts")
const listReads = load("lib/list-reads.ts")
const lifecycle = load("lib/operation-lifecycle.ts", {
  "@/lib/role-capabilities": capabilities,
})
const profitability = load("lib/profitability.ts", {
  "@/lib/operation-lifecycle": lifecycle,
})

test("classifyLossReason categoriza motivos de pérdida y vencimiento", () => {
  assert.equal(ci.classifyLossReason("Perdimos por precio frente a competencia", "rejected"), "Precio / Competencia")
  assert.equal(ci.classifyLossReason("Sin stock para entrega inmediata", "rejected"), "Stock / Plazo de entrega")
  assert.equal(ci.classifyLossReason("No cumple especificación técnica de ficha", "rejected"), "Especificación técnica")
  assert.equal(ci.classifyLossReason(null, "expired"), "Vencida / Sin respuesta")
  assert.equal(ci.classifyLossReason("Decisión interna", "rejected"), "Otro / Sin motivo registrado")
})

test("analyzeCommercialIntelligence calcula embudo, conversión, CRM y oportunidades Perú Compras", () => {
  const refDate = new Date("2026-05-10T12:00:00Z")

  const summary = ci.analyzeCommercialIntelligence(
    {
      quotations: [
        { id: "q1", quotation_number: "COT-1", quotation_date: "2026-04-01", valid_until: "2026-04-15", status: "approved", entity_id: "e1", entity_name: "MINSA", entity_ruc: "20131373237", owner_name: "Ana" },
        { id: "q2", quotation_number: "COT-2", quotation_date: "2026-04-10", valid_until: "2026-04-25", status: "approved", entity_id: "e1", entity_name: "MINSA", entity_ruc: "20131373237", owner_name: "Ana" },
        { id: "q3", quotation_number: "COT-3", quotation_date: "2026-04-12", valid_until: "2026-04-20", status: "rejected", entity_id: "e2", entity_name: "Essalud", entity_ruc: "20131257750", observations: "Precio muy caro", owner_name: "Luis" },
        { id: "q4", quotation_number: "COT-4", quotation_date: "2026-05-05", valid_until: "2026-05-12", status: "sent", entity_id: "e2", entity_name: "Essalud", entity_ruc: "20131257750", owner_name: "Luis" },
      ],
      quotationItems: [
        { quotation_id: "q1", product_brand: "MARCA A", quantity: 2, offer_total_with_tax: 2000 },
        { quotation_id: "q2", product_brand: "MARCA A", quantity: 1, offer_total_with_tax: 1000 },
        { quotation_id: "q3", product_brand: "MARCA B", quantity: 1, platform_total: 1500 },
        { quotation_id: "q4", product_brand: "MARCA B", quantity: 2, platform_total: 3000 },
      ],
      sales: [
        { id: "s1", sale_number: "V-1", sale_date: "2026-04-06", quotation_code: "COT-1", entity_id: "e1", entity_name: "MINSA", entity_ruc: "20131373237", sale_status: "confirmed", total_sale: 2100 },
      ],
      entities: [
        { id: "e1", name: "MINSA", ruc: "20131373237", client_type: "government" },
        { id: "e2", name: "Essalud", ruc: "20131257750", client_type: "government" },
        { id: "e3", name: "UNMSM", ruc: "20148092282", client_type: "government" },
      ],
      followUps: [
        { id: "f1", client_id: "e1", notes: "Llamada", status: "contactado", created_at: "2026-04-01T10:00:00Z" },
      ],
      brandAlerts: [
        { id: "a1", brand_name: "MARCA A", orden_electronica: "OE-1", status: "pending" },
        { id: "a2", brand_name: "MARCA B", orden_electronica: "OE-2", status: "attended" },
      ],
      openDataEntries: [
        { id: "od1", ruc_entidad: "20148092282", orden_electronica: "OE-900", monto_total_entrega: 12000 },
      ],
    },
    refDate,
  )

  // Embudo: q1 convertida (5d), q2 aprobada sin venta, q3 rechazada (precio), q4 enviada por vencer (2d)
  assert.equal(summary.funnel.convertedCount, 1)
  assert.equal(summary.funnel.convertedAmount, 2100)
  assert.equal(summary.funnel.approvedCount, 1)
  assert.equal(summary.funnel.rejectedCount, 1)
  assert.equal(summary.funnel.sentCount, 1)
  assert.equal(summary.funnel.avgConversionDays, 5)
  assert.equal(summary.funnel.approvalToSalePct, 50)
  assert.equal(summary.funnel.winRatePct, 33.33) // 1 / (1+1+1)

  assert.equal(summary.approvedNotConverted.length, 1)
  assert.equal(summary.approvedNotConverted[0].quotationNumber, "COT-2")
  assert.equal(summary.expiringQuotes.length, 1)
  assert.equal(summary.expiringQuotes[0].quotationNumber, "COT-4")
  assert.equal(summary.expiringQuotes[0].daysUntilExpiry, 2)
  assert.equal(summary.lossReasons[0].reason, "Precio / Competencia")

  // CRM: UNMSM nunca contactado + compras en Perú Compras -> oportunidad de mercado
  const unmsm = summary.byEntity.find((e) => e.entityRuc === "20148092282")
  assert.equal(unmsm.followUpStatus, "never_contacted")
  assert.equal(unmsm.hasMarketOpportunity, true)
  assert.equal(unmsm.openDataSpend, 12000)

  const minsa = summary.byEntity.find((e) => e.entityRuc === "20131373237")
  assert.equal(minsa.followUpStatus, "cooling") // último toque 2026-04-10 (30d exactos -> cooling)

  assert.equal(summary.brandAlerts.pendingCount, 1)
  assert.equal(summary.brandAlerts.attendedCount, 1)

  const rows = ci.buildCommercialIntelligenceExportRows(summary)
  assert.equal(rows.length, 3)
})

test("computeMarketPriceBenchmark calcula percentiles exactos, filtros y advertencia de muestra", () => {
  const refDate = new Date("2026-05-10T12:00:00Z")
  const entries = [
    { id: "1", precio_unitario: 100, cantidad_entrega: 2, monto_total_entrega: 200, dep_entrega: "LIMA", ruc_entidad: "1", fecha_publicacion: "2026-05-01", acuerdo_marco: "AM-1" },
    { id: "2", precio_unitario: 200, cantidad_entrega: 1, monto_total_entrega: 200, dep_entrega: "LIMA", ruc_entidad: "2", fecha_publicacion: "2026-04-20", acuerdo_marco: "AM-1" },
    { id: "3", precio_unitario: 300, cantidad_entrega: 3, monto_total_entrega: 900, dep_entrega: "CUSCO", ruc_entidad: "3", fecha_publicacion: "2026-04-15", acuerdo_marco: "AM-2" },
    { id: "4", precio_unitario: 400, cantidad_entrega: 1, monto_total_entrega: 400, dep_entrega: "LIMA", ruc_entidad: "4", fecha_publicacion: "2025-01-01", acuerdo_marco: "AM-1" },
  ]

  const all = ci.computeMarketPriceBenchmark(entries, {}, refDate)
  assert.equal(all.sampleSize, 4)
  assert.equal(all.min, 100)
  assert.equal(all.max, 400)
  assert.equal(all.median, 250)
  assert.equal(all.p25, 175)
  assert.equal(all.p75, 325)
  assert.equal(all.lowSampleWarning, true)

  const filtered = ci.computeMarketPriceBenchmark(entries, { department: "lima", maxDays: 90 }, refDate)
  assert.equal(filtered.sampleSize, 2)
  assert.equal(filtered.median, 150)
})

test("readCommercialIntelligenceDataset y readMarketPriceReference toleran RLS y sanitizan", async () => {
  const db = client((table) => {
    if (table === "brand_alerts") return { data: null, error: new Error("RLS denied") }
    if (table === "open_data_entries") {
      return {
        data: [
          { id: "od-1", precio_unitario: 500, cantidad_entrega: 2, monto_total_entrega: 1000, dep_entrega: "LIMA", fecha_publicacion: "2026-05-01" },
        ],
      }
    }
    return { data: [] }
  })
  const search = load("lib/global-search.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/role-capabilities": capabilities,
    "@/lib/operation-lifecycle": lifecycle,
    "@/lib/profitability": profitability,
  })
  const reads = load("lib/commercial-intelligence-reads.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/list-reads": listReads,
    "@/lib/global-search": search,
    "@/lib/commercial-intelligence": ci,
  })

  const ds = await reads.readCommercialIntelligenceDataset("comp-1", "2026")
  assert.equal(ds.brandAlerts.total, 0)

  const empty = await reads.readMarketPriceReference({ searchTerm: "a" })
  assert.equal(empty.sampleSize, 0)

  const bench = await reads.readMarketPriceReference({ searchTerm: "laptop,%()" })
  assert.equal(bench.sampleSize, 1)
  assert.equal(bench.median, 500)
})

test("permisos y navegación de Fase 7 (/sales/intelligence) están cableados", () => {
  assert.equal(capabilities.getCommercialPermissions("admin", null).canAccessCommercialIntelligence, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Ventas").canAccessCommercialIntelligence, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Acuerdos Marco").canAccessCommercialIntelligence, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Mesa de Partes").canAccessCommercialIntelligence, false)

  assert.ok(capabilities.getAccessibleModules("user", "Ventas").some((m) => m.href === "/sales/intelligence"))
  assert.ok(!capabilities.getAccessibleModules("user", "Mesa de Partes").some((m) => m.href === "/sales/intelligence"))

  const sidebar = readFileSync("components/layout/app-sidebar.tsx", "utf8")
  const page = readFileSync("app/(dashboard)/sales/intelligence/page.tsx", "utf8")
  const qForm = readFileSync("components/quotations/multi-product-quotation-form.tsx", "utf8")
  assert.match(sidebar, /url:\s*"\/sales\/intelligence"/)
  assert.match(page, /readCommercialIntelligenceDataset/)
  assert.match(qForm, /readMarketPriceReference/)
})
