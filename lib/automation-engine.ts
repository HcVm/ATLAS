import type { FinancialPortfolioSummary } from "@/lib/profitability"
import type { SupplyChainSummary } from "@/lib/supply-chain"
import type { CommercialIntelligenceSummary } from "@/lib/commercial-intelligence"

export type ActionSeverity = "critical" | "high" | "medium"
export type ActionCategory = "finanzas" | "logistica" | "compras" | "comercial"

export interface ExecutiveActionItem {
  id: string
  category: ActionCategory
  severity: ActionSeverity
  title: string
  description: string
  impactAmount: number | null
  ownerArea: string
  href: string
  saleId?: string | null
  playbook: string
}

export interface OperationalSnapshot {
  companyName: string
  finance: FinancialPortfolioSummary | null
  supply: SupplyChainSummary | null
  intelligence: CommercialIntelligenceSummary | null
  generatedAt: string
}

export type CopilotIntent =
  | "executive_summary"
  | "collections"
  | "profitability"
  | "supply_shortages"
  | "dispatches"
  | "commercial"
  | "general"

export interface CopilotAnswer {
  answer: string
  intent: CopilotIntent
  highlights: Array<{ label: string; value: string }>
  suggestedLinks: Array<{ label: string; href: string }>
}

export interface ScheduledAutomationJob {
  id: string
  name: string
  path: string
  cronUtc: string
  scheduleLima: string
  protection: string
  idempotency: string
  description: string
}

export const SCHEDULED_AUTOMATION_JOBS: ScheduledAutomationJob[] = [
  {
    id: "migrate-pending-tasks",
    name: "Migración diaria de tareas pendientes",
    path: "/api/migrate-pending-tasks",
    cronUtc: "1 5 * * *",
    scheduleLima: "00:01 America/Lima",
    protection: "CRON_SECRET / Admin",
    idempotency: "Evita duplicados por tarea origen y fecha del tablero",
    description: "Traslada tareas pendientes o en curso de días previos al tablero de hoy y cierra tableros vencidos.",
  },
  {
    id: "check-calendar-notifications",
    name: "Recordatorios de eventos de calendario",
    path: "/api/check-calendar-notifications",
    cronUtc: "0 12 * * *",
    scheduleLima: "07:00 America/Lima",
    protection: "CRON_SECRET / Admin",
    idempotency: "Solo procesa notification_sent = false y marca true tras insertar",
    description: "Envía avisos matutinos en hora de Lima para eventos pendientes de hoy y mañana con el navegador cerrado.",
  },
  {
    id: "check-attendance-notifications",
    name: "Control diario de asistencia",
    path: "/api/check-attendance-notifications",
    cronUtc: "5 23 * * *",
    scheduleLima: "18:05 America/Lima",
    protection: "CRON_SECRET / Admin",
    idempotency: "Flags late_notification_sent / incomplete_notification_sent + dedup por día",
    description: "Detecta tardanzas, faltas y marcaciones sin salida al cierre de jornada en hora de Lima.",
  },
]

export function getLimaDateTimeParts(now: Date = new Date()): {
  date: string
  hour: number
  minute: number
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now)

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00"
  const rawHour = Number(get("hour"))
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(get("minute")),
  }
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateStr
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  dt.setUTCDate(dt.getUTCDate() + days)
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0")
  const d = String(dt.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function isAuthorizedAutomationRequest(options: {
  authorizationHeader?: string | null
  cronSecret?: string | null
  userRole?: string | null
}): boolean {
  const secret = (options.cronSecret || "").trim()
  const authHeader = (options.authorizationHeader || "").trim()
  if (secret && authHeader === `Bearer ${secret}`) return true
  if (options.userRole === "admin" || options.userRole === "supervisor") return true
  return false
}

function fmtMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "S/ 0.00"
  return `S/ ${value.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function normalize(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
}

export function buildExecutiveActionQueue(snapshot: OperationalSnapshot): ExecutiveActionItem[] {
  const items: ExecutiveActionItem[] = []
  const { finance, supply, intelligence } = snapshot

  // CRÍTICAS
  if (finance) {
    for (const op of finance.exceptions.overdueReceivables.slice(0, 5)) {
      items.push({
        id: `fin-overdue-${op.saleId}`,
        category: "finanzas",
        severity: "critical",
        title: `Deuda vencida: ${op.saleNumber || op.saleId.slice(0, 8)} · ${op.entityName}`,
        description: `Documentación completa con ${op.collectionDays} días en cartera.`,
        impactAmount: op.revenue,
        ownerArea: "Cobranzas",
        href: "/collections",
        saleId: op.saleId,
        playbook: "Escalar gestión de cobro hoy, registrar compromiso de pago en seguimiento y confirmar fecha estimada de abono.",
      })
    }
  }

  if (supply) {
    for (const prod of supply.products.filter((p) => p.riskLevel === "critical_shortage").slice(0, 5)) {
      items.push({
        id: `sup-short-${prod.productId}`,
        category: "compras",
        severity: "critical",
        title: `Faltante comprometido: ${prod.code} (${prod.netShortage} unid.)`,
        description: `Físico ${prod.physicalStock} vs reservado ${prod.reservedStock}.${prod.lastSupplier ? ` Último proveedor: ${prod.lastSupplier}.` : ""}`,
        impactAmount: prod.estimatedRestockCost > 0 ? prod.estimatedRestockCost : null,
        ownerArea: "Compras / Almacén",
        href: "/warehouse/supply-chain",
        playbook: `Generar orden de reposición por al menos ${prod.recommendedPurchaseQty} unidades para cubrir compromisos y stock mínimo.`,
      })
    }

    for (const d of supply.dispatches.filter((x) => x.queue === "overdue").slice(0, 5)) {
      items.push({
        id: `log-overdue-${d.saleId}`,
        category: "logistica",
        severity: "critical",
        title: `Despacho atrasado (${Math.abs(d.daysUntilDeadline ?? 0)}d): ${d.saleNumber || d.saleId.slice(0, 8)}`,
        description: `${d.entityName}${d.hasStockShortage ? ` · Riesgo stock: ${d.shortageProducts.join(", ")}` : ""}`,
        impactAmount: null,
        ownerArea: "Logística / Almacén",
        href: "/sales/kanban",
        saleId: d.saleId,
        playbook: "Priorizar despacho inmediato en Kanban o comunicar nueva fecha de entrega con sustento documental.",
      })
    }
  }

  // ALTAS
  if (finance) {
    for (const op of finance.exceptions.docBlockedReceivables.slice(0, 5)) {
      items.push({
        id: `fin-docblock-${op.saleId}`,
        category: "finanzas",
        severity: "high",
        title: `Bloqueo documental (no vencido): ${op.saleNumber || op.saleId.slice(0, 8)}`,
        description: `${op.entityName} · ${op.lifecycle.blockingReasons[0] || "Falta sustento documental."}`,
        impactAmount: op.revenue,
        ownerArea: op.lifecycle.responsibleArea,
        href: "/finance",
        saleId: op.saleId,
        playbook: "Resolver la guía firmada o confirmación contable pendiente antes de clasificar la operación como mora.",
      })
    }

    for (const op of finance.exceptions.belowMarginThreshold.slice(0, 5)) {
      items.push({
        id: `fin-margin-${op.saleId}`,
        category: "finanzas",
        severity: "high",
        title: `Margen bajo objetivo (${(op.netMarginPct ?? 0).toFixed(1)}%): ${op.saleNumber || op.saleId.slice(0, 8)}`,
        description: `${op.entityName} · Contribución neta ${fmtMoney(op.netContribution)}.`,
        impactAmount: op.revenue,
        ownerArea: "Gerencia / Comercial",
        href: "/finance",
        saleId: op.saleId,
        playbook: "Revisar costos de compra, comisión y días de financiamiento para ajustar futuras cotizaciones de esta línea.",
      })
    }
  }

  if (intelligence) {
    for (const q of intelligence.approvedNotConverted.slice(0, 5)) {
      items.push({
        id: `com-approved-${q.quotationId}`,
        category: "comercial",
        severity: "high",
        title: `Cotización aprobada sin venta: ${q.quotationNumber || q.quotationId.slice(0, 8)}`,
        description: `${q.entityName} · ${q.ownerName}${q.daysSinceQuote !== null ? ` · hace ${q.daysSinceQuote}d` : ""}`,
        impactAmount: q.amount,
        ownerArea: "Comercial",
        href: q.quotationNumber ? `/sales?fromQuotation=${encodeURIComponent(q.quotationNumber)}` : "/quotations",
        playbook: "Convertir en venta multi-producto con 1 clic y completar OCAM/SIAF y fechas de entrega.",
      })
    }
  }

  if (supply) {
    for (const d of supply.dispatches.filter((x) => x.queue === "due_today" || x.queue === "no_delivery").slice(0, 5)) {
      items.push({
        id: `log-today-${d.saleId}`,
        category: "logistica",
        severity: "high",
        title: `${d.queue === "due_today" ? "Entrega vence hoy" : "Pedido sin registro en Kanban"}: ${d.saleNumber || d.saleId.slice(0, 8)}`,
        description: `${d.entityName} · Estado: ${d.hasDeliveryRecord ? d.deliveryStatus : "Sin entrega creada"}.`,
        impactAmount: null,
        ownerArea: "Logística / Almacén",
        href: "/sales/kanban",
        saleId: d.saleId,
        playbook: d.queue === "due_today"
          ? "Confirmar salida y guía de remisión hoy mismo."
          : "Crear tarjeta de entrega en el tablero Kanban para iniciar seguimiento.",
      })
    }
  }

  // MEDIAS
  if (intelligence) {
    for (const q of intelligence.expiringQuotes.slice(0, 5)) {
      items.push({
        id: `com-expiring-${q.quotationId}`,
        category: "comercial",
        severity: "medium",
        title: `Cotización por vencer: ${q.quotationNumber || q.quotationId.slice(0, 8)}`,
        description: `${q.entityName} · ${q.daysUntilExpiry !== null && q.daysUntilExpiry < 0 ? `Vencida hace ${Math.abs(q.daysUntilExpiry)}d` : `Vence en ${q.daysUntilExpiry ?? 0}d`}`,
        impactAmount: q.amount,
        ownerArea: "Comercial",
        href: "/quotations",
        playbook: "Contactar al cliente para confirmar decisión o duplicar con vigencia actualizada.",
      })
    }

    for (const ent of intelligence.byEntity.filter((e) => e.hasMarketOpportunity).slice(0, 5)) {
      items.push({
        id: `com-opp-${ent.entityKey}`,
        category: "comercial",
        severity: "medium",
        title: `Oportunidad Perú Compras: ${ent.entityName}`,
        description: `${ent.openDataOrdersCount} orden(es) públicas por ${fmtMoney(ent.openDataSpend)} sin contacto reciente.`,
        impactAmount: ent.openDataSpend,
        ownerArea: "Comercial / Acuerdos Marco",
        href: "/sales/intelligence",
        playbook: "Revisar productos comprados por la entidad y registrar seguimiento en CRM.",
      })
    }

    if (intelligence.brandAlerts.pendingCount > 0) {
      items.push({
        id: "com-brand-alerts",
        category: "comercial",
        severity: "medium",
        title: `${intelligence.brandAlerts.pendingCount} alerta(s) de marca pendientes`,
        description: "Órdenes recientes detectadas en Datos Abiertos requieren revisión.",
        impactAmount: null,
        ownerArea: "Comercial / Acuerdos Marco",
        href: "/open-data/brand-alerts",
        playbook: "Revisar y clasificar cada alerta como atendida u observada desde Alertas de Marca.",
      })
    }
  }

  if (finance && finance.exceptions.missingCostData.length > 0) {
    const affected = finance.exceptions.missingCostData.reduce((s, o) => s + o.revenue, 0)
    items.push({
      id: "fin-missing-costs",
      category: "finanzas",
      severity: "medium",
      title: `${finance.exceptions.missingCostData.length} venta(s) sin costo completo`,
      description: `Ingresos por ${fmtMoney(affected)} excluidos del margen neto para evitar distorsiones.`,
      impactAmount: affected,
      ownerArea: "Contabilidad / Compras",
      href: "/finance",
      playbook: "Registrar precios de entrada en almacén o costos en catálogo/cotización.",
    })
  }

  const sevRank: Record<ActionSeverity, number> = { critical: 0, high: 1, medium: 2 }
  return items.sort(
    (a, b) =>
      sevRank[a.severity] - sevRank[b.severity] ||
      (b.impactAmount ?? 0) - (a.impactAmount ?? 0),
  )
}

export function answerCopilotQuestion(
  question: string,
  snapshot: OperationalSnapshot,
): CopilotAnswer {
  const q = normalize(question)
  const { finance, supply, intelligence, companyName } = snapshot
  const actions = buildExecutiveActionQueue(snapshot)
  const criticalCount = actions.filter((a) => a.severity === "critical").length
  const highCount = actions.filter((a) => a.severity === "high").length

  if (!finance && !supply && !intelligence) {
    return {
      intent: "general",
      answer: `Aún no hay datos operativos cargados para ${companyName || "la empresa activa"}. Actualiza la vista o verifica tu acceso a los módulos.`,
      highlights: [],
      suggestedLinks: [{ label: "Ir al Dashboard", href: "/dashboard" }],
    }
  }

  if (/(vencid|cobran|cartera|bloqueo|dso|pago)/.test(q)) {
    if (!finance) {
      return {
        intent: "collections",
        answer: "Los datos de cartera financiera no están disponibles en esta sesión.",
        highlights: [],
        suggestedLinks: [{ label: "Abrir Cobranzas", href: "/collections" }],
      }
    }
    return {
      intent: "collections",
      answer: `En ${companyName}, la cartera abierta suma ${fmtMoney(finance.totalOpenReceivables)} (DSO estimado: ${finance.averageOpenDays} días). Solo ${fmtMoney(finance.overdueDebtAmount)} (${finance.overdueDebtCount} oper.) corresponde a deuda vencida real; ${fmtMoney(finance.docBlockedAmount)} (${finance.docBlockedCount} oper.) está detenida por bloqueo documental y no debe tratarse como mora.`,
      highlights: [
        { label: "Deuda vencida real", value: `${fmtMoney(finance.overdueDebtAmount)} (${finance.overdueDebtCount})` },
        { label: "Bloqueo documental", value: `${fmtMoney(finance.docBlockedAmount)} (${finance.docBlockedCount})` },
        { label: "En plazo de cobro", value: fmtMoney(finance.awaitingPaymentAmount) },
        { label: "DSO estimado", value: `${finance.averageOpenDays} días` },
      ],
      suggestedLinks: [
        { label: "Ir a Cobranzas", href: "/collections" },
        { label: "Ver en Finanzas", href: "/finance" },
      ],
    }
  }

  if (/(margen|rentabil|ganancia|utilidad|costo|financ)/.test(q)) {
    if (!finance) {
      return {
        intent: "profitability",
        answer: "Los datos de rentabilidad no están disponibles en esta sesión.",
        highlights: [],
        suggestedLinks: [{ label: "Abrir Finanzas", href: "/finance" }],
      }
    }
    const marginText = finance.weightedNetMarginPct !== null ? `${finance.weightedNetMarginPct.toFixed(1)}%` : "sin costo completo suficiente"
    return {
      intent: "profitability",
      answer: `Ventas activas: ${fmtMoney(finance.totalRevenue)} en ${finance.activeCount} operaciones. Contribución neta calculada sobre ${finance.costedCount} operaciones con costo completo: ${fmtMoney(finance.totalNetContribution)} (margen neto ${marginText}). Hay ${finance.exceptions.belowMarginThreshold.length} operaciones bajo el umbral objetivo y ${finance.missingCostCount} sin costo completo.`,
      highlights: [
        { label: "Ventas activas", value: fmtMoney(finance.totalRevenue) },
        { label: "Contribución neta", value: fmtMoney(finance.totalNetContribution) },
        { label: "Margen neto pond.", value: finance.weightedNetMarginPct !== null ? `${finance.weightedNetMarginPct.toFixed(1)}%` : "—" },
        { label: "Sin costo completo", value: `${finance.missingCostCount} oper.` },
      ],
      suggestedLinks: [
        { label: "Abrir Rentabilidad", href: "/finance" },
      ],
    }
  }

  if (/(stock|compra|faltante|proveedor|reponer|atp|inventario)/.test(q)) {
    if (!supply) {
      return {
        intent: "supply_shortages",
        answer: "Los datos de compras y disponibilidad no están disponibles en esta sesión.",
        highlights: [],
        suggestedLinks: [{ label: "Abrir Compras y Logística", href: "/warehouse/supply-chain" }],
      }
    }
    const topShort = supply.products.filter((p) => p.riskLevel === "critical_shortage").slice(0, 3)
    const detail = topShort.length > 0
      ? ` Prioridades: ${topShort.map((p) => `${p.code} (faltan ${p.netShortage})`).join(", ")}.`
      : " No hay faltantes comprometidos en este momento."
    return {
      intent: "supply_shortages",
      answer: `Disponible prometible (ATP): ${supply.kpis.totalAvailableUnits} unidades (${supply.kpis.totalPhysicalUnits} físicas − ${supply.kpis.totalReservedUnits} reservadas). Hay ${supply.kpis.criticalShortageSkus} SKUs en faltante y ${supply.kpis.recommendedPurchaseSkus} recomendados para compra (inversión estimada ${fmtMoney(supply.kpis.estimatedRestockBudget)}).${detail}`,
      highlights: [
        { label: "Disponible (ATP)", value: `${supply.kpis.totalAvailableUnits} u.` },
        { label: "Faltantes críticos", value: `${supply.kpis.criticalShortageSkus} SKUs` },
        { label: "Compra sugerida", value: `${supply.kpis.recommendedPurchaseSkus} SKUs` },
        { label: "Inversión est.", value: fmtMoney(supply.kpis.estimatedRestockBudget) },
      ],
      suggestedLinks: [
        { label: "Ver Plan de Compras", href: "/warehouse/supply-chain" },
        { label: "Ir a Inventario", href: "/warehouse/inventory" },
      ],
    }
  }

  if (/(entrega|despacho|atrasad|sla|kanban|guia)/.test(q)) {
    if (!supply) {
      return {
        intent: "dispatches",
        answer: "Los datos de cola logística no están disponibles en esta sesión.",
        highlights: [],
        suggestedLinks: [{ label: "Abrir Kanban", href: "/sales/kanban" }],
      }
    }
    const sla = supply.kpis.onTimeDeliveryRatePct !== null ? `${supply.kpis.onTimeDeliveryRatePct.toFixed(1)}%` : "Sin datos suficientes"
    return {
      intent: "dispatches",
      answer: `En logística hay ${supply.kpis.overdueDispatchesCount} despacho(s) atrasado(s), ${supply.kpis.dueTodayDispatchesCount} que vencen hoy, ${supply.kpis.noDeliveryDispatchesCount} pedido(s) sin tarjeta en Kanban y ${supply.kpis.pendingSignedGuideCount} con guía firmada pendiente. SLA histórico a tiempo: ${sla}.`,
      highlights: [
        { label: "Atrasados", value: `${supply.kpis.overdueDispatchesCount}` },
        { label: "Vencen hoy", value: `${supply.kpis.dueTodayDispatchesCount}` },
        { label: "Sin entrega Kanban", value: `${supply.kpis.noDeliveryDispatchesCount}` },
        { label: "SLA a tiempo", value: sla },
      ],
      suggestedLinks: [
        { label: "Abrir Kanban", href: "/sales/kanban" },
        { label: "Cola Logística", href: "/warehouse/supply-chain" },
      ],
    }
  }

  if (/(cotiz|win rate|embudo|oportunidad|crm|peru compras|alerta)/.test(q)) {
    if (!intelligence) {
      return {
        intent: "commercial",
        answer: "Los datos de inteligencia comercial no están disponibles en esta sesión.",
        highlights: [],
        suggestedLinks: [{ label: "Abrir Inteligencia Comercial", href: "/sales/intelligence" }],
      }
    }
    const wr = intelligence.funnel.winRatePct !== null ? `${intelligence.funnel.winRatePct.toFixed(1)}%` : "—"
    return {
      intent: "commercial",
      answer: `El win rate actual es ${wr} (${intelligence.funnel.convertedCount} cotizaciones convertidas por ${fmtMoney(intelligence.funnel.convertedAmount)}). Tienes ${intelligence.kpis.approvedNotConvertedCount} cotizaciones aprobadas sin venta (${fmtMoney(intelligence.kpis.approvedNotConvertedAmount)}), ${intelligence.kpis.expiringCount} por vencer en ≤5 días, ${intelligence.kpis.marketOpportunityCount} oportunidades en Perú Compras y ${intelligence.kpis.pendingBrandAlertsCount} alertas de marca pendientes.`,
      highlights: [
        { label: "Win rate", value: wr },
        { label: "Aprobadas sin venta", value: `${intelligence.kpis.approvedNotConvertedCount}` },
        { label: "Por vencer (≤5d)", value: `${intelligence.kpis.expiringCount}` },
        { label: "Oportunidades CRM", value: `${intelligence.kpis.marketOpportunityCount}` },
      ],
      suggestedLinks: [
        { label: "Inteligencia Comercial", href: "/sales/intelligence" },
        { label: "Cotizaciones", href: "/quotations" },
      ],
    }
  }

  // Resumen ejecutivo por defecto
  return {
    intent: "executive_summary",
    answer: `Resumen operativo de ${companyName}: detecté ${actions.length} acción(es) recomendada(s) (${criticalCount} crítica(s) y ${highCount} alta(s)). Pregúntame por cobranzas, rentabilidad, faltantes de stock, despachos atrasados o conversión de cotizaciones para ver el detalle exacto.`,
    highlights: [
      { label: "Acciones críticas", value: `${criticalCount}` },
      { label: "Acciones altas", value: `${highCount}` },
      { label: "Deuda vencida", value: finance ? fmtMoney(finance.overdueDebtAmount) : "—" },
      { label: "Faltantes SKUs", value: supply ? `${supply.kpis.criticalShortageSkus}` : "—" },
    ],
    suggestedLinks: [
      { label: "Finanzas", href: "/finance" },
      { label: "Compras y Logística", href: "/warehouse/supply-chain" },
      { label: "Inteligencia Comercial", href: "/sales/intelligence" },
    ],
  }
}

export function buildActionQueueExportRows(
  items: ExecutiveActionItem[],
): Record<string, string | number>[] {
  return items.map((item) => ({
    Severidad: item.severity === "critical" ? "Crítica" : item.severity === "high" ? "Alta" : "Media",
    Categoría: item.category,
    Título: item.title,
    Detalle: item.description,
    "Impacto (S/)": item.impactAmount ?? "",
    "Área Responsable": item.ownerArea,
    "Acción Recomendada": item.playbook,
    Ruta: item.href,
  }))
}
