import { supabase } from "@/lib/supabase"
import { getDeliveryStatusLabel, getSaleStatusLabel } from "@/lib/role-capabilities"
import { evaluateOperationLifecycle, type OperationLifecycleEvaluation } from "@/lib/operation-lifecycle"
import {
  computeOperationProfitability,
  DEFAULT_FINANCIAL_ASSUMPTIONS,
  type OperationProfitability,
  type ProductCostReference,
} from "@/lib/profitability"

export interface GlobalSearchResults {
  sales: Array<{
    id: string
    sale_number: string | null
    entity_name: string
    entity_ruc: string
    ocam: string | null
    exp_siaf: string | null
    quotation_code: string | null
    sale_status: string | null
    total_sale: number | null
    sale_date: string | null
  }>
  quotations: Array<{
    id: string
    quotation_number: string | null
    entity_name: string
    entity_ruc: string
    status: string | null
    quotation_date: string | null
    valid_until: string | null
  }>
  documents: Array<{
    id: string
    document_number: string
    title: string
    status: string | null
    created_at: string | null
  }>
  deliveries: Array<{
    id: string
    sale_id: string
    tracking_number: string | null
    delivery_status: string
    estimated_delivery_date: string | null
    sales: {
      id: string
      company_id: string
      sale_number: string | null
      entity_name: string
      entity_ruc: string
    } | null
  }>
  serials: Array<{
    id: string
    serial_number: string
    product_code: string
    product_name: string
    status: string | null
    sale_id: string | null
  }>
}

export interface TimelineEntry {
  id: string
  type: "quotation" | "sale" | "delivery" | "voucher" | "collection"
  date: string | null
  title: string
  detail: string
  statusLabel?: string
}

export interface OperationDossier {
  sale: {
    id: string
    sale_number: string | null
    sale_date: string | null
    entity_name: string
    entity_ruc: string
    entity_executing_unit: string | null
    ocam: string | null
    exp_siaf: string | null
    physical_order: string | null
    quotation_code: string | null
    sale_status: string | null
    total_sale: number | null
    total_items: number | null
    final_destination: string | null
    delivery_start_date: string | null
    delivery_end_date: string | null
    warehouse_manager: string | null
    observations: string | null
    owner_name: string | null
    entity_id?: string | null
    client_type?: string | null
    warranty_number?: string | null
    linked_warranty_number?: string | null
  }
  quotation: {
    id: string
    quotation_number: string | null
    status: string | null
    quotation_date: string | null
    valid_until: string | null
  } | null
  items: Array<{
    id: string
    product_id?: string | null
    product_code: string
    product_name: string
    product_brand: string | null
    quantity: number
    unit_price_with_tax: number
    total_amount: number
  }>
  deliveries: Array<{
    id: string
    delivery_status: string
    tracking_number: string | null
    estimated_delivery_date: string | null
    actual_delivery_date: string | null
    notes: string | null
    created_at: string | null
  }>
  collections: Array<{
    id: string
    collection_status: string
    days_in_current_status: number | null
    payment_deadline_days: number | null
    last_collection_action_date: string | null
    status_start_date: string
  }>
  vouchers: Array<{
    id: string
    file_name: string
    status: string
    admin_confirmed: boolean
    accounting_confirmed: boolean
    uploaded_at: string | null
  }>
  serials: Array<{
    id: string
    serial_number: string
    product_code: string
    status: string | null
  }>
  timeline: TimelineEntry[]
  nextAction: string
  attachmentsCount?: number
  lifecycle?: OperationLifecycleEvaluation
  profitability?: OperationProfitability
}

export const EMPTY_SEARCH_RESULTS: GlobalSearchResults = {
  sales: [],
  quotations: [],
  documents: [],
  deliveries: [],
  serials: [],
}

export function sanitizeSearchTerm(raw: string): string {
  return raw
    .replace(/[%_,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
}

function unwrap<T>(result: PromiseSettledResult<{ data: T[] | null; error: any }>): T[] {
  if (result.status !== "fulfilled" || result.value.error || !result.value.data) return []
  return result.value.data
}

export async function searchGlobalOperations(
  rawTerm: string,
  companyId?: string | null,
  signal?: AbortSignal,
): Promise<GlobalSearchResults> {
  const term = sanitizeSearchTerm(rawTerm)
  if (term.length < 2) return EMPTY_SEARCH_RESULTS

  const pattern = `%${term}%`

  let salesQuery = supabase
    .from("sales")
    .select("id, sale_number, entity_name, entity_ruc, ocam, exp_siaf, quotation_code, sale_status, total_sale, sale_date")
    .or(
      `sale_number.ilike.${pattern},entity_name.ilike.${pattern},entity_ruc.ilike.${pattern},ocam.ilike.${pattern},exp_siaf.ilike.${pattern},quotation_code.ilike.${pattern}`,
    )
    .order("sale_date", { ascending: false })
    .limit(6)
  if (companyId) salesQuery = salesQuery.eq("company_id", companyId)
  if (signal) salesQuery = salesQuery.abortSignal(signal)

  let quotationsQuery = supabase
    .from("quotations")
    .select("id, quotation_number, entity_name, entity_ruc, status, quotation_date, valid_until")
    .or(`quotation_number.ilike.${pattern},entity_name.ilike.${pattern},entity_ruc.ilike.${pattern}`)
    .order("quotation_date", { ascending: false })
    .limit(6)
  if (companyId) quotationsQuery = quotationsQuery.eq("company_id", companyId)
  if (signal) quotationsQuery = quotationsQuery.abortSignal(signal)

  let documentsQuery = supabase
    .from("documents")
    .select("id, document_number, title, status, created_at")
    .or(`document_number.ilike.${pattern},title.ilike.${pattern}`)
    .order("created_at", { ascending: false })
    .limit(6)
  if (companyId) documentsQuery = documentsQuery.eq("company_id", companyId)
  if (signal) documentsQuery = documentsQuery.abortSignal(signal)

  let deliveriesQuery = supabase
    .from("deliveries")
    .select(
      "id, sale_id, tracking_number, delivery_status, estimated_delivery_date, sales!inner(id, company_id, sale_number, entity_name, entity_ruc)",
    )
    .ilike("tracking_number", pattern)
    .order("created_at", { ascending: false })
    .limit(6)
  if (companyId) deliveriesQuery = deliveriesQuery.eq("sales.company_id", companyId)
  if (signal) deliveriesQuery = deliveriesQuery.abortSignal(signal)

  let serialsQuery = supabase
    .from("product_serials")
    .select("id, serial_number, product_code, product_name, status, sale_id")
    .or(`serial_number.ilike.${pattern},product_code.ilike.${pattern},product_name.ilike.${pattern}`)
    .order("created_at", { ascending: false })
    .limit(6)
  if (companyId) serialsQuery = serialsQuery.eq("company_id", companyId)
  if (signal) serialsQuery = serialsQuery.abortSignal(signal)

  const [salesRes, quotationsRes, documentsRes, deliveriesRes, serialsRes] =
    await Promise.allSettled([
      salesQuery,
      quotationsQuery,
      documentsQuery,
      deliveriesQuery,
      serialsQuery,
    ])

  if (signal?.aborted) return EMPTY_SEARCH_RESULTS

  return {
    sales: unwrap(salesRes),
    quotations: unwrap(quotationsRes),
    documents: unwrap(documentsRes),
    deliveries: unwrap(deliveriesRes).map((row: any) => ({
      ...row,
      sales: Array.isArray(row.sales) ? row.sales[0] ?? null : row.sales ?? null,
    })),
    serials: unwrap(serialsRes),
  }
}

export function computeNextAction(dossier: Pick<OperationDossier, "sale" | "deliveries" | "vouchers" | "collections">): string {
  const status = (dossier.sale.sale_status || "").toLowerCase()
  if (status === "cancelled" || status === "rejected") {
    return "Operación cerrada como cancelada o rechazada. No requiere acciones pendientes."
  }

  if (dossier.deliveries.length === 0) {
    return "Registrar la entrega o guía en el tablero Kanban para iniciar el despacho."
  }

  const hasSignedGuide = dossier.deliveries.some((d) => d.delivery_status === "signed_guide")
  if (!hasSignedGuide) {
    const active = dossier.deliveries.find((d) => d.delivery_status !== "cancelled")
    if (active) {
      return `Avanzar entrega (${getDeliveryStatusLabel(active.delivery_status)}) hasta adjuntar guía firmada.`
    }
  }

  const pendingVoucher = dossier.vouchers.find((v) => !v.admin_confirmed || !v.accounting_confirmed)
  if (pendingVoucher) {
    const missing: string[] = []
    if (!pendingVoucher.admin_confirmed) missing.push("Administración")
    if (!pendingVoucher.accounting_confirmed) missing.push("Contabilidad")
    return `Falta confirmación de comprobante (${pendingVoucher.file_name}) por: ${missing.join(" y ")}.`
  }

  if (dossier.vouchers.length === 0) {
    return "Cargar comprobante o factura vinculada a esta venta."
  }

  const openCollection = dossier.collections.find(
    (c) => !["paid", "pagado", "closed", "cancelled"].includes((c.collection_status || "").toLowerCase()),
  )
  if (openCollection) {
    const days = openCollection.days_in_current_status ?? 0
    return `Dar seguimiento a cobranza (estado: ${openCollection.collection_status}, ${days} días en el estado actual).`
  }

  if (hasSignedGuide && dossier.collections.length === 0) {
    return "Verificar seguimiento en Cobranzas para la guía firmada."
  }

  return "Operación completa: guía firmada, comprobante confirmado y cobranza al día."
}

export async function readOperationDossier(
  saleId: string,
  signal?: AbortSignal,
): Promise<OperationDossier> {
  let saleQuery = supabase
    .from("sales")
    .select(
      `id, company_id, sale_number, sale_date, entity_id, entity_name, entity_ruc, entity_executing_unit,
       ocam, exp_siaf, physical_order, quotation_code, sale_status, total_sale,
       final_destination, delivery_start_date, delivery_end_date, warehouse_manager, observations,
       warranty_number, linked_warranty_number,
       profiles!sales_created_by_fkey(full_name)`,
    )
    .eq("id", saleId)
  if (signal) saleQuery = saleQuery.abortSignal(signal)

  const { data: saleRow, error: saleError } = await saleQuery.single()
  if (saleError || !saleRow) {
    throw new Error(saleError?.message || "No se encontró la venta solicitada")
  }

  let itemsQuery = supabase
    .from("sale_items")
    .select("id, product_id, product_code, product_name, product_brand, quantity, unit_price_with_tax, total_amount")
    .eq("sale_id", saleId)
    .order("product_name")
  if (signal) itemsQuery = itemsQuery.abortSignal(signal)

  let deliveriesQuery = supabase
    .from("deliveries")
    .select("id, delivery_status, tracking_number, estimated_delivery_date, actual_delivery_date, notes, created_at")
    .eq("sale_id", saleId)
    .order("created_at", { ascending: true })
  if (signal) deliveriesQuery = deliveriesQuery.abortSignal(signal)

  let collectionsQuery = supabase
    .from("collection_tracking")
    .select("id, collection_status, days_in_current_status, payment_deadline_days, last_collection_action_date, status_start_date")
    .eq("sale_id", saleId)
    .order("status_start_date", { ascending: true })
  if (signal) collectionsQuery = collectionsQuery.abortSignal(signal)

  let vouchersQuery = supabase
    .from("payment_vouchers")
    .select("id, file_name, status, admin_confirmed, accounting_confirmed, uploaded_at")
    .eq("sale_id", saleId)
    .order("uploaded_at", { ascending: true })
  if (signal) vouchersQuery = vouchersQuery.abortSignal(signal)

  let serialsQuery = supabase
    .from("product_serials")
    .select("id, serial_number, product_code, status")
    .eq("sale_id", saleId)
    .order("serial_number")
    .limit(50)
  if (signal) serialsQuery = serialsQuery.abortSignal(signal)

  const quotationPromise = saleRow.quotation_code
    ? (() => {
        let q = supabase
          .from("quotations")
          .select("id, quotation_number, status, quotation_date, valid_until, commission_percentage, commission_amount, commission_base_amount, route_distance_km")
          .eq("company_id", saleRow.company_id)
          .eq("quotation_number", saleRow.quotation_code)
          .limit(1)
        if (signal) q = q.abortSignal(signal)
        return q
      })()
    : Promise.resolve({ data: [], error: null })

  const entityPromise = (saleRow as any).entity_id
    ? (() => {
        let q = supabase
          .from("sales_entities")
          .select("id, client_type")
          .eq("id", (saleRow as any).entity_id)
          .limit(1)
        if (signal) q = q.abortSignal(signal)
        return q
      })()
    : Promise.resolve({ data: [], error: null })

  const [itemsRes, deliveriesRes, collectionsRes, vouchersRes, serialsRes, quotationRes, entityRes] =
    await Promise.allSettled([
      itemsQuery,
      deliveriesQuery,
      collectionsQuery,
      vouchersQuery,
      serialsQuery,
      quotationPromise,
      entityPromise,
    ])

  const ownerProfile = Array.isArray((saleRow as any).profiles)
    ? (saleRow as any).profiles[0]
    : (saleRow as any).profiles

  const items = unwrap(itemsRes)
  const deliveries = unwrap(deliveriesRes)
  const collections = unwrap(collectionsRes)
  const vouchers = unwrap(vouchersRes)
  const serials = unwrap(serialsRes)
  const quotation = unwrap(quotationRes)[0] ?? null
  const entityRow = unwrap(entityRes)[0] ?? null

  let attachmentsCount = 0
  if (deliveries.length > 0) {
    try {
      const deliveryIds = deliveries.map((d: any) => d.id)
      let attQuery = supabase
        .from("delivery_attachments")
        .select("id, delivery_id")
        .in("delivery_id", deliveryIds)
      if (signal) attQuery = attQuery.abortSignal(signal)
      const { data: attData, error: attError } = await attQuery
      if (!attError && Array.isArray(attData)) {
        attachmentsCount = attData.length
      }
    } catch {
      attachmentsCount = 0
    }
  }

  // Costos y datos de cotización para calcular rentabilidad real vs cotizada en el expediente
  const productIds = Array.from(
    new Set(items.map((i: any) => i.product_id).filter(Boolean) as string[]),
  )
  const [productsRes, entryMovRes, quoteItemsRes] = await Promise.allSettled([
    productIds.length > 0
      ? (() => {
          let q = supabase.from("products").select("id, code, cost_price").eq("company_id", saleRow.company_id).in("id", productIds)
          if (signal) q = q.abortSignal(signal)
          return q
        })()
      : Promise.resolve({ data: [], error: null }),
    productIds.length > 0
      ? (() => {
          let q = supabase
            .from("inventory_movements")
            .select("product_id, entry_price, unit_cost, movement_date, created_at")
            .eq("company_id", saleRow.company_id)
              .eq("movement_type", "entrada")
            .in("product_id", productIds)
            .order("movement_date", { ascending: false })
            .order("created_at", { ascending: false })
            .limit(50)
          if (signal) q = q.abortSignal(signal)
          return q
        })()
      : Promise.resolve({ data: [], error: null }),
    quotation?.id
      ? (() => {
          let q = supabase
            .from("quotation_items")
            .select("id, quotation_id, product_id, product_code, quantity, platform_total, offer_total_with_tax, supplier_unit_price_with_tax, supplier_total")
            .eq("quotation_id", quotation.id)
          if (signal) q = q.abortSignal(signal)
          return q
        })()
      : Promise.resolve({ data: [], error: null }),
  ])

  const costMap = new Map<string, ProductCostReference>()
  const costByCode = new Map<string, ProductCostReference>()
  for (const p of unwrap(productsRes)) {
    const cost = typeof (p as any).cost_price === "number" && (p as any).cost_price > 0 ? (p as any).cost_price : null
    const ref: ProductCostReference = {
      productId: (p as any).id,
      code: (p as any).code ?? null,
      catalogCost: cost,
      latestEntryCost: null,
    }
    costMap.set(ref.productId, ref)
    if (ref.code) costByCode.set(ref.code.trim().toUpperCase(), ref)
  }
  for (const mov of unwrap(entryMovRes)) {
    const pid = (mov as any).product_id
    if (!pid) continue
    const ePrice = typeof (mov as any).entry_price === "number" && (mov as any).entry_price > 0 ? (mov as any).entry_price : 0
    const uCost = typeof (mov as any).unit_cost === "number" && (mov as any).unit_cost > 0 ? (mov as any).unit_cost : 0
    const unit = ePrice > 0 ? ePrice : uCost
    if (unit <= 0) continue
    const existing = costMap.get(pid)
    if (!existing) {
      costMap.set(pid, { productId: pid, code: null, catalogCost: null, latestEntryCost: unit })
    } else if (existing.latestEntryCost === null) {
      existing.latestEntryCost = unit
    }
  }
  const qItems = unwrap(quoteItemsRes)

  const sale: OperationDossier["sale"] = {
    id: saleRow.id,
    sale_number: saleRow.sale_number,
    sale_date: saleRow.sale_date,
    entity_id: (saleRow as any).entity_id ?? null,
    client_type: (entityRow as any)?.client_type ?? null,
    entity_name: saleRow.entity_name,
    entity_ruc: saleRow.entity_ruc,
    entity_executing_unit: saleRow.entity_executing_unit,
    ocam: saleRow.ocam,
    exp_siaf: saleRow.exp_siaf,
    physical_order: saleRow.physical_order,
    quotation_code: saleRow.quotation_code,
    sale_status: saleRow.sale_status,
    total_sale: saleRow.total_sale,
    total_items: items.length,
    final_destination: saleRow.final_destination,
    delivery_start_date: saleRow.delivery_start_date,
    delivery_end_date: saleRow.delivery_end_date,
    warehouse_manager: saleRow.warehouse_manager,
    observations: saleRow.observations,
    warranty_number: (saleRow as any).warranty_number ?? null,
    linked_warranty_number: (saleRow as any).linked_warranty_number ?? null,
    owner_name: ownerProfile?.full_name ?? null,
  }

  const timeline: TimelineEntry[] = []

  if (quotation) {
    timeline.push({
      id: `q-${quotation.id}`,
      type: "quotation",
      date: quotation.quotation_date,
      title: `Cotización ${quotation.quotation_number ?? ""}`.trim(),
      detail: quotation.valid_until ? `Válida hasta ${quotation.valid_until}` : "Registrada",
      statusLabel: quotation.status ?? undefined,
    })
  }

  timeline.push({
    id: `s-${sale.id}`,
    type: "sale",
    date: sale.sale_date,
    title: `Venta ${sale.sale_number ?? `#${sale.id.slice(0, 8)}`}`,
    detail: `Total S/ ${(sale.total_sale ?? 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}`,
    statusLabel: getSaleStatusLabel(sale.sale_status),
  })

  for (const d of deliveries) {
    timeline.push({
      id: `d-${d.id}`,
      type: "delivery",
      date: d.actual_delivery_date ?? d.estimated_delivery_date ?? d.created_at,
      title: d.tracking_number ? `Entrega · Guía ${d.tracking_number}` : "Entrega registrada",
      detail: d.notes || "Seguimiento logístico",
      statusLabel: getDeliveryStatusLabel(d.delivery_status),
    })
  }

  for (const v of vouchers) {
    const confirmations = [
      v.admin_confirmed ? "Admin ✓" : "Admin pendiente",
      v.accounting_confirmed ? "Contab. ✓" : "Contab. pendiente",
    ].join(" · ")
    timeline.push({
      id: `v-${v.id}`,
      type: "voucher",
      date: v.uploaded_at,
      title: `Comprobante · ${v.file_name}`,
      detail: confirmations,
      statusLabel: v.status,
    })
  }

  for (const c of collections) {
    timeline.push({
      id: `c-${c.id}`,
      type: "collection",
      date: c.last_collection_action_date ?? c.status_start_date,
      title: "Seguimiento de Cobranza",
      detail:
        c.days_in_current_status !== null
          ? `${c.days_in_current_status} días en estado actual`
          : "Registrado en cartera",
      statusLabel: c.collection_status,
    })
  }

  timeline.sort((a, b) => {
    const ta = a.date ? Date.parse(a.date) : 0
    const tb = b.date ? Date.parse(b.date) : 0
    return (Number.isNaN(ta) ? 0 : ta) - (Number.isNaN(tb) ? 0 : tb)
  })

  const nextAction = computeNextAction({ sale, deliveries, vouchers, collections })
  const lifecycle = evaluateOperationLifecycle({
    sale,
    deliveries,
    vouchers,
    collections,
    attachmentsCount,
  })
  const profitability = computeOperationProfitability(
    {
      sale,
      items,
      quotation: quotation
        ? {
            id: quotation.id,
            quotation_number: quotation.quotation_number,
            commission_percentage: (quotation as any).commission_percentage ?? null,
            commission_amount: (quotation as any).commission_amount ?? null,
            commission_base_amount: (quotation as any).commission_base_amount ?? null,
            route_distance_km: (quotation as any).route_distance_km ?? null,
            items: qItems,
          }
        : null,
      deliveries,
      vouchers,
      collections,
      costMap,
      costByCode,
      attachmentsCount,
    },
    DEFAULT_FINANCIAL_ASSUMPTIONS,
  )

  return {
    sale,
    quotation,
    items,
    deliveries,
    collections,
    vouchers,
    serials,
    timeline,
    nextAction,
    attachmentsCount,
    lifecycle,
    profitability,
  }
}
