import {
  evaluateOperationLifecycle,
  type ClientKind,
  type OperationLifecycleEvaluation,
} from "@/lib/operation-lifecycle"

export type CostSource = "real_entry" | "quoted_supplier" | "catalog" | "mixed" | "missing"

export interface FinancialAssumptions {
  annualFinancingRatePct: number
  minTargetMarginPct: number
  includeFinancingCost: boolean
  includeEstimatedFreight: boolean
  freightRatePerKm: number
}

export const DEFAULT_FINANCIAL_ASSUMPTIONS: FinancialAssumptions = {
  annualFinancingRatePct: 18,
  minTargetMarginPct: 15,
  includeFinancingCost: true,
  includeEstimatedFreight: false,
  freightRatePerKm: 0,
}

export const COST_SOURCE_LABELS: Record<CostSource, string> = {
  real_entry: "Entrada real",
  quoted_supplier: "Cotización",
  catalog: "Catálogo",
  mixed: "Mixto",
  missing: "Sin costo",
}

export interface ProfitabilitySaleInput {
  id: string
  sale_number?: string | null
  sale_date?: string | null
  entity_id?: string | null
  entity_name: string
  entity_ruc: string
  client_type?: string | null
  ocam?: string | null
  exp_siaf?: string | null
  quotation_code?: string | null
  sale_status?: string | null
  total_sale?: number | null
  payment_method?: string | null
  owner_name?: string | null
}

export interface ProfitabilityItemInput {
  product_id?: string | null
  product_code?: string | null
  product_name?: string | null
  quantity: number
  unit_price_with_tax?: number | null
  total_amount?: number | null
}

export interface ProfitabilityQuotationInput {
  id?: string
  quotation_number?: string | null
  commission_percentage?: number | null
  commission_amount?: number | null
  commission_base_amount?: number | null
  route_distance_km?: number | null
  items?: Array<{
    product_id?: string | null
    product_code?: string | null
    quantity?: number | null
    platform_total?: number | null
    offer_total_with_tax?: number | null
    supplier_unit_price_with_tax?: number | null
    supplier_total?: number | null
  }>
}

export interface ProfitabilityDeliveryInput {
  delivery_status: string
  tracking_number?: string | null
}

export interface ProfitabilityVoucherInput {
  file_name: string
  admin_confirmed: boolean
  accounting_confirmed: boolean
  status?: string | null
}

export interface ProfitabilityCollectionInput {
  collection_status: string
  days_in_current_status?: number | null
  payment_deadline_days?: number | null
  status_start_date?: string | null
}

export interface ProductCostReference {
  productId: string
  code?: string | null
  catalogCost: number | null
  latestEntryCost: number | null
}

export interface ComputeProfitabilityInput {
  sale: ProfitabilitySaleInput
  items: ProfitabilityItemInput[]
  quotation?: ProfitabilityQuotationInput | null
  deliveries: ProfitabilityDeliveryInput[]
  vouchers: ProfitabilityVoucherInput[]
  collections: ProfitabilityCollectionInput[]
  costMap: Map<string, ProductCostReference>
  costByCode?: Map<string, ProductCostReference>
  attachmentsCount?: number
}

export interface OperationProfitability {
  saleId: string
  saleNumber: string | null
  saleDate: string | null
  entityId: string | null
  entityName: string
  entityRuc: string
  ownerName: string
  quotationCode: string | null
  saleStatus: string | null
  isCancelled: boolean
  revenue: number
  realizedCost: number
  recordedCost: number
  partialCostRatio: number
  costSource: CostSource
  hasCompleteCost: boolean
  missingCostItems: number
  lineCount: number
  quotedRevenue: number | null
  quotedCost: number | null
  quotedGrossMargin: number | null
  quotedMarginPct: number | null
  grossMargin: number | null
  grossMarginPct: number | null
  commissionAmount: number
  estimatedFreightCost: number
  collectionDays: number
  financingCost: number
  netContribution: number | null
  netMarginPct: number | null
  marginVarianceVsQuote: number | null
  belowTargetMargin: boolean
  lifecycle: OperationLifecycleEvaluation
  openReceivableAmount: number
}

export interface AgingBucket {
  key: "0_15" | "16_30" | "31_60" | "61_plus"
  label: string
  count: number
  amount: number
  docBlockedAmount: number
  overdueAmount: number
}

export interface MonthlyProfitabilityPoint {
  monthKey: string
  label: string
  revenue: number
  cost: number
  netContribution: number
  netMarginPct: number | null
  count: number
}

export interface EntityProfitabilityRow {
  entityKey: string
  entityName: string
  entityRuc: string
  clientKind: ClientKind
  clientKindLabel: string
  count: number
  revenue: number
  netContribution: number | null
  netMarginPct: number | null
  openReceivables: number
  docBlockedAmount: number
  overdueAmount: number
}

export interface SellerProfitabilityRow {
  sellerName: string
  count: number
  revenue: number
  netContribution: number | null
  netMarginPct: number | null
  belowTargetCount: number
  missingCostCount: number
}

export interface ClientTypeBreakdown {
  clientKind: ClientKind
  label: string
  count: number
  revenue: number
  costedRevenue: number
  netContribution: number
  netMarginPct: number | null
  openReceivables: number
  docBlockedAmount: number
  overdueAmount: number
}

export interface FinancialPortfolioSummary {
  activeCount: number
  cancelledCount: number
  totalRevenue: number
  costedRevenue: number
  costedCount: number
  missingCostCount: number
  totalRealizedCost: number
  totalGrossMargin: number
  weightedGrossMarginPct: number | null
  totalCommission: number
  totalFreight: number
  totalFinancingCost: number
  totalNetContribution: number
  weightedNetMarginPct: number | null
  collectedAmount: number
  collectedCount: number
  inTransitAmount: number
  inTransitCount: number
  docBlockedAmount: number
  docBlockedCount: number
  awaitingPaymentAmount: number
  awaitingPaymentCount: number
  overdueDebtAmount: number
  overdueDebtCount: number
  totalOpenReceivables: number
  averageOpenDays: number
  agingBuckets: AgingBucket[]
  monthlyTrend: MonthlyProfitabilityPoint[]
  byEntity: EntityProfitabilityRow[]
  bySeller: SellerProfitabilityRow[]
  byClientType: {
    government: ClientTypeBreakdown
    private: ClientTypeBreakdown
  }
  exceptions: {
    belowMarginThreshold: OperationProfitability[]
    missingCostData: OperationProfitability[]
    docBlockedReceivables: OperationProfitability[]
    overdueReceivables: OperationProfitability[]
  }
}

const IGV_DIVISOR = 1.18
const MS_PER_DAY = 86_400_000
const MONTH_NAMES_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

function positive(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0
  return value
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function daysBetween(fromDate?: string | null, referenceDate: Date = new Date()): number {
  if (!fromDate) return 0
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(fromDate)
    ? Date.UTC(Number(fromDate.slice(0, 4)), Number(fromDate.slice(5, 7)) - 1, Number(fromDate.slice(8, 10)))
    : Date.parse(fromDate)
  if (Number.isNaN(parsed)) return 0
  const diff = Math.floor((referenceDate.getTime() - parsed) / MS_PER_DAY)
  return diff > 0 ? diff : 0
}

function resolveCollectionDays(
  collections: ProfitabilityCollectionInput[],
  saleDate: string | null | undefined,
  blockKind: OperationLifecycleEvaluation["blockKind"],
  referenceDate: Date,
): number {
  if (blockKind === "cancelled") return 0

  if (collections.length > 0) {
    const primary = collections.find(
      (c) => !["paid", "pagado", "closed", "cancelled"].includes((c.collection_status || "").toLowerCase()),
    ) ?? collections[0]

    if (typeof primary.days_in_current_status === "number" && Number.isFinite(primary.days_in_current_status) && primary.days_in_current_status > 0) {
      return Math.round(primary.days_in_current_status)
    }
    if (blockKind === "completed") return 0
    return daysBetween(primary.status_start_date ?? saleDate, referenceDate)
  }

  if (blockKind === "completed") return 0
  return daysBetween(saleDate, referenceDate)
}

function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-")
  const idx = Number(m) - 1
  if (idx < 0 || idx > 11 || !y) return monthKey
  return `${MONTH_NAMES_ES[idx]} ${y.slice(-2)}`
}

export function computeOperationProfitability(
  input: ComputeProfitabilityInput,
  assumptions: FinancialAssumptions = DEFAULT_FINANCIAL_ASSUMPTIONS,
  referenceDate: Date = new Date(),
): OperationProfitability {
  const { sale, items, quotation, deliveries, vouchers, collections, costMap, costByCode, attachmentsCount } = input

  const lifecycle = evaluateOperationLifecycle({
    sale: {
      sale_status: sale.sale_status,
      ocam: sale.ocam,
      exp_siaf: sale.exp_siaf,
      entity_ruc: sale.entity_ruc,
      client_type: sale.client_type,
    },
    deliveries,
    vouchers,
    collections,
    attachmentsCount,
  })

  const isCancelled = lifecycle.blockKind === "cancelled"
  const linesRevenue = items.reduce((sum, item) => {
    const total = positive(item.total_amount)
    if (total > 0) return sum + total
    return sum + positive(item.quantity) * positive(item.unit_price_with_tax)
  }, 0)
  const revenue = round2(positive(sale.total_sale) > 0 ? positive(sale.total_sale) : linesRevenue)

  // Índice rápido de costos cotizados por producto/código
  const quotedByProductId = new Map<string, number>()
  const quotedByCode = new Map<string, number>()
  let quotedRevenueSum = 0
  let quotedCostSum = 0
  let quotedMissingCost = 0
  const qItems = quotation?.items ?? []

  for (const qi of qItems) {
    const qty = positive(qi.quantity)
    const qRev = positive(qi.offer_total_with_tax) > 0 ? positive(qi.offer_total_with_tax) : positive(qi.platform_total)
    quotedRevenueSum += qRev

    const qUnitCost = positive(qi.supplier_unit_price_with_tax) > 0
      ? positive(qi.supplier_unit_price_with_tax)
      : qty > 0 && positive(qi.supplier_total) > 0
        ? positive(qi.supplier_total) / qty
        : 0

    if (qUnitCost > 0) {
      quotedCostSum += positive(qi.supplier_total) > 0 ? positive(qi.supplier_total) : qUnitCost * qty
      if (qi.product_id) quotedByProductId.set(qi.product_id, qUnitCost)
      if (qi.product_code) quotedByCode.set(qi.product_code.trim().toUpperCase(), qUnitCost)
    } else if (qty > 0) {
      quotedMissingCost += 1
    }
  }

  const hasCompleteQuoteCost = qItems.length > 0 && quotedMissingCost === 0 && quotedRevenueSum > 0
  const quotedRevenue = hasCompleteQuoteCost ? round2(quotedRevenueSum) : null
  const quotedCost = hasCompleteQuoteCost ? round2(quotedCostSum) : null
  const quotedGrossMargin = hasCompleteQuoteCost ? round2(quotedRevenueSum - quotedCostSum) : null
  const quotedMarginPct =
    hasCompleteQuoteCost && quotedRevenueSum > 0
      ? round2(((quotedRevenueSum - quotedCostSum) / quotedRevenueSum) * 100)
      : null

  // Jerarquía de costos por línea: entrada real > cotización > catálogo
  const sourcesUsed = new Set<Exclude<CostSource, "mixed" | "missing">>()
  let realizedCostSum = 0
  let missingCostItems = 0
  const activeLines = items.filter((item) => positive(item.quantity) > 0)

  for (const item of activeLines) {
    const qty = positive(item.quantity)
    const normCode = (item.product_code || "").trim().toUpperCase()
    const ref =
      (item.product_id ? costMap.get(item.product_id) : undefined) ??
      (normCode && costByCode ? costByCode.get(normCode) : undefined)

    const entryUnit = positive(ref?.latestEntryCost)
    const quotedUnit =
      (item.product_id ? quotedByProductId.get(item.product_id) : undefined) ??
      (normCode ? quotedByCode.get(normCode) : undefined) ??
      0
    const catalogUnit = positive(ref?.catalogCost)

    if (entryUnit > 0) {
      realizedCostSum += entryUnit * qty
      sourcesUsed.add("real_entry")
    } else if (quotedUnit > 0) {
      realizedCostSum += quotedUnit * qty
      sourcesUsed.add("quoted_supplier")
    } else if (catalogUnit > 0) {
      realizedCostSum += catalogUnit * qty
      sourcesUsed.add("catalog")
    } else {
      missingCostItems += 1
    }
  }

  const lineCount = activeLines.length
  const hasCompleteCost = lineCount > 0 && missingCostItems === 0
  const recordedCost = round2(realizedCostSum)
  const realizedCost = hasCompleteCost ? recordedCost : 0
  const partialCostRatio = lineCount > 0 ? round2((lineCount - missingCostItems) / lineCount) : 0

  let costSource: CostSource = "missing"
  if (sourcesUsed.size === 1 && missingCostItems === 0) {
    costSource = Array.from(sourcesUsed)[0]
  } else if (sourcesUsed.size > 1 && missingCostItems === 0) {
    costSource = "mixed"
  } else if (sourcesUsed.size >= 1 && missingCostItems > 0) {
    costSource = "mixed"
  }

  // Comisión
  let commissionAmount = 0
  if (!isCancelled) {
    const qComm = positive(quotation?.commission_amount)
    const qPct = positive(quotation?.commission_percentage)
    if (qComm > 0) {
      commissionAmount = qComm
    } else if (qPct > 0 && revenue > 0) {
      commissionAmount = (revenue / IGV_DIVISOR) * (qPct / 100)
    }
  }
  commissionAmount = round2(commissionAmount)

  // Flete referencial opcional (apagado por defecto para no duplicar costos incluidos en el precio)
  const routeKm = positive(quotation?.route_distance_km)
  const estimatedFreightCost =
    !isCancelled && assumptions.includeEstimatedFreight && routeKm > 0 && positive(assumptions.freightRatePerKm) > 0
      ? round2(routeKm * positive(assumptions.freightRatePerKm))
      : 0

  // Costo financiero por plazo de cobro
  const collectionDays = resolveCollectionDays(collections, sale.sale_date, lifecycle.blockKind, referenceDate)
  const financingRate = positive(assumptions.annualFinancingRatePct)
  const financingCost =
    !isCancelled && assumptions.includeFinancingCost && collectionDays > 0 && financingRate > 0 && revenue > 0
      ? round2(revenue * (financingRate / 100) * (collectionDays / 365))
      : 0

  // Regla estricta: no inflar margen si faltan costos de alguna línea
  const grossMargin = !isCancelled && hasCompleteCost ? round2(revenue - realizedCost) : null
  const grossMarginPct =
    grossMargin !== null && revenue > 0 ? round2((grossMargin / revenue) * 100) : null

  const netContribution =
    !isCancelled && hasCompleteCost
      ? round2(revenue - realizedCost - commissionAmount - estimatedFreightCost - financingCost)
      : null
  const netMarginPct =
    netContribution !== null && revenue > 0 ? round2((netContribution / revenue) * 100) : null

  const marginVarianceVsQuote =
    grossMargin !== null && quotedGrossMargin !== null ? round2(grossMargin - quotedGrossMargin) : null

  const belowTargetMargin =
    !isCancelled && netMarginPct !== null && netMarginPct < assumptions.minTargetMarginPct

  const openReceivableAmount =
    isCancelled || lifecycle.blockKind === "completed" ? 0 : revenue

  return {
    saleId: sale.id,
    saleNumber: sale.sale_number ?? null,
    saleDate: sale.sale_date ?? null,
    entityId: sale.entity_id ?? null,
    entityName: sale.entity_name,
    entityRuc: sale.entity_ruc,
    ownerName: sale.owner_name || "Sin asignar",
    quotationCode: sale.quotation_code ?? null,
    saleStatus: sale.sale_status ?? null,
    isCancelled,
    revenue,
    realizedCost,
    recordedCost,
    partialCostRatio,
    costSource,
    hasCompleteCost,
    missingCostItems,
    lineCount,
    quotedRevenue,
    quotedCost,
    quotedGrossMargin,
    quotedMarginPct,
    grossMargin,
    grossMarginPct,
    commissionAmount,
    estimatedFreightCost,
    collectionDays,
    financingCost,
    netContribution,
    netMarginPct,
    marginVarianceVsQuote,
    belowTargetMargin,
    lifecycle,
    openReceivableAmount,
  }
}

function emptyClientTypeBreakdown(clientKind: ClientKind): ClientTypeBreakdown {
  return {
    clientKind,
    label: clientKind === "government" ? "Entidad Pública" : "Cliente Privado",
    count: 0,
    revenue: 0,
    costedRevenue: 0,
    netContribution: 0,
    netMarginPct: null,
    openReceivables: 0,
    docBlockedAmount: 0,
    overdueAmount: 0,
  }
}

export function summarizeFinancialPortfolio(
  operations: OperationProfitability[],
  _assumptions: FinancialAssumptions = DEFAULT_FINANCIAL_ASSUMPTIONS,
): FinancialPortfolioSummary {
  const activeOps = operations.filter((op) => !op.isCancelled)
  const cancelledCount = operations.length - activeOps.length

  let totalRevenue = 0
  let costedRevenue = 0
  let costedCount = 0
  let missingCostCount = 0
  let totalRealizedCost = 0
  let totalGrossMargin = 0
  let totalCommission = 0
  let totalFreight = 0
  let totalFinancingCost = 0
  let totalNetContribution = 0

  let collectedAmount = 0
  let collectedCount = 0
  let inTransitAmount = 0
  let inTransitCount = 0
  let docBlockedAmount = 0
  let docBlockedCount = 0
  let awaitingPaymentAmount = 0
  let awaitingPaymentCount = 0
  let overdueDebtAmount = 0
  let overdueDebtCount = 0
  let openDaysWeighted = 0
  let openReceivableWeight = 0

  const buckets: Record<AgingBucket["key"], AgingBucket> = {
    "0_15": { key: "0_15", label: "0–15 días", count: 0, amount: 0, docBlockedAmount: 0, overdueAmount: 0 },
    "16_30": { key: "16_30", label: "16–30 días", count: 0, amount: 0, docBlockedAmount: 0, overdueAmount: 0 },
    "31_60": { key: "31_60", label: "31–60 días", count: 0, amount: 0, docBlockedAmount: 0, overdueAmount: 0 },
    "61_plus": { key: "61_plus", label: ">60 días", count: 0, amount: 0, docBlockedAmount: 0, overdueAmount: 0 },
  }

  const monthMap = new Map<string, MonthlyProfitabilityPoint>()
  const entityMap = new Map<string, EntityProfitabilityRow & { _costedRevenue: number; _netSum: number }>()
  const sellerMap = new Map<string, SellerProfitabilityRow & { _costedRevenue: number; _netSum: number }>()
  const byClientType: FinancialPortfolioSummary["byClientType"] = {
    government: emptyClientTypeBreakdown("government"),
    private: emptyClientTypeBreakdown("private"),
  }

  for (const op of activeOps) {
    totalRevenue += op.revenue
    totalCommission += op.commissionAmount
    totalFreight += op.estimatedFreightCost
    totalFinancingCost += op.financingCost

    if (op.hasCompleteCost && op.grossMargin !== null && op.netContribution !== null) {
      costedCount += 1
      costedRevenue += op.revenue
      totalRealizedCost += op.realizedCost
      totalGrossMargin += op.grossMargin
      totalNetContribution += op.netContribution
    } else {
      missingCostCount += 1
    }

    const kind = op.lifecycle.blockKind
    if (kind === "completed") {
      collectedAmount += op.revenue
      collectedCount += 1
    } else {
      if (kind === "blocked_logistics") {
        inTransitAmount += op.openReceivableAmount
        inTransitCount += 1
      } else if (kind === "blocked_documentation") {
        docBlockedAmount += op.openReceivableAmount
        docBlockedCount += 1
      } else if (kind === "awaiting_payment") {
        awaitingPaymentAmount += op.openReceivableAmount
        awaitingPaymentCount += 1
      } else if (kind === "overdue_payment") {
        overdueDebtAmount += op.openReceivableAmount
        overdueDebtCount += 1
      }

      if (op.openReceivableAmount > 0) {
        openDaysWeighted += op.collectionDays * op.openReceivableAmount
        openReceivableWeight += op.openReceivableAmount
      }

      const bucketKey: AgingBucket["key"] =
        op.collectionDays <= 15
          ? "0_15"
          : op.collectionDays <= 30
            ? "16_30"
            : op.collectionDays <= 60
              ? "31_60"
              : "61_plus"
      const b = buckets[bucketKey]
      b.count += 1
      b.amount += op.openReceivableAmount
      if (kind === "blocked_documentation") b.docBlockedAmount += op.openReceivableAmount
      if (kind === "overdue_payment") b.overdueAmount += op.openReceivableAmount
    }

    // Tendencia mensual
    if (op.saleDate && /^\d{4}-\d{2}/.test(op.saleDate)) {
      const mKey = op.saleDate.slice(0, 7)
      const current = monthMap.get(mKey) ?? {
        monthKey: mKey,
        label: monthLabel(mKey),
        revenue: 0,
        cost: 0,
        netContribution: 0,
        netMarginPct: null,
        count: 0,
      }
      current.revenue += op.revenue
      current.count += 1
      if (op.hasCompleteCost && op.netContribution !== null) {
        current.cost += op.realizedCost
        current.netContribution += op.netContribution
      }
      monthMap.set(mKey, current)
    }

    // Por cliente
    const eKey = op.entityRuc || op.entityId || op.entityName
    const entity = entityMap.get(eKey) ?? {
      entityKey: eKey,
      entityName: op.entityName,
      entityRuc: op.entityRuc,
      clientKind: op.lifecycle.clientKind,
      clientKindLabel: op.lifecycle.clientKindLabel,
      count: 0,
      revenue: 0,
      netContribution: null,
      netMarginPct: null,
      openReceivables: 0,
      docBlockedAmount: 0,
      overdueAmount: 0,
      _costedRevenue: 0,
      _netSum: 0,
    }
    entity.count += 1
    entity.revenue += op.revenue
    entity.openReceivables += op.openReceivableAmount
    if (kind === "blocked_documentation") entity.docBlockedAmount += op.openReceivableAmount
    if (kind === "overdue_payment") entity.overdueAmount += op.openReceivableAmount
    if (op.hasCompleteCost && op.netContribution !== null) {
      entity._costedRevenue += op.revenue
      entity._netSum += op.netContribution
    }
    entityMap.set(eKey, entity)

    // Por vendedor
    const sKey = op.ownerName || "Sin asignar"
    const seller = sellerMap.get(sKey) ?? {
      sellerName: sKey,
      count: 0,
      revenue: 0,
      netContribution: null,
      netMarginPct: null,
      belowTargetCount: 0,
      missingCostCount: 0,
      _costedRevenue: 0,
      _netSum: 0,
    }
    seller.count += 1
    seller.revenue += op.revenue
    if (op.belowTargetMargin) seller.belowTargetCount += 1
    if (!op.hasCompleteCost) seller.missingCostCount += 1
    if (op.hasCompleteCost && op.netContribution !== null) {
      seller._costedRevenue += op.revenue
      seller._netSum += op.netContribution
    }
    sellerMap.set(sKey, seller)

    // Por tipo de cliente
    const ct = byClientType[op.lifecycle.clientKind]
    ct.count += 1
    ct.revenue += op.revenue
    ct.openReceivables += op.openReceivableAmount
    if (kind === "blocked_documentation") ct.docBlockedAmount += op.openReceivableAmount
    if (kind === "overdue_payment") ct.overdueAmount += op.openReceivableAmount
    if (op.hasCompleteCost && op.netContribution !== null) {
      ct.costedRevenue += op.revenue
      ct.netContribution += op.netContribution
    }
  }

  const totalOpenReceivables = round2(inTransitAmount + docBlockedAmount + awaitingPaymentAmount + overdueDebtAmount)
  const averageOpenDays = openReceivableWeight > 0 ? Math.round(openDaysWeighted / openReceivableWeight) : 0

  const monthlyTrend = Array.from(monthMap.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((m) => ({
      ...m,
      revenue: round2(m.revenue),
      cost: round2(m.cost),
      netContribution: round2(m.netContribution),
      netMarginPct: m.revenue > 0 && m.cost > 0 ? round2((m.netContribution / m.revenue) * 100) : null,
    }))

  const byEntity: EntityProfitabilityRow[] = Array.from(entityMap.values())
    .map(({ _costedRevenue, _netSum, ...row }) => ({
      ...row,
      revenue: round2(row.revenue),
      openReceivables: round2(row.openReceivables),
      docBlockedAmount: round2(row.docBlockedAmount),
      overdueAmount: round2(row.overdueAmount),
      netContribution: _costedRevenue > 0 ? round2(_netSum) : null,
      netMarginPct: _costedRevenue > 0 ? round2((_netSum / _costedRevenue) * 100) : null,
    }))
    .sort((a, b) => b.revenue - a.revenue)

  const bySeller: SellerProfitabilityRow[] = Array.from(sellerMap.values())
    .map(({ _costedRevenue, _netSum, ...row }) => ({
      ...row,
      revenue: round2(row.revenue),
      netContribution: _costedRevenue > 0 ? round2(_netSum) : null,
      netMarginPct: _costedRevenue > 0 ? round2((_netSum / _costedRevenue) * 100) : null,
    }))
    .sort((a, b) => b.revenue - a.revenue)

  for (const kind of ["government", "private"] as const) {
    const ct = byClientType[kind]
    ct.revenue = round2(ct.revenue)
    ct.costedRevenue = round2(ct.costedRevenue)
    ct.netContribution = round2(ct.netContribution)
    ct.openReceivables = round2(ct.openReceivables)
    ct.docBlockedAmount = round2(ct.docBlockedAmount)
    ct.overdueAmount = round2(ct.overdueAmount)
    ct.netMarginPct = ct.costedRevenue > 0 ? round2((ct.netContribution / ct.costedRevenue) * 100) : null
  }

  const agingBuckets = (Object.values(buckets) as AgingBucket[]).map((b) => ({
    ...b,
    amount: round2(b.amount),
    docBlockedAmount: round2(b.docBlockedAmount),
    overdueAmount: round2(b.overdueAmount),
  }))

  const belowMarginThreshold = activeOps
    .filter((op) => op.belowTargetMargin)
    .sort((a, b) => (a.netMarginPct ?? 999) - (b.netMarginPct ?? 999))
  const missingCostData = activeOps
    .filter((op) => !op.hasCompleteCost)
    .sort((a, b) => b.revenue - a.revenue)
  const docBlockedReceivables = activeOps
    .filter((op) => op.lifecycle.blockKind === "blocked_documentation")
    .sort((a, b) => b.revenue - a.revenue)
  const overdueReceivables = activeOps
    .filter((op) => op.lifecycle.blockKind === "overdue_payment")
    .sort((a, b) => b.collectionDays - a.collectionDays || b.revenue - a.revenue)

  return {
    activeCount: activeOps.length,
    cancelledCount,
    totalRevenue: round2(totalRevenue),
    costedRevenue: round2(costedRevenue),
    costedCount,
    missingCostCount,
    totalRealizedCost: round2(totalRealizedCost),
    totalGrossMargin: round2(totalGrossMargin),
    weightedGrossMarginPct: costedRevenue > 0 ? round2((totalGrossMargin / costedRevenue) * 100) : null,
    totalCommission: round2(totalCommission),
    totalFreight: round2(totalFreight),
    totalFinancingCost: round2(totalFinancingCost),
    totalNetContribution: round2(totalNetContribution),
    weightedNetMarginPct: costedRevenue > 0 ? round2((totalNetContribution / costedRevenue) * 100) : null,
    collectedAmount: round2(collectedAmount),
    collectedCount,
    inTransitAmount: round2(inTransitAmount),
    inTransitCount,
    docBlockedAmount: round2(docBlockedAmount),
    docBlockedCount,
    awaitingPaymentAmount: round2(awaitingPaymentAmount),
    awaitingPaymentCount,
    overdueDebtAmount: round2(overdueDebtAmount),
    overdueDebtCount,
    totalOpenReceivables,
    averageOpenDays,
    agingBuckets,
    monthlyTrend,
    byEntity,
    bySeller,
    byClientType,
    exceptions: {
      belowMarginThreshold,
      missingCostData,
      docBlockedReceivables,
      overdueReceivables,
    },
  }
}

export function buildProfitabilityExportRows(
  operations: OperationProfitability[],
): Record<string, string | number>[] {
  return operations.map((op) => ({
    "N° Venta": op.saleNumber || op.saleId.slice(0, 8),
    Fecha: op.saleDate || "",
    Cliente: op.entityName,
    RUC: op.entityRuc,
    "Tipo Cliente": op.lifecycle.clientKindLabel,
    Responsable: op.ownerName,
    "Estado Operativo": op.lifecycle.blockLabel,
    "Área Responsable": op.lifecycle.responsibleArea,
    "Ingresos (S/)": op.revenue,
    "Costo Real/Est. (S/)": op.hasCompleteCost ? op.realizedCost : op.recordedCost,
    "Fuente Costo": COST_SOURCE_LABELS[op.costSource],
    "Costo Completo": op.hasCompleteCost ? "Sí" : "No",
    "Margen Bruto (S/)": op.grossMargin ?? "",
    "Margen Bruto (%)": op.grossMarginPct ?? "",
    "Desvío vs Cotizado (S/)": op.marginVarianceVsQuote ?? "",
    "Comisión (S/)": op.commissionAmount,
    "Flete Est. (S/)": op.estimatedFreightCost,
    "Días Cartera": op.collectionDays,
    "Costo Financiero (S/)": op.financingCost,
    "Contribución Neta (S/)": op.netContribution ?? "",
    "Margen Neto (%)": op.netMarginPct ?? "",
    "Saldo Abierto (S/)": op.openReceivableAmount,
  }))
}
