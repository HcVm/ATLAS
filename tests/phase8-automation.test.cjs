const test = require("node:test")
const assert = require("node:assert/strict")
const { existsSync, readFileSync } = require("node:fs")
const { load } = require("./phase2-fixtures.cjs")

const capabilities = load("lib/role-capabilities.ts")
const auto = load("lib/automation-engine.ts")

test("getLimaDateTimeParts, addDaysToDateString e isAuthorizedAutomationRequest funcionan con precisión", () => {
  // 2026-05-11 02:30 UTC es todavía 2026-05-10 21:30 en America/Lima (-05:00)
  const parts = auto.getLimaDateTimeParts(new Date("2026-05-11T02:30:00Z"))
  assert.equal(parts.date, "2026-05-10")
  assert.equal(parts.hour, 21)
  assert.equal(parts.minute, 30)

  assert.equal(auto.addDaysToDateString("2026-12-31", 1), "2027-01-01")
  assert.equal(auto.addDaysToDateString("2026-02-28", 1), "2026-03-01")

  assert.equal(
    auto.isAuthorizedAutomationRequest({ authorizationHeader: "Bearer s3cr3t", cronSecret: "s3cr3t" }),
    true,
  )
  assert.equal(
    auto.isAuthorizedAutomationRequest({ authorizationHeader: "Bearer wrong", cronSecret: "s3cr3t" }),
    false,
  )
  assert.equal(auto.isAuthorizedAutomationRequest({ userRole: "admin" }), true)
  assert.equal(auto.isAuthorizedAutomationRequest({ userRole: "supervisor" }), true)
  assert.equal(auto.isAuthorizedAutomationRequest({ userRole: "user" }), false)
  assert.equal(auto.isAuthorizedAutomationRequest({}), false)
})

function sampleSnapshot() {
  return {
    companyName: "ATLAS Demo",
    generatedAt: "2026-05-10T15:00:00Z",
    finance: {
      totalRevenue: 50000,
      activeCount: 10,
      costedCount: 8,
      missingCostCount: 2,
      totalNetContribution: 9000,
      weightedNetMarginPct: 22.5,
      totalOpenReceivables: 18000,
      overdueDebtAmount: 6000,
      overdueDebtCount: 1,
      docBlockedAmount: 12000,
      docBlockedCount: 2,
      awaitingPaymentAmount: 0,
      averageOpenDays: 42,
      exceptions: {
        overdueReceivables: [
          { saleId: "s-ov", saleNumber: "V-01", entityName: "MINSA", revenue: 6000, collectionDays: 55 },
        ],
        docBlockedReceivables: [
          {
            saleId: "s-db",
            saleNumber: "V-02",
            entityName: "Essalud",
            revenue: 12000,
            lifecycle: { responsibleArea: "Contabilidad", blockingReasons: ["Falta confirmación contable."] },
          },
        ],
        belowMarginThreshold: [
          { saleId: "s-lm", saleNumber: "V-03", entityName: "UNMSM", revenue: 4000, netMarginPct: 6.2, netContribution: 248 },
        ],
        missingCostData: [
          { saleId: "s-mc", saleNumber: "V-04", entityName: "UNI", revenue: 3000 },
        ],
      },
    },
    supply: {
      kpis: {
        totalPhysicalUnits: 40,
        totalReservedUnits: 30,
        totalAvailableUnits: 12,
        criticalShortageSkus: 1,
        recommendedPurchaseSkus: 2,
        estimatedRestockBudget: 2500,
        overdueDispatchesCount: 1,
        dueTodayDispatchesCount: 1,
        noDeliveryDispatchesCount: 0,
        pendingSignedGuideCount: 1,
        onTimeDeliveryRatePct: 80,
      },
      products: [
        {
          productId: "p1",
          code: "LAP-1",
          riskLevel: "critical_shortage",
          netShortage: 2,
          physicalStock: 3,
          reservedStock: 5,
          recommendedPurchaseQty: 5,
          estimatedRestockCost: 2500,
          lastSupplier: "Mayorista Norte",
        },
      ],
      dispatches: [
        {
          saleId: "s-d1",
          saleNumber: "V-05",
          entityName: "MINEDU",
          queue: "overdue",
          daysUntilDeadline: -3,
          hasDeliveryRecord: true,
          deliveryStatus: "preparing",
          hasStockShortage: true,
          shortageProducts: ["LAP-1"],
        },
        {
          saleId: "s-d2",
          saleNumber: "V-06",
          entityName: "MTC",
          queue: "due_today",
          daysUntilDeadline: 0,
          hasDeliveryRecord: true,
          deliveryStatus: "shipped",
          hasStockShortage: false,
          shortageProducts: [],
        },
      ],
    },
    intelligence: {
      funnel: { convertedCount: 4, convertedAmount: 20000, winRatePct: 50 },
      kpis: {
        approvedNotConvertedCount: 1,
        approvedNotConvertedAmount: 8500,
        expiringCount: 1,
        marketOpportunityCount: 1,
        pendingBrandAlertsCount: 3,
      },
      approvedNotConverted: [
        { quotationId: "q1", quotationNumber: "COT-9", entityName: "ONPE", amount: 8500, ownerName: "Ana", daysSinceQuote: 4 },
      ],
      expiringQuotes: [
        { quotationId: "q2", quotationNumber: "COT-10", entityName: "RENIEC", amount: 2200, daysUntilExpiry: 2 },
      ],
      byEntity: [
        { entityKey: "2010", entityName: "INDECI", hasMarketOpportunity: true, openDataOrdersCount: 2, openDataSpend: 15000 },
      ],
      brandAlerts: { pendingCount: 3 },
    },
  }
}

test("buildExecutiveActionQueue prioriza severidades y cubre los 4 módulos", () => {
  const queue = auto.buildExecutiveActionQueue(sampleSnapshot())
  assert.ok(queue.length >= 9)
  assert.equal(queue[0].severity, "critical")
  assert.equal(queue[queue.length - 1].severity, "medium")

  // Verificar que los tres primeros son críticos y no hay desorden
  const ranks = { critical: 0, high: 1, medium: 2 }
  for (let i = 1; i < queue.length; i++) {
    assert.ok(ranks[queue[i].severity] >= ranks[queue[i - 1].severity])
  }

  assert.ok(queue.some((a) => a.title.includes("Deuda vencida")))
  assert.ok(queue.some((a) => a.title.includes("Bloqueo documental")))
  assert.ok(queue.some((a) => a.title.includes("Faltante comprometido")))
  assert.ok(queue.some((a) => a.title.includes("Despacho atrasado")))
  assert.ok(queue.some((a) => a.title.includes("Cotización aprobada sin venta")))
  assert.ok(queue.some((a) => a.title.includes("alerta(s) de marca")))

  const exportRows = auto.buildActionQueueExportRows(queue)
  assert.equal(exportRows.length, queue.length)
  assert.ok(exportRows[0]["Acción Recomendada"])
})

test("answerCopilotQuestion responde las 6 intenciones con cifras exactas y maneja snapshot vacío", () => {
  const snap = sampleSnapshot()

  const summary = auto.answerCopilotQuestion("¿Qué es lo más urgente hoy?", snap)
  assert.equal(summary.intent, "executive_summary")
  assert.match(summary.answer, /3 crítica\(s\)/)

  const col = auto.answerCopilotQuestion("¿Cómo está la cartera vencida y el bloqueo documental?", snap)
  assert.equal(col.intent, "collections")
  assert.match(col.answer, /6,000\.00/)
  assert.match(col.answer, /12,000\.00/)

  const prof = auto.answerCopilotQuestion("¿Cuál es nuestro margen neto y rentabilidad?", snap)
  assert.equal(prof.intent, "profitability")
  assert.match(prof.answer, /22\.5%/)

  const sup = auto.answerCopilotQuestion("¿Qué faltantes de stock debemos comprar?", snap)
  assert.equal(sup.intent, "supply_shortages")
  assert.match(sup.answer, /LAP-1/)

  const dis = auto.answerCopilotQuestion("¿Hay despachos atrasados?", snap)
  assert.equal(dis.intent, "dispatches")
  assert.match(dis.answer, /80\.0%/)

  const com = auto.answerCopilotQuestion("¿Cuál es el win rate de cotizaciones?", snap)
  assert.equal(com.intent, "commercial")
  assert.match(com.answer, /50\.0%/)

  const empty = auto.answerCopilotQuestion("resumen", {
    companyName: "Vacía",
    finance: null,
    supply: null,
    intelligence: null,
    generatedAt: "",
  })
  assert.match(empty.answer, /Aún no hay datos/)
})

test("vercel.json, cron routes, retiro de Atlix y permisos de Fase 8 están correctamente cableados", () => {
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"))
  const paths = vercel.crons.map((c) => c.path)
  assert.deepEqual(paths, [
    "/api/migrate-pending-tasks",
    "/api/check-calendar-notifications",
    "/api/check-attendance-notifications",
  ])

  const cal = readFileSync("app/api/check-calendar-notifications/route.ts", "utf8")
  const att = readFileSync("app/api/check-attendance-notifications/route.ts", "utf8")
  const layout = readFileSync("app/(dashboard)/layout.tsx", "utf8")
  const sidebar = readFileSync("components/layout/app-sidebar.tsx", "utf8")

  assert.match(cal, /isAuthorizedAutomationRequest/)
  assert.match(cal, /getLimaDateTimeParts/)
  assert.match(att, /isAuthorizedAutomationRequest/)
  assert.match(att, /getLimaDateTimeParts/)
  assert.doesNotMatch(att, /\.eq\("active",\s*true\)/)
  assert.equal(existsSync("components/atlas-assistant.tsx"), false)
  assert.equal(existsSync("app/api/gemini/chat/route.ts"), false)
  assert.doesNotMatch(layout, /AtlasAssistant|atlas-assistant/)
  assert.match(sidebar, /url:\s*"\/automation"/)

  assert.equal(capabilities.getCommercialPermissions("admin", null).canAccessAutomation, true)
  assert.equal(capabilities.getCommercialPermissions("supervisor", "Ventas").canAccessAutomation, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Gerencia").canAccessAutomation, true)
  assert.equal(capabilities.getCommercialPermissions("user", "Mesa de Partes").canAccessAutomation, false)
  assert.ok(capabilities.getAccessibleModules("admin", null).some((m) => m.href === "/automation"))
})
