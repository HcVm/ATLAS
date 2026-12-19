export interface QuotationEconomicsItem {
  product_code: string
  product_name: string
  quantity: number
  platform_unit_price_with_tax: number
  platform_total?: number | null
  supplier_unit_price_with_tax?: number | null
  supplier_total?: number | null
  offer_unit_price_with_tax?: number | null
  offer_total_with_tax?: number | null
  budget_ceiling_unit_price_with_tax?: number | null
  budget_ceiling_total?: number | null
}

export interface ExceededCeilingItem {
  product_code: string
  product_name: string
  unit_price: number
  ceiling_price: number
}

export interface QuotationEconomicsSummary {
  platformTotal: number
  supplierTotal: number
  offerTotal: number
  finalTotal: number
  budgetCeilingTotal: number
  commissionBaseAmount: number
  commissionAmount: number
  hasCompleteSupplierCosts: boolean
  missingCostCount: number
  estimatedGrossMargin: number | null
  estimatedMarginPct: number | null
  netContribution: number | null
  netMarginPct: number | null
  exceededCeilingItems: ExceededCeilingItem[]
  warnings: string[]
}

const IGV_DIVISOR = 1.18
const LOW_MARGIN_THRESHOLD_PCT = 10

function toPositiveNumber(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0
  return value
}

export function computeQuotationEconomics(
  items: QuotationEconomicsItem[],
  commissionPercentage: number = 0,
): QuotationEconomicsSummary {
  let platformTotal = 0
  let supplierTotal = 0
  let offerTotal = 0
  let budgetCeilingTotal = 0
  let missingCostCount = 0
  let anySupplierCost = false
  const exceededCeilingItems: ExceededCeilingItem[] = []

  for (const item of items) {
    const qty = toPositiveNumber(item.quantity)
    const pUnit = toPositiveNumber(item.platform_unit_price_with_tax)
    const pTotal = item.platform_total !== undefined && item.platform_total !== null
      ? toPositiveNumber(item.platform_total)
      : pUnit * qty
    platformTotal += pTotal

    const sUnit = item.supplier_unit_price_with_tax
    if (qty > 0) {
      if (typeof sUnit === "number" && Number.isFinite(sUnit) && sUnit > 0) {
        anySupplierCost = true
        supplierTotal +=
          item.supplier_total !== undefined && item.supplier_total !== null
            ? toPositiveNumber(item.supplier_total)
            : sUnit * qty
      } else {
        missingCostCount += 1
      }
    }

    const oUnit = item.offer_unit_price_with_tax
    if (typeof oUnit === "number" && Number.isFinite(oUnit) && oUnit > 0) {
      offerTotal +=
        item.offer_total_with_tax !== undefined && item.offer_total_with_tax !== null
          ? toPositiveNumber(item.offer_total_with_tax)
          : oUnit * qty
    }

    const cUnit = item.budget_ceiling_unit_price_with_tax
    if (typeof cUnit === "number" && Number.isFinite(cUnit) && cUnit > 0) {
      budgetCeilingTotal +=
        item.budget_ceiling_total !== undefined && item.budget_ceiling_total !== null
          ? toPositiveNumber(item.budget_ceiling_total)
          : cUnit * qty

      const effectiveUnitPrice =
        typeof oUnit === "number" && Number.isFinite(oUnit) && oUnit > 0 ? oUnit : pUnit
      if (effectiveUnitPrice > cUnit + 0.0001) {
        exceededCeilingItems.push({
          product_code: item.product_code,
          product_name: item.product_name,
          unit_price: effectiveUnitPrice,
          ceiling_price: cUnit,
        })
      }
    }
  }

  const finalTotal = offerTotal > 0 ? offerTotal : platformTotal
  const pct = Number.isFinite(commissionPercentage) && commissionPercentage > 0 ? commissionPercentage : 0
  const commissionBaseAmount = finalTotal / IGV_DIVISOR
  const commissionAmount = commissionBaseAmount * (pct / 100)

  const hasCompleteSupplierCosts = items.length > 0 && missingCostCount === 0
  const canEstimateMargin = anySupplierCost && finalTotal > 0

  const estimatedGrossMargin = canEstimateMargin ? finalTotal - supplierTotal : null
  const estimatedMarginPct =
    canEstimateMargin && estimatedGrossMargin !== null
      ? (estimatedGrossMargin / finalTotal) * 100
      : null
  const netContribution = canEstimateMargin ? finalTotal - supplierTotal - commissionAmount : null
  const netMarginPct =
    canEstimateMargin && netContribution !== null
      ? (netContribution / finalTotal) * 100
      : null

  const warnings: string[] = []
  if (missingCostCount > 0) {
    warnings.push(
      missingCostCount === 1
        ? "1 producto no tiene costo de proveedor registrado; el margen estimado puede estar sobreestimado."
        : `${missingCostCount} productos no tienen costo de proveedor registrado; el margen estimado puede estar sobreestimado.`,
    )
  }
  if (exceededCeilingItems.length > 0) {
    warnings.push(
      exceededCeilingItems.length === 1
        ? `1 producto supera el techo presupuestal (${exceededCeilingItems[0].product_code}).`
        : `${exceededCeilingItems.length} productos superan el techo presupuestal.`,
    )
  }
  if (hasCompleteSupplierCosts && netMarginPct !== null) {
    if (netMarginPct < 0) {
      warnings.push(
        `Alerta crítica: margen neto estimado negativo (${netMarginPct.toFixed(1)}%) tras comisión.`,
      )
    } else if (netMarginPct < LOW_MARGIN_THRESHOLD_PCT) {
      warnings.push(
        `Margen neto estimado ajustado (${netMarginPct.toFixed(1)}%). Verifica costos y comisión antes de enviar.`,
      )
    }
  }

  return {
    platformTotal,
    supplierTotal,
    offerTotal,
    finalTotal,
    budgetCeilingTotal,
    commissionBaseAmount,
    commissionAmount,
    hasCompleteSupplierCosts,
    missingCostCount,
    estimatedGrossMargin,
    estimatedMarginPct,
    netContribution,
    netMarginPct,
    exceededCeilingItems,
    warnings,
  }
}
