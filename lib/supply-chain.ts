export type StockRiskLevel = "critical_shortage" | "low_available" | "ok"

export type DispatchQueueKind =
  | "overdue"
  | "due_today"
  | "due_soon"
  | "no_delivery"
  | "pending_signed_guide"
  | "on_track"

export interface SupplyProductInput {
  id: string
  code: string
  name: string
  current_stock?: number | null
  minimum_stock?: number | null
  cost_price?: number | null
  sale_price?: number | null
  is_active?: boolean | null
  unit_of_measure?: string | null
  location?: string | null
  brand_name?: string | null
  category_name?: string | null
}

export interface SupplyMovementInput {
  id: string
  product_id?: string | null
  movement_type?: string | null
  quantity?: number | null
  entry_price?: number | null
  unit_cost?: number | null
  total_amount?: number | null
  supplier?: string | null
  purchase_order_number?: string | null
  movement_date?: string | null
  created_at?: string | null
  notes?: string | null
}

export interface SupplySaleInput {
  id: string
  sale_number?: string | null
  sale_date?: string | null
  entity_name: string
  entity_ruc?: string | null
  sale_status?: string | null
  delivery_start_date?: string | null
  delivery_end_date?: string | null
  final_destination?: string | null
  warehouse_manager?: string | null
}

export interface SupplySaleItemInput {
  sale_id: string
  product_id?: string | null
  product_code?: string | null
  product_name?: string | null
  quantity?: number | null
}

export interface SupplyDeliveryInput {
  id?: string
  sale_id: string
  delivery_status: string
  tracking_number?: string | null
  estimated_delivery_date?: string | null
  actual_delivery_date?: string | null
  delivery_address?: string | null
}

export interface SupplyLotInput {
  id: string
  product_id?: string | null
  sale_id?: string | null
  lot_number?: string | null
  quantity?: number | null
  status?: string | null
  is_archived?: boolean | null
}

export interface CommittedSaleRef {
  saleId: string
  saleNumber: string | null
  entityName: string
  quantity: number
  deliveryEndDate: string | null
  daysUntilDeadline: number | null
  isOverdue: boolean
}

export interface ProductAvailabilityRow {
  productId: string
  code: string
  name: string
  brandName: string | null
  categoryName: string | null
  unitOfMeasure: string | null
  location: string | null
  physicalStock: number
  minimumStock: number
  reservedStock: number
  pendingLotStock: number
  availableToPromise: number
  netShortage: number
  reorderGap: number
  recommendedPurchaseQty: number
  riskLevel: StockRiskLevel
  lastSupplier: string | null
  lastPurchasePrice: number | null
  lastPurchaseDate: string | null
  lastPurchaseOrder: string | null
  catalogCost: number | null
  estimatedRestockCost: number
  committedSales: CommittedSaleRef[]
}

export interface SupplierProductDetail {
  productId: string
  productCode: string
  productName: string
  purchaseCount: number
  totalUnits: number
  totalSpend: number
  lastUnitPrice: number | null
  previousUnitPrice: number | null
  priceChangePct: number | null
  lastDate: string | null
}

export interface SupplierSummaryRow {
  supplierKey: string
  supplierName: string
  isUnnamed: boolean
  purchaseCount: number
  distinctOrdersCount: number
  totalUnits: number
  totalSpend: number
  distinctProductsCount: number
  lastPurchaseDate: string | null
  activeShortageCount: number
  products: SupplierProductDetail[]
}

export interface DispatchOrderRow {
  saleId: string
  saleNumber: string | null
  entityName: string
  saleDate: string | null
  deadlineDate: string | null
  daysUntilDeadline: number | null
  deliveryStatus: string
  hasDeliveryRecord: boolean
  trackingNumber: string | null
  warehouseManager: string | null
  finalDestination: string | null
  hasStockShortage: boolean
  shortageProducts: string[]
  queue: DispatchQueueKind
}

export interface SupplyChainSummary {
  products: ProductAvailabilityRow[]
  productMap: Map<string, ProductAvailabilityRow>
  purchasePlan: ProductAvailabilityRow[]
  suppliers: SupplierSummaryRow[]
  dispatches: DispatchOrderRow[]
  kpis: {
    totalActiveSkus: number
    totalPhysicalUnits: number
    totalReservedUnits: number
    totalAvailableUnits: number
    totalPendingLotUnits: number
    criticalShortageSkus: number
    totalShortageUnits: number
    lowAvailableSkus: number
    recommendedPurchaseSkus: number
    estimatedRestockBudget: number
    activeSuppliersCount: number
    totalPurchaseSpend: number
    overdueDispatchesCount: number
    dueTodayDispatchesCount: number
    noDeliveryDispatchesCount: number
    pendingSignedGuideCount: number
    shortageAtRiskOrdersCount: number
    onTimeDeliveryRatePct: number | null
    measuredDeliveriesCount: number
  }
}

export interface SaleStockRiskItem {
  productId: string
  productCode: string
  productName: string
  requestedQty: number
  physicalStock: number
  reservedStock: number
  availableToPromise: number
  deficit: number
  status: "ok" | "tight" | "insufficient"
  suggestedSupplier: string | null
  lastPurchasePrice: number | null
}

export interface SaleStockRiskReport {
  hasRisk: boolean
  criticalCount: number
  warningCount: number
  items: SaleStockRiskItem[]
}

const CANCELLED_SALE_STATUSES = new Set(["cancelled", "rechazada", "rejected"])
const DELIVERED_STATUSES = new Set(["delivered", "signed_guide"])
const MS_PER_DAY = 86_400_000

function pos(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0
  return value
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function utcDay(value: string | Date): number | null {
  if (value instanceof Date) {
    return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
  }
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) {
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
}

function diffDays(targetDate: string | null | undefined, refDate: Date): number | null {
  if (!targetDate) return null
  const targetDay = utcDay(targetDate)
  const refDay = utcDay(refDate)
  if (targetDay === null || refDay === null) return null
  return Math.round((targetDay - refDay) / MS_PER_DAY)
}

function normalizeSupplier(raw?: string | null): { key: string; label: string; isUnnamed: boolean } {
  const clean = (raw || "").trim().replace(/\s+/g, " ")
  if (!clean) {
    return { key: "__sin_proveedor__", label: "Sin proveedor registrado", isUnnamed: true }
  }
  return {
    key: clean
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase(),
    label: clean,
    isUnnamed: false,
  }
}

function dateTimestamp(value?: string | null): number {
  if (!value) return 0
  const ts = Date.parse(value)
  return Number.isNaN(ts) ? 0 : ts
}

export function analyzeSupplyChain(
  input: {
    products: SupplyProductInput[]
    movements: SupplyMovementInput[]
    sales: SupplySaleInput[]
    saleItems: SupplySaleItemInput[]
    deliveries: SupplyDeliveryInput[]
    lots: SupplyLotInput[]
  },
  referenceDate: Date = new Date(),
): SupplyChainSummary {
  const { products, movements, sales, saleItems, deliveries, lots } = input

  // Agrupar entregas por venta
  const deliveriesBySale = new Map<string, SupplyDeliveryInput[]>()
  for (const d of deliveries) {
    const list = deliveriesBySale.get(d.sale_id)
    if (list) list.push(d)
    else deliveriesBySale.set(d.sale_id, [d])
  }

  // Agrupar items por venta
  const itemsBySale = new Map<string, SupplySaleItemInput[]>()
  for (const item of saleItems) {
    const list = itemsBySale.get(item.sale_id)
    if (list) list.push(item)
    else itemsBySale.set(item.sale_id, [item])
  }

  // Índice rápido de productos por id y por código
  const prodById = new Map<string, SupplyProductInput>()
  const prodByCode = new Map<string, SupplyProductInput>()
  for (const p of products) {
    prodById.set(p.id, p)
    if (p.code) prodByCode.set(p.code.trim().toUpperCase(), p)
  }

  // Lotes pendientes de ingreso a almacén
  const pendingLotByProduct = new Map<string, number>()
  for (const lot of lots) {
    if (lot.is_archived || lot.status !== "pending" || !lot.product_id) continue
    const qty = pos(lot.quantity)
    if (qty <= 0) continue
    pendingLotByProduct.set(lot.product_id, (pendingLotByProduct.get(lot.product_id) ?? 0) + qty)
  }

  // Determinar reservas activas y SLA de entregas completadas
  const reservedByProduct = new Map<string, number>()
  const committedByProduct = new Map<string, CommittedSaleRef[]>()
  const openSales: Array<{ sale: SupplySaleInput; activeDeliveries: SupplyDeliveryInput[]; items: SupplySaleItemInput[] }> = []

  let measuredDeliveriesCount = 0
  let onTimeDeliveriesCount = 0

  for (const sale of sales) {
    const saleStatus = (sale.sale_status || "").toLowerCase()
    if (CANCELLED_SALE_STATUSES.has(saleStatus)) continue

    const saleDeliveries = (deliveriesBySale.get(sale.id) ?? []).filter(
      (d) => d.delivery_status !== "cancelled",
    )
    const hasDeliveries = saleDeliveries.length > 0
    const allDelivered = hasDeliveries && saleDeliveries.every((d) => DELIVERED_STATUSES.has(d.delivery_status))
    const allSigned = hasDeliveries && saleDeliveries.every((d) => d.delivery_status === "signed_guide")

    // Medir SLA para entregas ya entregadas con fecha límite conocida
    for (const d of saleDeliveries) {
      if (DELIVERED_STATUSES.has(d.delivery_status) && d.actual_delivery_date) {
        const deadline = d.estimated_delivery_date ?? sale.delivery_end_date
        if (deadline) {
          const actualDay = utcDay(d.actual_delivery_date)
          const deadlineDay = utcDay(deadline)
          if (actualDay !== null && deadlineDay !== null) {
            measuredDeliveriesCount += 1
            if (actualDay <= deadlineDay) onTimeDeliveriesCount += 1
          }
        }
      }
    }

    const sItems = itemsBySale.get(sale.id) ?? []

    // Si todas las entregas están entregadas/firmadas o no hay entregas y la venta está firmada, liberar reserva
    const isPhysicallyFulfilled = allDelivered || (!hasDeliveries && saleStatus === "firmado")
    if (!isPhysicallyFulfilled) {
      const deadline = sale.delivery_end_date ?? saleDeliveries[0]?.estimated_delivery_date ?? null
      const daysLeft = diffDays(deadline, referenceDate)
      const isOverdue = daysLeft !== null && daysLeft < 0

      // Consolidar cantidades por producto en la venta
      const qtyByProduct = new Map<string, number>()
      for (const item of sItems) {
        const qty = pos(item.quantity)
        if (qty <= 0) continue
        const resolvedId =
          (item.product_id && prodById.has(item.product_id) ? item.product_id : null) ??
          (item.product_code ? prodByCode.get(item.product_code.trim().toUpperCase())?.id ?? null : null) ??
          item.product_id ??
          null
        if (!resolvedId) continue
        qtyByProduct.set(resolvedId, (qtyByProduct.get(resolvedId) ?? 0) + qty)
      }

      for (const [productId, qty] of qtyByProduct.entries()) {
        reservedByProduct.set(productId, (reservedByProduct.get(productId) ?? 0) + qty)
        const ref: CommittedSaleRef = {
          saleId: sale.id,
          saleNumber: sale.sale_number ?? null,
          entityName: sale.entity_name,
          quantity: qty,
          deliveryEndDate: deadline,
          daysUntilDeadline: daysLeft,
          isOverdue,
        }
        const existingRefs = committedByProduct.get(productId)
        if (existingRefs) existingRefs.push(ref)
        else committedByProduct.set(productId, [ref])
      }
    }

    // Cola logística: ventas que no han cerrado todas sus guías firmadas
    if (!allSigned && !( !hasDeliveries && saleStatus === "firmado")) {
      openSales.push({ sale, activeDeliveries: saleDeliveries, items: sItems })
    }
  }

  // Analizar entradas de compra y proveedores (ordenado más reciente primero)
  const entryMovements = movements
    .filter((m) => (m.movement_type || "").toLowerCase() === "entrada")
    .slice()
    .sort((a, b) => {
      const ta = dateTimestamp(a.movement_date ?? a.created_at)
      const tb = dateTimestamp(b.movement_date ?? b.created_at)
      return tb - ta
    })

  const latestByProduct = new Map<
    string,
    { supplier: string | null; price: number | null; date: string | null; po: string | null }
  >()
  let totalPurchaseSpend = 0

  type InternalSupplierProduct = {
    productId: string
    productCode: string
    productName: string
    purchaseCount: number
    totalUnits: number
    totalSpend: number
    priceHistory: Array<{ date: string | null; unitPrice: number }>
    lastDate: string | null
  }
  type InternalSupplier = {
    supplierKey: string
    supplierName: string
    isUnnamed: boolean
    purchaseCount: number
    orders: Set<string>
    totalUnits: number
    totalSpend: number
    lastPurchaseDate: string | null
    products: Map<string, InternalSupplierProduct>
  }

  const supplierMap = new Map<string, InternalSupplier>()

  for (const mov of entryMovements) {
    const qty = pos(mov.quantity)
    const unitPrice = pos(mov.entry_price) > 0 ? pos(mov.entry_price) : pos(mov.unit_cost)
    const spend = pos(mov.total_amount) > 0 ? pos(mov.total_amount) : qty * unitPrice
    totalPurchaseSpend += spend

    const movDate = mov.movement_date ?? mov.created_at ?? null
    const sup = normalizeSupplier(mov.supplier)

    if (mov.product_id && !latestByProduct.has(mov.product_id)) {
      latestByProduct.set(mov.product_id, {
        supplier: sup.isUnnamed ? null : sup.label,
        price: unitPrice > 0 ? round2(unitPrice) : null,
        date: movDate,
        po: mov.purchase_order_number?.trim() || null,
      })
    }

    let supplierEntry = supplierMap.get(sup.key)
    if (!supplierEntry) {
      supplierEntry = {
        supplierKey: sup.key,
        supplierName: sup.label,
        isUnnamed: sup.isUnnamed,
        purchaseCount: 0,
        orders: new Set<string>(),
        totalUnits: 0,
        totalSpend: 0,
        lastPurchaseDate: movDate,
        products: new Map<string, InternalSupplierProduct>(),
      }
      supplierMap.set(sup.key, supplierEntry)
    }

    supplierEntry.purchaseCount += 1
    supplierEntry.totalUnits += qty
    supplierEntry.totalSpend += spend
    if (mov.purchase_order_number?.trim()) {
      supplierEntry.orders.add(mov.purchase_order_number.trim().toUpperCase())
    }
    if (!supplierEntry.lastPurchaseDate || dateTimestamp(movDate) > dateTimestamp(supplierEntry.lastPurchaseDate)) {
      supplierEntry.lastPurchaseDate = movDate
    }

    if (mov.product_id) {
      const prod = prodById.get(mov.product_id)
      let sp = supplierEntry.products.get(mov.product_id)
      if (!sp) {
        sp = {
          productId: mov.product_id,
          productCode: prod?.code ?? "S/C",
          productName: prod?.name ?? "Producto",
          purchaseCount: 0,
          totalUnits: 0,
          totalSpend: 0,
          priceHistory: [],
          lastDate: movDate,
        }
        supplierEntry.products.set(mov.product_id, sp)
      }
      sp.purchaseCount += 1
      sp.totalUnits += qty
      sp.totalSpend += spend
      if (unitPrice > 0) sp.priceHistory.push({ date: movDate, unitPrice })
      if (!sp.lastDate || dateTimestamp(movDate) > dateTimestamp(sp.lastDate)) {
        sp.lastDate = movDate
      }
    }
  }

  // Construir filas de disponibilidad (ATP) por producto
  const availabilityRows: ProductAvailabilityRow[] = products.map((p) => {
    const physicalStock = Math.max(0, Number(p.current_stock ?? 0))
    const minimumStock = Math.max(0, Number(p.minimum_stock ?? 0))
    const reservedStock = reservedByProduct.get(p.id) ?? 0
    const pendingLotStock = pendingLotByProduct.get(p.id) ?? 0
    const availableToPromise = Math.max(0, physicalStock - reservedStock)
    const netShortage = Math.max(0, reservedStock - physicalStock)
    const reorderGap = Math.max(0, minimumStock - availableToPromise)
    const recommendedPurchaseQty = netShortage > 0 || availableToPromise < minimumStock
      ? Math.max(netShortage, reorderGap)
      : 0

    const riskLevel: StockRiskLevel =
      netShortage > 0
        ? "critical_shortage"
        : availableToPromise <= minimumStock
          ? "low_available"
          : "ok"

    const latest = latestByProduct.get(p.id)
    const catalogCost = pos(p.cost_price) > 0 ? round2(pos(p.cost_price)) : null
    const unitRef = latest?.price ?? catalogCost ?? 0
    const estimatedRestockCost = round2(recommendedPurchaseQty * unitRef)

    const committedSales = (committedByProduct.get(p.id) ?? [])
      .slice()
      .sort((a, b) => (a.daysUntilDeadline ?? 9999) - (b.daysUntilDeadline ?? 9999))

    return {
      productId: p.id,
      code: p.code,
      name: p.name,
      brandName: p.brand_name ?? null,
      categoryName: p.category_name ?? null,
      unitOfMeasure: p.unit_of_measure ?? null,
      location: p.location ?? null,
      physicalStock,
      minimumStock,
      reservedStock,
      pendingLotStock,
      availableToPromise,
      netShortage,
      reorderGap,
      recommendedPurchaseQty,
      riskLevel,
      lastSupplier: latest?.supplier ?? null,
      lastPurchasePrice: latest?.price ?? null,
      lastPurchaseDate: latest?.date ?? null,
      lastPurchaseOrder: latest?.po ?? null,
      catalogCost,
      estimatedRestockCost,
      committedSales,
    }
  })

  const riskOrder: Record<StockRiskLevel, number> = {
    critical_shortage: 0,
    low_available: 1,
    ok: 2,
  }
  availabilityRows.sort(
    (a, b) =>
      riskOrder[a.riskLevel] - riskOrder[b.riskLevel] ||
      b.netShortage - a.netShortage ||
      b.recommendedPurchaseQty - a.recommendedPurchaseQty ||
      a.name.localeCompare(b.name),
  )

  const productMap = new Map<string, ProductAvailabilityRow>()
  for (const row of availabilityRows) {
    productMap.set(row.productId, row)
  }

  const purchasePlan = availabilityRows
    .filter((r) => r.recommendedPurchaseQty > 0)
    .sort((a, b) => b.netShortage - a.netShortage || b.estimatedRestockCost - a.estimatedRestockCost)

  // Contar cuántos SKUs en faltante corresponden al último proveedor
  const shortageBySupplierKey = new Map<string, number>()
  for (const r of availabilityRows) {
    if (r.riskLevel !== "critical_shortage" || !r.lastSupplier) continue
    const k = normalizeSupplier(r.lastSupplier).key
    shortageBySupplierKey.set(k, (shortageBySupplierKey.get(k) ?? 0) + 1)
  }

  const suppliers: SupplierSummaryRow[] = Array.from(supplierMap.values())
    .map((s) => {
      const details: SupplierProductDetail[] = Array.from(s.products.values())
        .map((sp) => {
          // priceHistory ya viene más reciente -> más antiguo
          const lastUnitPrice = sp.priceHistory[0] ? round2(sp.priceHistory[0].unitPrice) : null
          const previousUnitPrice = sp.priceHistory[1] ? round2(sp.priceHistory[1].unitPrice) : null
          const priceChangePct =
            lastUnitPrice !== null && previousUnitPrice !== null && previousUnitPrice > 0
              ? round2(((lastUnitPrice - previousUnitPrice) / previousUnitPrice) * 100)
              : null
          return {
            productId: sp.productId,
            productCode: sp.productCode,
            productName: sp.productName,
            purchaseCount: sp.purchaseCount,
            totalUnits: sp.totalUnits,
            totalSpend: round2(sp.totalSpend),
            lastUnitPrice,
            previousUnitPrice,
            priceChangePct,
            lastDate: sp.lastDate,
          }
        })
        .sort((a, b) => b.totalSpend - a.totalSpend)

      return {
        supplierKey: s.supplierKey,
        supplierName: s.supplierName,
        isUnnamed: s.isUnnamed,
        purchaseCount: s.purchaseCount,
        distinctOrdersCount: s.orders.size,
        totalUnits: s.totalUnits,
        totalSpend: round2(s.totalSpend),
        distinctProductsCount: details.length,
        lastPurchaseDate: s.lastPurchaseDate,
        activeShortageCount: shortageBySupplierKey.get(s.supplierKey) ?? 0,
        products: details,
      }
    })
    .sort((a, b) => b.totalSpend - a.totalSpend)

  // Construir cola logística y riesgo de incumplimiento por stock
  const dispatches: DispatchOrderRow[] = openSales
    .map(({ sale, activeDeliveries, items }) => {
      const hasDeliveryRecord = activeDeliveries.length > 0
      const primaryDelivery = activeDeliveries[0] ?? null
      const allDelivered = hasDeliveryRecord && activeDeliveries.every((d) => DELIVERED_STATUSES.has(d.delivery_status))
      const deliveryStatus = primaryDelivery?.delivery_status ?? "sin_entrega"
      const deadlineDate = sale.delivery_end_date ?? primaryDelivery?.estimated_delivery_date ?? null
      const daysUntilDeadline = diffDays(deadlineDate, referenceDate)

      const shortageProducts: string[] = []
      if (!allDelivered) {
        for (const item of items) {
          const pRow = item.product_id ? productMap.get(item.product_id) : undefined
          if (pRow && pRow.netShortage > 0 && !shortageProducts.includes(pRow.code)) {
            shortageProducts.push(pRow.code)
          }
        }
      }

      let queue: DispatchQueueKind = "on_track"
      if (allDelivered) {
        queue = "pending_signed_guide"
      } else if (daysUntilDeadline !== null && daysUntilDeadline < 0) {
        queue = "overdue"
      } else if (daysUntilDeadline === 0) {
        queue = "due_today"
      } else if (!hasDeliveryRecord) {
        queue = "no_delivery"
      } else if (daysUntilDeadline !== null && daysUntilDeadline <= 5) {
        queue = "due_soon"
      }

      return {
        saleId: sale.id,
        saleNumber: sale.sale_number ?? null,
        entityName: sale.entity_name,
        saleDate: sale.sale_date ?? null,
        deadlineDate,
        daysUntilDeadline,
        deliveryStatus,
        hasDeliveryRecord,
        trackingNumber: primaryDelivery?.tracking_number ?? null,
        warehouseManager: sale.warehouse_manager ?? null,
        finalDestination: sale.final_destination ?? null,
        hasStockShortage: shortageProducts.length > 0,
        shortageProducts,
        queue,
      }
    })
    .sort((a, b) => {
      const queueOrder: Record<DispatchQueueKind, number> = {
        overdue: 0,
        due_today: 1,
        due_soon: 2,
        no_delivery: 3,
        pending_signed_guide: 4,
        on_track: 5,
      }
      return (
        queueOrder[a.queue] - queueOrder[b.queue] ||
        (a.daysUntilDeadline ?? 9999) - (b.daysUntilDeadline ?? 9999)
      )
    })

  const totalPhysicalUnits = availabilityRows.reduce((s, r) => s + r.physicalStock, 0)
  const totalReservedUnits = availabilityRows.reduce((s, r) => s + r.reservedStock, 0)
  const totalAvailableUnits = availabilityRows.reduce((s, r) => s + r.availableToPromise, 0)
  const totalPendingLotUnits = availabilityRows.reduce((s, r) => s + r.pendingLotStock, 0)
  const criticalShortageSkus = availabilityRows.filter((r) => r.riskLevel === "critical_shortage").length
  const totalShortageUnits = availabilityRows.reduce((s, r) => s + r.netShortage, 0)
  const lowAvailableSkus = availabilityRows.filter((r) => r.riskLevel === "low_available").length
  const estimatedRestockBudget = round2(purchasePlan.reduce((s, r) => s + r.estimatedRestockCost, 0))

  return {
    products: availabilityRows,
    productMap,
    purchasePlan,
    suppliers,
    dispatches,
    kpis: {
      totalActiveSkus: availabilityRows.length,
      totalPhysicalUnits,
      totalReservedUnits,
      totalAvailableUnits,
      totalPendingLotUnits,
      criticalShortageSkus,
      totalShortageUnits,
      lowAvailableSkus,
      recommendedPurchaseSkus: purchasePlan.length,
      estimatedRestockBudget,
      activeSuppliersCount: suppliers.filter((s) => !s.isUnnamed).length,
      totalPurchaseSpend: round2(totalPurchaseSpend),
      overdueDispatchesCount: dispatches.filter((d) => d.queue === "overdue").length,
      dueTodayDispatchesCount: dispatches.filter((d) => d.queue === "due_today").length,
      noDeliveryDispatchesCount: dispatches.filter((d) => d.queue === "no_delivery").length,
      pendingSignedGuideCount: dispatches.filter((d) => d.queue === "pending_signed_guide").length,
      shortageAtRiskOrdersCount: dispatches.filter((d) => d.hasStockShortage).length,
      onTimeDeliveryRatePct:
        measuredDeliveriesCount > 0 ? round2((onTimeDeliveriesCount / measuredDeliveriesCount) * 100) : null,
      measuredDeliveriesCount,
    },
  }
}

export function evaluateSaleStockRisk(
  cartItems: Array<{ product_id: string; product_code?: string; product_name?: string; quantity: number }>,
  availabilityMap: Map<string, ProductAvailabilityRow>,
): SaleStockRiskReport {
  const grouped = new Map<string, { code: string; name: string; qty: number }>()
  for (const item of cartItems) {
    if (!item.product_id) continue
    const qty = pos(item.quantity)
    if (qty <= 0) continue
    const existing = grouped.get(item.product_id)
    if (existing) {
      existing.qty += qty
    } else {
      grouped.set(item.product_id, {
        code: item.product_code || "",
        name: item.product_name || "Producto",
        qty,
      })
    }
  }

  const items: SaleStockRiskItem[] = []
  let criticalCount = 0
  let warningCount = 0

  for (const [productId, entry] of grouped.entries()) {
    const avail = availabilityMap.get(productId)
    if (!avail) continue

    const deficit = Math.max(0, entry.qty - avail.availableToPromise)
    const remainingAfterSale = avail.availableToPromise - entry.qty

    let status: SaleStockRiskItem["status"] = "ok"
    if (deficit > 0) {
      status = "insufficient"
      criticalCount += 1
    } else if (avail.minimumStock > 0 && remainingAfterSale <= avail.minimumStock) {
      status = "tight"
      warningCount += 1
    }

    items.push({
      productId,
      productCode: avail.code || entry.code,
      productName: avail.name || entry.name,
      requestedQty: entry.qty,
      physicalStock: avail.physicalStock,
      reservedStock: avail.reservedStock,
      availableToPromise: avail.availableToPromise,
      deficit,
      status,
      suggestedSupplier: avail.lastSupplier,
      lastPurchasePrice: avail.lastPurchasePrice,
    })
  }

  return {
    hasRisk: criticalCount > 0 || warningCount > 0,
    criticalCount,
    warningCount,
    items,
  }
}

export function buildPurchasePlanExportRows(
  plan: ProductAvailabilityRow[],
): Record<string, string | number>[] {
  return plan.map((r) => ({
    Código: r.code,
    Producto: r.name,
    Marca: r.brandName || "",
    Categoría: r.categoryName || "",
    "Stock Físico": r.physicalStock,
    "Reservado Pedidos": r.reservedStock,
    "Lotes Pendientes": r.pendingLotStock,
    "Disponible Prometible": r.availableToPromise,
    "Stock Mínimo": r.minimumStock,
    "Déficit Comprometido": r.netShortage,
    "Compra Sugerida": r.recommendedPurchaseQty,
    "Último Proveedor": r.lastSupplier || "",
    "Último Costo (S/)": r.lastPurchasePrice ?? r.catalogCost ?? "",
    "Inversión Estimada (S/)": r.estimatedRestockCost,
    Prioridad: r.riskLevel === "critical_shortage" ? "Crítica (Faltante)" : "Reposición (Mínimo)",
  }))
}
