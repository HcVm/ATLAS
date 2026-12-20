import { supabase } from "@/lib/supabase"
import { restrictedRows, fetchChunks, readRows, groupByKey } from "@/lib/list-reads"
import type {
  ComputeProfitabilityInput,
  ProductCostReference,
  ProfitabilityCollectionInput,
  ProfitabilityDeliveryInput,
  ProfitabilityItemInput,
  ProfitabilityQuotationInput,
  ProfitabilityVoucherInput,
} from "@/lib/profitability"

export interface FinanceDataset {
  records: ComputeProfitabilityInput[]
  salesCount: number
  costCatalogCount: number
  entryCostCount: number
  quotationsMatched: number
}

const ID_CHUNK_SIZE = 150
const CODE_CHUNK_SIZE = 100

function positive(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0
  return value
}

export async function readFinanceDataset(
  companyId: string,
  year: string | "all",
  signal?: AbortSignal,
): Promise<FinanceDataset & { restrictedSources?: string[] }> {
  const restrictedSources: string[] = []
  if (!companyId) {
    return { records: [], salesCount: 0, costCatalogCount: 0, entryCostCount: 0, quotationsMatched: 0 }
  }

  const sales = await readRows<any>((from, to) => {
    let q = supabase
      .from("sales")
      .select(
        `id, sale_number, sale_date, entity_id, entity_name, entity_ruc,
         ocam, exp_siaf, quotation_code, sale_status, total_sale, payment_method,
         created_by, product_id, product_code, product_name, quantity, unit_price_with_tax,
         profiles!sales_created_by_fkey(full_name)`,
      )
      .eq("company_id", companyId)
      .order("sale_date", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to)

    if (year !== "all" && /^\d{4}$/.test(year)) {
      q = q.gte("sale_date", `${year}-01-01`).lte("sale_date", `${year}-12-31`)
    }
    if (signal) q = q.abortSignal(signal)
    return q
  })

  if (signal?.aborted || sales.length === 0) {
    return { records: [], salesCount: 0, costCatalogCount: 0, entryCostCount: 0, quotationsMatched: 0 }
  }

  const saleIds = sales.map((s) => s.id as string)
  const quotationCodes = Array.from(
    new Set(
      sales
        .map((s) => (typeof s.quotation_code === "string" ? s.quotation_code.trim() : ""))
        .filter((c) => c.length > 0),
    ),
  )

  const [saleItems, deliveries, vouchers, collections, entities, quotations, products] = await Promise.all([
    fetchChunks<any, string>(saleIds, ID_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("sale_items")
        .select("id, sale_id, product_id, product_code, product_name, quantity, unit_price_with_tax, total_amount")
        .in("sale_id", chunk)
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Detalle de ventas")),
    fetchChunks<any, string>(saleIds, ID_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("deliveries")
        .select("id, sale_id, delivery_status, tracking_number, actual_delivery_date")
        .in("sale_id", chunk)
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Entregas")),
    fetchChunks<any, string>(saleIds, ID_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("payment_vouchers")
        .select("id, sale_id, file_name, status, admin_confirmed, accounting_confirmed")
        .in("sale_id", chunk)
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Comprobantes")),
    fetchChunks<any, string>(saleIds, ID_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("collection_tracking")
        .select("id, sale_id, delivery_id, collection_status, days_in_current_status, payment_deadline_days, status_start_date")
        .in("sale_id", chunk)
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Cobranzas")),
    readRows<any>((from, to) => {
      let q = supabase
        .from("sales_entities")
        .select("id, client_type")
        .eq("company_id", companyId)
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Entidades")),
    fetchChunks<any, string>(quotationCodes, CODE_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("quotations")
        .select("id, quotation_number, status, commission_percentage, commission_amount, commission_base_amount, route_distance_km")
        .eq("company_id", companyId)
        .in("quotation_number", chunk)
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Cotizaciones")),
    readRows<any>((from, to) => {
      let q = supabase
        .from("products")
        .select("id, code, name, cost_price, sale_price, current_stock")
        .eq("company_id", companyId)
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Productos")),
  ])

  if (signal?.aborted) {
    return { records: [], salesCount: 0, costCatalogCount: 0, entryCostCount: 0, quotationsMatched: 0 }
  }

  const quotationIds = quotations.map((q) => q.id as string)
  const productIds = Array.from(
    new Set<string>([
      ...saleItems.map((i) => i.product_id).filter(Boolean),
      ...sales.map((s) => s.product_id).filter(Boolean),
    ]),
  )

  const [quotationItems, entryMovements] = await Promise.all([
    fetchChunks<any, string>(quotationIds, ID_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("quotation_items")
        .select("id, quotation_id, product_id, product_code, quantity, platform_total, offer_total_with_tax, supplier_unit_price_with_tax, supplier_total")
        .in("quotation_id", chunk)
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Detalle de cotizaciones")),
    fetchChunks<any, string>(productIds, ID_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("inventory_movements")
        .select("id, product_id, movement_type, entry_price, unit_cost, quantity, movement_date, created_at")
        .eq("company_id", companyId)
        .eq("movement_type", "entrada")
        .in("product_id", chunk)
        .order("movement_date", { ascending: false })
        .order("created_at", { ascending: false })
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Movimientos")),
  ])

  // Construir referencia unificada de costos por product_id y por code
  const costMap = new Map<string, ProductCostReference>()
  const costByCode = new Map<string, ProductCostReference>()

  for (const p of products) {
    const ref: ProductCostReference = {
      productId: p.id,
      code: p.code ?? null,
      catalogCost: positive(p.cost_price) > 0 ? Number(p.cost_price) : null,
      latestEntryCost: null,
    }
    costMap.set(p.id, ref)
    if (p.code) {
      costByCode.set(String(p.code).trim().toUpperCase(), ref)
    }
  }

  let entryCostCount = 0
  for (const mov of entryMovements) {
    if (!mov.product_id) continue
    const unitEntry = positive(mov.entry_price) > 0 ? Number(mov.entry_price) : positive(mov.unit_cost) > 0 ? Number(mov.unit_cost) : 0
    if (unitEntry <= 0) continue

    const existing = costMap.get(mov.product_id)
    if (!existing) {
      costMap.set(mov.product_id, {
        productId: mov.product_id,
        code: null,
        catalogCost: null,
        latestEntryCost: unitEntry,
      })
      entryCostCount += 1
    } else if (existing.latestEntryCost === null) {
      // Ya viene ordenado de más reciente a más antiguo
      existing.latestEntryCost = unitEntry
      entryCostCount += 1
    }
  }

  const itemsBySale = groupByKey(saleItems, (i) => i.sale_id as string)
  const deliveriesBySale = groupByKey(deliveries, (d) => d.sale_id as string)
  const vouchersBySale = groupByKey(vouchers, (v) => v.sale_id as string)
  const collectionsBySale = groupByKey(collections, (c) => c.sale_id as string)
  const entityTypeById = new Map<string, string | null>()
  for (const e of entities) {
    entityTypeById.set(e.id, e.client_type ?? null)
  }

  const qItemsByQuotation = groupByKey(quotationItems, (qi) => qi.quotation_id as string)
  const quotationByCode = new Map<string, ProfitabilityQuotationInput>()
  for (const q of quotations) {
    if (!q.quotation_number) continue
    quotationByCode.set(String(q.quotation_number).trim(), {
      id: q.id,
      quotation_number: q.quotation_number,
      commission_percentage: q.commission_percentage ?? null,
      commission_amount: q.commission_amount ?? null,
      commission_base_amount: q.commission_base_amount ?? null,
      route_distance_km: q.route_distance_km ?? null,
      items: qItemsByQuotation.get(q.id) ?? [],
    })
  }

  const records: ComputeProfitabilityInput[] = sales.map((s) => {
    const ownerProfile = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles
    const rawItems = itemsBySale.get(s.id) ?? []

    // Respaldo para ventas antiguas single-product sin filas en sale_items
    const mappedItems: ProfitabilityItemInput[] =
      rawItems.length > 0
        ? rawItems.map((i) => ({
            product_id: i.product_id ?? null,
            product_code: i.product_code ?? null,
            product_name: i.product_name ?? null,
            quantity: Number(i.quantity ?? 0),
            unit_price_with_tax: i.unit_price_with_tax ?? null,
            total_amount: i.total_amount ?? null,
          }))
        : positive(s.quantity) > 0 || s.product_id || s.product_code
          ? [
              {
                product_id: s.product_id ?? null,
                product_code: s.product_code ?? null,
                product_name: s.product_name ?? null,
                quantity: positive(s.quantity) > 0 ? Number(s.quantity) : 1,
                unit_price_with_tax: s.unit_price_with_tax ?? null,
                total_amount: s.total_sale ?? null,
              },
            ]
          : []

    const qCode = typeof s.quotation_code === "string" ? s.quotation_code.trim() : ""
    const quotation = qCode ? quotationByCode.get(qCode) ?? null : null

    return {
      sale: {
        id: s.id,
        sale_number: s.sale_number ?? null,
        sale_date: s.sale_date ?? null,
        entity_id: s.entity_id ?? null,
        entity_name: s.entity_name,
        entity_ruc: s.entity_ruc,
        client_type: s.entity_id ? entityTypeById.get(s.entity_id) ?? null : null,
        ocam: s.ocam ?? null,
        exp_siaf: s.exp_siaf ?? null,
        quotation_code: s.quotation_code ?? null,
        sale_status: s.sale_status ?? null,
        total_sale: s.total_sale ?? null,
        payment_method: s.payment_method ?? null,
        owner_name: ownerProfile?.full_name ?? null,
      },
      items: mappedItems,
      quotation,
      deliveries: (deliveriesBySale.get(s.id) ?? []) as ProfitabilityDeliveryInput[],
      vouchers: (vouchersBySale.get(s.id) ?? []) as ProfitabilityVoucherInput[],
      collections: (collectionsBySale.get(s.id) ?? []) as ProfitabilityCollectionInput[],
      costMap,
      costByCode,
    }
  })

  return {
    restrictedSources,
    records,
    salesCount: sales.length,
    costCatalogCount: products.filter((p) => positive(p.cost_price) > 0).length,
    entryCostCount,
    quotationsMatched: quotationByCode.size,
  }
}
