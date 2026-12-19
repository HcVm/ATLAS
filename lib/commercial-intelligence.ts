export interface CIQuotationInput {
  id: string
  quotation_number?: string | null
  quotation_date?: string | null
  valid_until?: string | null
  status?: string | null
  entity_id?: string | null
  entity_name: string
  entity_ruc: string
  delivery_location?: string | null
  observations?: string | null
  owner_name?: string | null
}

export interface CIQuotationItemInput {
  quotation_id: string
  product_code?: string | null
  product_name?: string | null
  product_brand?: string | null
  quantity?: number | null
  platform_total?: number | null
  offer_total_with_tax?: number | null
  offer_unit_price_with_tax?: number | null
  platform_unit_price_with_tax?: number | null
  budget_ceiling_unit_price_with_tax?: number | null
}

export interface CISaleInput {
  id: string
  sale_number?: string | null
  sale_date?: string | null
  quotation_code?: string | null
  entity_id?: string | null
  entity_name: string
  entity_ruc: string
  sale_status?: string | null
  total_sale?: number | null
  ocam?: string | null
}

export interface CIEntityInput {
  id: string
  name: string
  ruc: string
  client_type?: string | null
  contact_person?: string | null
  email?: string | null
  fiscal_address?: string | null
  created_at?: string | null
}

export interface CIFollowUpInput {
  id: string
  client_id: string
  notes?: string | null
  status?: string | null
  created_at?: string | null
}

export interface CIBrandAlertInput {
  id: string
  acuerdo_marco?: string | null
  brand_name?: string | null
  orden_electronica?: string | null
  estado_orden_electronica?: string | null
  ruc_proveedor?: string | null
  razon_social_proveedor?: string | null
  status?: string | null
  notes?: string | null
  created_at?: string | null
}

export interface CIOpenDataEntryInput {
  id: string
  acuerdo_marco?: string | null
  catalogo?: string | null
  categoria?: string | null
  descripcion_ficha_producto?: string | null
  marca_ficha_producto?: string | null
  ruc_entidad?: string | null
  razon_social_entidad?: string | null
  dep_entrega?: string | null
  cantidad_entrega?: number | null
  precio_unitario?: number | null
  monto_total_entrega?: number | null
  fecha_publicacion?: string | null
  orden_electronica?: string | null
  estado_orden_electronica?: string | null
}

export type FollowUpHealth = "active" | "cooling" | "at_risk" | "never_contacted"

export interface FunnelStage {
  key: "draft" | "sent" | "approved" | "converted" | "rejected" | "expired"
  label: string
  count: number
  amount: number
}

export interface PendingQuoteRef {
  quotationId: string
  quotationNumber: string | null
  entityName: string
  entityRuc: string
  amount: number
  status: string
  quotationDate: string | null
  validUntil: string | null
  daysSinceQuote: number | null
  daysUntilExpiry: number | null
  ownerName: string
}

export interface LossReasonRow {
  reason: string
  count: number
  amount: number
}

export interface SellerConversionRow {
  sellerName: string
  totalQuotes: number
  convertedCount: number
  rejectedOrExpiredCount: number
  approvedPendingCount: number
  winRatePct: number | null
  quotedAmount: number
  convertedAmount: number
  avgConversionDays: number | null
}

export interface BrandConversionRow {
  brandName: string
  quotedCount: number
  quotedUnits: number
  quotedAmount: number
  convertedCount: number
  convertedAmount: number
  winRatePct: number | null
}

export interface EntityIntelligenceRow {
  entityKey: string
  entityId: string | null
  entityName: string
  entityRuc: string
  clientType: string | null
  totalQuotes: number
  convertedCount: number
  winRatePct: number | null
  quotedAmount: number
  salesAmount: number
  lastTouchDate: string | null
  daysSinceLastTouch: number | null
  followUpStatus: FollowUpHealth
  openDataOrdersCount: number
  openDataSpend: number
  hasMarketOpportunity: boolean
}

export interface BrandAlertSummary {
  total: number
  pendingCount: number
  observedCount: number
  attendedCount: number
  activeAlerts: CIBrandAlertInput[]
}

export interface CommercialIntelligenceSummary {
  funnel: {
    totalQuotations: number
    totalQuotedAmount: number
    draftCount: number
    sentCount: number
    approvedCount: number
    convertedCount: number
    rejectedCount: number
    expiredCount: number
    convertedAmount: number
    approvedPendingAmount: number
    winRatePct: number | null
    approvalToSalePct: number | null
    avgConversionDays: number | null
    stages: FunnelStage[]
  }
  approvedNotConverted: PendingQuoteRef[]
  expiringQuotes: PendingQuoteRef[]
  lossReasons: LossReasonRow[]
  bySeller: SellerConversionRow[]
  byBrand: BrandConversionRow[]
  byEntity: EntityIntelligenceRow[]
  brandAlerts: BrandAlertSummary
  kpis: {
    winRatePct: number | null
    avgConversionDays: number | null
    totalQuotedAmount: number
    convertedAmount: number
    approvedNotConvertedCount: number
    approvedNotConvertedAmount: number
    expiringCount: number
    marketOpportunityCount: number
    atRiskClientsCount: number
    pendingBrandAlertsCount: number
  }
}

export interface MarketPriceBenchmark {
  sampleSize: number
  totalUnits: number
  totalAmount: number
  distinctEntities: number
  min: number | null
  p25: number | null
  median: number | null
  p75: number | null
  max: number | null
  avg: number | null
  oldestDate: string | null
  latestDate: string | null
  lowSampleWarning: boolean
  topAgreements: Array<{ agreement: string; count: number; medianPrice: number }>
  comparableEntries: CIOpenDataEntryInput[]
}

const CANCELLED_SALE_STATUSES = new Set(["cancelled", "rechazada", "rejected"])
const MS_PER_DAY = 86_400_000

function pos(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0
  return value
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function normalizeText(raw?: string | null): string {
  if (!raw) return ""
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
}

function utcDay(value?: string | Date | null): number | null {
  if (!value) return null
  if (value instanceof Date) {
    return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
  }
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
}

function diffDays(from: string | null | undefined, to: string | Date): number | null {
  const f = utcDay(from)
  const t = utcDay(to)
  if (f === null || t === null) return null
  return Math.round((t - f) / MS_PER_DAY)
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0
  if (sorted.length === 1) return sorted[0]
  const posIdx = (sorted.length - 1) * q
  const base = Math.floor(posIdx)
  const rest = posIdx - base
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base])
  }
  return sorted[base]
}

export function classifyLossReason(observations?: string | null, status?: string | null): string {
  const text = normalizeText(observations)
  if (
    ["precio", "caro", "barato", "competencia", "presupuesto", "techo", "economico", "menor costo"].some((k) =>
      text.includes(k),
    )
  ) {
    return "Precio / Competencia"
  }
  if (
    ["stock", "plazo", "demora", "tiempo", "entrega", "desabastec", "sin existencias", "quiebre"].some((k) =>
      text.includes(k),
    )
  ) {
    return "Stock / Plazo de entrega"
  }
  if (
    ["ficha", "tecnico", "tecnica", "marca", "modelo", "caracteristica", "compatib", "especificacion"].some((k) =>
      text.includes(k),
    )
  ) {
    return "Especificación técnica"
  }
  if (
    status === "expired" ||
    ["vencid", "sin respuesta", "no respond", "cancel", "posterg", "desist"].some((k) => text.includes(k))
  ) {
    return "Vencida / Sin respuesta"
  }
  return "Otro / Sin motivo registrado"
}

export function analyzeCommercialIntelligence(
  input: {
    quotations: CIQuotationInput[]
    quotationItems: CIQuotationItemInput[]
    sales: CISaleInput[]
    entities: CIEntityInput[]
    followUps: CIFollowUpInput[]
    brandAlerts: CIBrandAlertInput[]
    openDataEntries: CIOpenDataEntryInput[]
  },
  referenceDate: Date = new Date(),
): CommercialIntelligenceSummary {
  const { quotations, quotationItems, sales, entities, followUps, brandAlerts, openDataEntries } = input

  // Mapear ventas activas por quotation_code
  const activeSales = sales.filter(
    (s) => !CANCELLED_SALE_STATUSES.has((s.sale_status || "").toLowerCase()),
  )
  const salesByQuotationCode = new Map<string, CISaleInput[]>()
  for (const s of activeSales) {
    const code = (s.quotation_code || "").trim().toUpperCase()
    if (!code) continue
    const list = salesByQuotationCode.get(code)
    if (list) list.push(s)
    else salesByQuotationCode.set(code, [s])
  }

  // Agrupar ítems por cotización
  const itemsByQuote = new Map<string, CIQuotationItemInput[]>()
  for (const qi of quotationItems) {
    const list = itemsByQuote.get(qi.quotation_id)
    if (list) list.push(qi)
    else itemsByQuote.set(qi.quotation_id, [qi])
  }

  let draftCount = 0
  let draftAmount = 0
  let sentCount = 0
  let sentAmount = 0
  let approvedCount = 0
  let approvedPendingAmount = 0
  let convertedCount = 0
  let convertedAmount = 0
  let rejectedCount = 0
  let rejectedAmount = 0
  let expiredCount = 0
  let expiredAmount = 0
  let totalQuotedAmount = 0
  let convDaysSum = 0
  let convDaysCount = 0

  const approvedNotConverted: PendingQuoteRef[] = []
  const expiringQuotes: PendingQuoteRef[] = []
  const lossMap = new Map<string, { count: number; amount: number }>()

  type SellerAcc = {
    sellerName: string
    totalQuotes: number
    convertedCount: number
    rejectedOrExpiredCount: number
    approvedPendingCount: number
    quotedAmount: number
    convertedAmount: number
    convDaysSum: number
    convDaysCount: number
  }
  const sellerMap = new Map<string, SellerAcc>()

  type BrandAcc = {
    brandName: string
    quotedQuotes: Set<string>
    convertedQuotes: Set<string>
    quotedUnits: number
    quotedAmount: number
    convertedAmount: number
  }
  const brandMap = new Map<string, BrandAcc>()

  for (const q of quotations) {
    const qItems = itemsByQuote.get(q.id) ?? []
    const qAmount = qItems.reduce((sum, item) => {
      const offer = pos(item.offer_total_with_tax)
      const plat = pos(item.platform_total)
      if (offer > 0) return sum + offer
      if (plat > 0) return sum + plat
      const unit = pos(item.offer_unit_price_with_tax) || pos(item.platform_unit_price_with_tax)
      return sum + unit * pos(item.quantity)
    }, 0)

    totalQuotedAmount += qAmount
    const qCode = (q.quotation_number || "").trim().toUpperCase()
    const linkedSales = qCode ? salesByQuotationCode.get(qCode) ?? [] : []
    const isConverted = linkedSales.length > 0
    const status = (q.status || "draft").toLowerCase()
    const sellerName = (q.owner_name || "Sin asignar").trim()

    let seller = sellerMap.get(sellerName)
    if (!seller) {
      seller = {
        sellerName,
        totalQuotes: 0,
        convertedCount: 0,
        rejectedOrExpiredCount: 0,
        approvedPendingCount: 0,
        quotedAmount: 0,
        convertedAmount: 0,
        convDaysSum: 0,
        convDaysCount: 0,
      }
      sellerMap.set(sellerName, seller)
    }
    seller.totalQuotes += 1
    seller.quotedAmount += qAmount

    const daysSinceQuote = diffDays(q.quotation_date, referenceDate)
    const daysUntilExpiry = q.valid_until ? diffDays(referenceDate.toISOString(), q.valid_until) : null

    if (isConverted) {
      const saleSum = linkedSales.reduce((s, x) => s + pos(x.total_sale), 0)
      const effectiveConverted = saleSum > 0 ? saleSum : qAmount
      convertedCount += 1
      convertedAmount += effectiveConverted
      seller.convertedCount += 1
      seller.convertedAmount += effectiveConverted

      const firstSaleDate = linkedSales[0]?.sale_date
      const convDays = diffDays(q.quotation_date, firstSaleDate ?? referenceDate)
      if (convDays !== null && convDays >= 0) {
        convDaysSum += convDays
        convDaysCount += 1
        seller.convDaysSum += convDays
        seller.convDaysCount += 1
      }
    } else if (status === "approved") {
      approvedCount += 1
      approvedPendingAmount += qAmount
      seller.approvedPendingCount += 1
      approvedNotConverted.push({
        quotationId: q.id,
        quotationNumber: q.quotation_number ?? null,
        entityName: q.entity_name,
        entityRuc: q.entity_ruc,
        amount: round2(qAmount),
        status,
        quotationDate: q.quotation_date ?? null,
        validUntil: q.valid_until ?? null,
        daysSinceQuote,
        daysUntilExpiry,
        ownerName: sellerName,
      })
    } else if (status === "sent") {
      sentCount += 1
      sentAmount += qAmount
    } else if (status === "rejected") {
      rejectedCount += 1
      rejectedAmount += qAmount
      seller.rejectedOrExpiredCount += 1
      const reason = classifyLossReason(q.observations, status)
      const curr = lossMap.get(reason) ?? { count: 0, amount: 0 }
      curr.count += 1
      curr.amount += qAmount
      lossMap.set(reason, curr)
    } else if (status === "expired") {
      expiredCount += 1
      expiredAmount += qAmount
      seller.rejectedOrExpiredCount += 1
      const reason = classifyLossReason(q.observations, status)
      const curr = lossMap.get(reason) ?? { count: 0, amount: 0 }
      curr.count += 1
      curr.amount += qAmount
      lossMap.set(reason, curr)
    } else {
      draftCount += 1
      draftAmount += qAmount
    }

    // Cotizaciones próximas a vencer o vencidas aún en draft/sent
    if (!isConverted && (status === "draft" || status === "sent") && daysUntilExpiry !== null && daysUntilExpiry <= 5) {
      expiringQuotes.push({
        quotationId: q.id,
        quotationNumber: q.quotation_number ?? null,
        entityName: q.entity_name,
        entityRuc: q.entity_ruc,
        amount: round2(qAmount),
        status,
        quotationDate: q.quotation_date ?? null,
        validUntil: q.valid_until ?? null,
        daysSinceQuote,
        daysUntilExpiry,
        ownerName: sellerName,
      })
    }

    // Agrupación por marca
    for (const qi of qItems) {
      const brandLabel = (qi.product_brand || "Sin marca").trim()
      const brandKey = normalizeText(brandLabel)
      let b = brandMap.get(brandKey)
      if (!b) {
        b = {
          brandName: brandLabel,
          quotedQuotes: new Set(),
          convertedQuotes: new Set(),
          quotedUnits: 0,
          quotedAmount: 0,
          convertedAmount: 0,
        }
        brandMap.set(brandKey, b)
      }
      const lineAmt =
        pos(qi.offer_total_with_tax) ||
        pos(qi.platform_total) ||
        (pos(qi.offer_unit_price_with_tax) || pos(qi.platform_unit_price_with_tax)) * pos(qi.quantity)
      b.quotedQuotes.add(q.id)
      b.quotedUnits += pos(qi.quantity)
      b.quotedAmount += lineAmt
      if (isConverted) {
        b.convertedQuotes.add(q.id)
        b.convertedAmount += lineAmt
      }
    }
  }

  const decidedTotal = approvedCount + convertedCount + rejectedCount + expiredCount
  const winRatePct = decidedTotal > 0 ? round2((convertedCount / decidedTotal) * 100) : null
  const approvalToSalePct =
    approvedCount + convertedCount > 0 ? round2((convertedCount / (approvedCount + convertedCount)) * 100) : null
  const avgConversionDays = convDaysCount > 0 ? Math.round(convDaysSum / convDaysCount) : null

  const stages: FunnelStage[] = [
    { key: "draft", label: "Borrador", count: draftCount, amount: round2(draftAmount) },
    { key: "sent", label: "Enviada", count: sentCount, amount: round2(sentAmount) },
    { key: "approved", label: "Aprobada", count: approvedCount, amount: round2(approvedPendingAmount) },
    { key: "converted", label: "Convertida", count: convertedCount, amount: round2(convertedAmount) },
    { key: "rejected", label: "Rechazada", count: rejectedCount, amount: round2(rejectedAmount) },
    { key: "expired", label: "Vencida", count: expiredCount, amount: round2(expiredAmount) },
  ]

  const lossReasons: LossReasonRow[] = Array.from(lossMap.entries())
    .map(([reason, v]) => ({ reason, count: v.count, amount: round2(v.amount) }))
    .sort((a, b) => b.count - a.count || b.amount - a.amount)

  const bySeller: SellerConversionRow[] = Array.from(sellerMap.values())
    .map((s) => {
      const denom = s.convertedCount + s.approvedPendingCount + s.rejectedOrExpiredCount
      return {
        sellerName: s.sellerName,
        totalQuotes: s.totalQuotes,
        convertedCount: s.convertedCount,
        rejectedOrExpiredCount: s.rejectedOrExpiredCount,
        approvedPendingCount: s.approvedPendingCount,
        winRatePct: denom > 0 ? round2((s.convertedCount / denom) * 100) : null,
        quotedAmount: round2(s.quotedAmount),
        convertedAmount: round2(s.convertedAmount),
        avgConversionDays: s.convDaysCount > 0 ? Math.round(s.convDaysSum / s.convDaysCount) : null,
      }
    })
    .sort((a, b) => b.convertedAmount - a.convertedAmount || b.quotedAmount - a.quotedAmount)

  const byBrand: BrandConversionRow[] = Array.from(brandMap.values())
    .map((b) => ({
      brandName: b.brandName,
      quotedCount: b.quotedQuotes.size,
      quotedUnits: b.quotedUnits,
      quotedAmount: round2(b.quotedAmount),
      convertedCount: b.convertedQuotes.size,
      convertedAmount: round2(b.convertedAmount),
      winRatePct: b.quotedQuotes.size > 0 ? round2((b.convertedQuotes.size / b.quotedQuotes.size) * 100) : null,
    }))
    .sort((a, b) => b.quotedAmount - a.quotedAmount)

  // Cruce CRM + seguimientos + cotizaciones + ventas + compras públicas Perú Compras
  const lastFollowUpByClientId = new Map<string, string>()
  for (const fu of followUps) {
    if (!fu.client_id || !fu.created_at) continue
    const prev = lastFollowUpByClientId.get(fu.client_id)
    if (!prev || Date.parse(fu.created_at) > Date.parse(prev)) {
      lastFollowUpByClientId.set(fu.client_id, fu.created_at)
    }
  }

  const openDataByRuc = new Map<string, { orders: Set<string>; spend: number }>()
  for (const od of openDataEntries) {
    const ruc = (od.ruc_entidad || "").trim()
    if (!ruc) continue
    const entry = openDataByRuc.get(ruc) ?? { orders: new Set<string>(), spend: 0 }
    entry.orders.add(od.orden_electronica || od.id)
    entry.spend += pos(od.monto_total_entrega)
    openDataByRuc.set(ruc, entry)
  }

  type EntityAcc = {
    entityKey: string
    entityId: string | null
    entityName: string
    entityRuc: string
    clientType: string | null
    totalQuotes: number
    convertedCount: number
    decidedCount: number
    quotedAmount: number
    salesAmount: number
    lastTouchDate: string | null
  }
  const entityMap = new Map<string, EntityAcc>()

  const updateTouch = (acc: EntityAcc, candidate?: string | null) => {
    if (!candidate) return
    const ts = Date.parse(candidate)
    if (Number.isNaN(ts)) return
    if (!acc.lastTouchDate || ts > Date.parse(acc.lastTouchDate)) {
      acc.lastTouchDate = candidate
    }
  }

  for (const e of entities) {
    const key = e.ruc.trim() || e.id
    const acc: EntityAcc = {
      entityKey: key,
      entityId: e.id,
      entityName: e.name,
      entityRuc: e.ruc,
      clientType: e.client_type ?? null,
      totalQuotes: 0,
      convertedCount: 0,
      decidedCount: 0,
      quotedAmount: 0,
      salesAmount: 0,
      lastTouchDate: lastFollowUpByClientId.get(e.id) ?? null,
    }
    entityMap.set(key, acc)
  }

  for (const q of quotations) {
    const key = (q.entity_ruc || "").trim() || q.entity_id || q.entity_name
    const acc = entityMap.get(key) ?? {
      entityKey: key,
      entityId: q.entity_id ?? null,
      entityName: q.entity_name,
      entityRuc: q.entity_ruc,
      clientType: null,
      totalQuotes: 0,
      convertedCount: 0,
      decidedCount: 0,
      quotedAmount: 0,
      salesAmount: 0,
      lastTouchDate: null,
    }
    const qItems = itemsByQuote.get(q.id) ?? []
    const qAmt = qItems.reduce(
      (s, i) => s + (pos(i.offer_total_with_tax) || pos(i.platform_total)),
      0,
    )
    acc.totalQuotes += 1
    acc.quotedAmount += qAmt
    const qCode = (q.quotation_number || "").trim().toUpperCase()
    const isConv = qCode ? (salesByQuotationCode.get(qCode)?.length ?? 0) > 0 : false
    const st = (q.status || "").toLowerCase()
    if (isConv) {
      acc.convertedCount += 1
      acc.decidedCount += 1
    } else if (["approved", "rejected", "expired"].includes(st)) {
      acc.decidedCount += 1
    }
    updateTouch(acc, q.quotation_date)
    entityMap.set(key, acc)
  }

  for (const s of activeSales) {
    const key = (s.entity_ruc || "").trim() || s.entity_id || s.entity_name
    const acc = entityMap.get(key) ?? {
      entityKey: key,
      entityId: s.entity_id ?? null,
      entityName: s.entity_name,
      entityRuc: s.entity_ruc,
      clientType: null,
      totalQuotes: 0,
      convertedCount: 0,
      decidedCount: 0,
      quotedAmount: 0,
      salesAmount: 0,
      lastTouchDate: null,
    }
    acc.salesAmount += pos(s.total_sale)
    updateTouch(acc, s.sale_date)
    entityMap.set(key, acc)
  }

  const byEntity: EntityIntelligenceRow[] = Array.from(entityMap.values())
    .map((acc) => {
      const daysSince = acc.lastTouchDate ? diffDays(acc.lastTouchDate, referenceDate) : null
      let followUpStatus: FollowUpHealth = "never_contacted"
      if (daysSince !== null) {
        if (daysSince <= 14) followUpStatus = "active"
        else if (daysSince <= 30) followUpStatus = "cooling"
        else followUpStatus = "at_risk"
      }
      const od = openDataByRuc.get(acc.entityRuc.trim())
      const openDataOrdersCount = od?.orders.size ?? 0
      const openDataSpend = round2(od?.spend ?? 0)
      const hasMarketOpportunity =
        openDataOrdersCount > 0 && (acc.totalQuotes === 0 || daysSince === null || daysSince > 30)

      return {
        entityKey: acc.entityKey,
        entityId: acc.entityId,
        entityName: acc.entityName,
        entityRuc: acc.entityRuc,
        clientType: acc.clientType,
        totalQuotes: acc.totalQuotes,
        convertedCount: acc.convertedCount,
        winRatePct: acc.decidedCount > 0 ? round2((acc.convertedCount / acc.decidedCount) * 100) : null,
        quotedAmount: round2(acc.quotedAmount),
        salesAmount: round2(acc.salesAmount),
        lastTouchDate: acc.lastTouchDate,
        daysSinceLastTouch: daysSince,
        followUpStatus,
        openDataOrdersCount,
        openDataSpend,
        hasMarketOpportunity,
      }
    })
    .sort(
      (a, b) =>
        Number(b.hasMarketOpportunity) - Number(a.hasMarketOpportunity) ||
        b.openDataSpend - a.openDataSpend ||
        b.salesAmount - a.salesAmount ||
        b.quotedAmount - a.quotedAmount,
    )

  // Resumen de alertas de marca
  const pendingAlerts = brandAlerts.filter((a) => !a.status || a.status === "pending")
  const observedAlerts = brandAlerts.filter((a) => a.status === "observed")
  const attendedAlerts = brandAlerts.filter((a) => a.status === "attended")

  approvedNotConverted.sort((a, b) => (b.daysSinceQuote ?? 0) - (a.daysSinceQuote ?? 0))
  expiringQuotes.sort((a, b) => (a.daysUntilExpiry ?? 999) - (b.daysUntilExpiry ?? 999))

  return {
    funnel: {
      totalQuotations: quotations.length,
      totalQuotedAmount: round2(totalQuotedAmount),
      draftCount,
      sentCount,
      approvedCount,
      convertedCount,
      rejectedCount,
      expiredCount,
      convertedAmount: round2(convertedAmount),
      approvedPendingAmount: round2(approvedPendingAmount),
      winRatePct,
      approvalToSalePct,
      avgConversionDays,
      stages,
    },
    approvedNotConverted,
    expiringQuotes,
    lossReasons,
    bySeller,
    byBrand,
    byEntity,
    brandAlerts: {
      total: brandAlerts.length,
      pendingCount: pendingAlerts.length,
      observedCount: observedAlerts.length,
      attendedCount: attendedAlerts.length,
      activeAlerts: [...pendingAlerts, ...observedAlerts].slice(0, 20),
    },
    kpis: {
      winRatePct,
      avgConversionDays,
      totalQuotedAmount: round2(totalQuotedAmount),
      convertedAmount: round2(convertedAmount),
      approvedNotConvertedCount: approvedNotConverted.length,
      approvedNotConvertedAmount: round2(approvedPendingAmount),
      expiringCount: expiringQuotes.length,
      marketOpportunityCount: byEntity.filter((e) => e.hasMarketOpportunity).length,
      atRiskClientsCount: byEntity.filter(
        (e) => e.followUpStatus === "at_risk" || e.followUpStatus === "never_contacted",
      ).length,
      pendingBrandAlertsCount: pendingAlerts.length,
    },
  }
}

export function computeMarketPriceBenchmark(
  entries: CIOpenDataEntryInput[],
  filters?: { department?: string; minQty?: number; maxQty?: number; maxDays?: number },
  referenceDate: Date = new Date(),
): MarketPriceBenchmark {
  const deptNorm = normalizeText(filters?.department)
  const filtered = entries.filter((e) => {
    const unitPrice = pos(e.precio_unitario)
    if (unitPrice <= 0) return false
    if (deptNorm && !normalizeText(e.dep_entrega).includes(deptNorm)) return false
    const qty = pos(e.cantidad_entrega)
    if (filters?.minQty !== undefined && qty < filters.minQty) return false
    if (filters?.maxQty !== undefined && qty > filters.maxQty) return false
    if (filters?.maxDays !== undefined && filters.maxDays > 0 && e.fecha_publicacion) {
      const age = diffDays(e.fecha_publicacion, referenceDate)
      if (age !== null && age > filters.maxDays) return false
    }
    return true
  })

  if (filtered.length === 0) {
    return {
      sampleSize: 0,
      totalUnits: 0,
      totalAmount: 0,
      distinctEntities: 0,
      min: null,
      p25: null,
      median: null,
      p75: null,
      max: null,
      avg: null,
      oldestDate: null,
      latestDate: null,
      lowSampleWarning: false,
      topAgreements: [],
      comparableEntries: [],
    }
  }

  const prices = filtered.map((e) => Number(e.precio_unitario)).sort((a, b) => a - b)
  const sumPrices = prices.reduce((s, p) => s + p, 0)
  const totalUnits = filtered.reduce((s, e) => s + pos(e.cantidad_entrega), 0)
  const totalAmount = filtered.reduce((s, e) => s + pos(e.monto_total_entrega), 0)
  const entitySet = new Set(filtered.map((e) => (e.ruc_entidad || e.razon_social_entidad || "").trim()).filter(Boolean))

  const dates = filtered
    .map((e) => e.fecha_publicacion)
    .filter((d): d is string => Boolean(d))
    .sort()

  const agreementMap = new Map<string, number[]>()
  for (const e of filtered) {
    const ag = (e.acuerdo_marco || "Sin acuerdo").trim()
    const list = agreementMap.get(ag)
    if (list) list.push(Number(e.precio_unitario))
    else agreementMap.set(ag, [Number(e.precio_unitario)])
  }
  const topAgreements = Array.from(agreementMap.entries())
    .map(([agreement, list]) => {
      const s = list.slice().sort((a, b) => a - b)
      return { agreement, count: list.length, medianPrice: round2(quantile(s, 0.5)) }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  const comparableEntries = filtered
    .slice()
    .sort((a, b) => (b.fecha_publicacion || "").localeCompare(a.fecha_publicacion || ""))
    .slice(0, 25)

  return {
    sampleSize: filtered.length,
    totalUnits,
    totalAmount: round2(totalAmount),
    distinctEntities: entitySet.size,
    min: round2(prices[0]),
    p25: round2(quantile(prices, 0.25)),
    median: round2(quantile(prices, 0.5)),
    p75: round2(quantile(prices, 0.75)),
    max: round2(prices[prices.length - 1]),
    avg: round2(sumPrices / prices.length),
    oldestDate: dates[0] ?? null,
    latestDate: dates[dates.length - 1] ?? null,
    lowSampleWarning: filtered.length < 5,
    topAgreements,
    comparableEntries,
  }
}

export function buildCommercialIntelligenceExportRows(
  summary: CommercialIntelligenceSummary,
): Record<string, string | number>[] {
  return summary.byEntity.map((e) => ({
    Entidad: e.entityName,
    RUC: e.entityRuc,
    "Tipo Cliente": e.clientType === "government" ? "Entidad Pública" : e.clientType === "private" ? "Cliente Privado" : "Sin clasificar",
    Cotizaciones: e.totalQuotes,
    Convertidas: e.convertedCount,
    "Win Rate (%)": e.winRatePct ?? "",
    "Cotizado (S/)": e.quotedAmount,
    "Vendido (S/)": e.salesAmount,
    "Último Contacto": e.lastTouchDate ? e.lastTouchDate.slice(0, 10) : "Sin registro",
    "Días sin Contacto": e.daysSinceLastTouch ?? "",
    "Estado Seguimiento":
      e.followUpStatus === "active"
        ? "Activo"
        : e.followUpStatus === "cooling"
          ? "Por enfriar"
          : e.followUpStatus === "at_risk"
            ? "En riesgo (>30d)"
            : "Nunca contactado",
    "Órdenes Perú Compras": e.openDataOrdersCount,
    "Monto Perú Compras (S/)": e.openDataSpend,
    "Oportunidad Mercado": e.hasMarketOpportunity ? "Sí" : "No",
  }))
}
