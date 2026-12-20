import { supabase } from "@/lib/supabase"
import { sanitizeSearchTerm } from "@/lib/global-search"
import { getDeliveryStatusLabel, getSaleStatusLabel } from "@/lib/role-capabilities"

export interface SerialTraceEvent {
  id: string
  type: "lot" | "ingress" | "sale" | "delivery" | "support"
  date: string | null
  title: string
  detail: string
  statusLabel?: string
}

export interface SerialTraceabilityRecord {
  serial: {
    id: string
    serial_number: string
    product_id: string | null
    product_code: string
    product_name: string
    lot_id: string | null
    sale_id: string | null
    status: string | null
    created_at: string | null
  }
  lot: {
    id: string
    lot_number: string
    quantity: number
    status: string | null
    generated_date: string | null
    ingress_date: string | null
    delivery_date: string | null
  } | null
  product: {
    id: string
    code: string
    name: string
    current_stock: number | null
  } | null
  sale: {
    id: string
    sale_number: string | null
    sale_date: string | null
    entity_name: string
    entity_ruc: string
    ocam: string | null
    exp_siaf: string | null
    sale_status: string | null
    total_sale: number | null
    warranty_number: string | null
    linked_warranty_number: string | null
  } | null
  deliveries: Array<{
    id: string
    delivery_status: string
    tracking_number: string | null
    actual_delivery_date: string | null
    estimated_delivery_date: string | null
    delivery_address: string | null
  }>
  supportTickets: Array<{
    id: string
    ticket_number: string
    title: string
    status: string | null
    priority: string | null
    created_at: string | null
  }>
  unavailable: string[]
  events: SerialTraceEvent[]
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function unwrapRow<T>(result: PromiseSettledResult<{ data: T | null; error: any }>): T | null {
  if (result.status !== "fulfilled" || result.value.error || !result.value.data) return null
  return result.value.data
}

function unwrapList<T>(result: PromiseSettledResult<{ data: T[] | null; error: any }>): T[] {
  if (result.status !== "fulfilled" || result.value.error || !result.value.data) return []
  return result.value.data
}

export async function readSerialTraceability(
  serialOrId: string,
  companyId?: string | null,
  signal?: AbortSignal,
): Promise<SerialTraceabilityRecord | null> {
  const raw = serialOrId.trim()
  if (!raw) return null

  const isUuid = UUID_REGEX.test(raw)
  let serialRow: SerialTraceabilityRecord["serial"] | null = null

  if (isUuid) {
    let q = supabase
      .from("product_serials")
      .select("id, serial_number, product_id, product_code, product_name, lot_id, sale_id, status, created_at")
      .eq("id", raw)
      .limit(1)
    if (companyId) q = q.eq("company_id", companyId)
    if (signal) q = q.abortSignal(signal)
    const { data, error } = await q
    if (error) throw error
    if (!data) throw new Error("Respuesta incompleta de series")
    if (data.length === 0) return null
    serialRow = data[0] as SerialTraceabilityRecord["serial"]
  } else {
    const clean = sanitizeSearchTerm(raw)

    let exactQuery = supabase
      .from("product_serials")
      .select("id, serial_number, product_id, product_code, product_name, lot_id, sale_id, status, created_at")
      .eq("serial_number", raw)
      .limit(1)
    if (companyId) exactQuery = exactQuery.eq("company_id", companyId)
    if (signal) exactQuery = exactQuery.abortSignal(signal)
    const { data: exactData, error: exactErr } = await exactQuery
    if (exactErr) throw exactErr
    if (!exactData) throw new Error("Respuesta incompleta de series")
    if (exactData && exactData.length > 0) {
      serialRow = exactData[0] as SerialTraceabilityRecord["serial"]
    } else {
      if (clean.length < 2) return null
      let fuzzyQuery = supabase
        .from("product_serials")
        .select("id, serial_number, product_id, product_code, product_name, lot_id, sale_id, status, created_at")
        .ilike("serial_number", `%${clean}%`)
        .order("created_at", { ascending: false })
        .limit(1)
      if (companyId) fuzzyQuery = fuzzyQuery.eq("company_id", companyId)
      if (signal) fuzzyQuery = fuzzyQuery.abortSignal(signal)
      const { data: fuzzyData, error: fuzzyErr } = await fuzzyQuery
      if (fuzzyErr) throw fuzzyErr
      if (!fuzzyData) throw new Error("Respuesta incompleta de series")
      if (fuzzyData.length === 0) return null
      serialRow = fuzzyData[0] as SerialTraceabilityRecord["serial"]
    }
  }

  const serialTerm = sanitizeSearchTerm(serialRow.serial_number)

  const lotPromise = serialRow.lot_id
    ? (() => {
        let q = supabase
          .from("product_lots")
          .select("id, lot_number, quantity, status, generated_date, ingress_date, delivery_date")
          .eq("id", serialRow.lot_id)
        if (companyId) q = q.eq("company_id", companyId)
        if (signal) q = q.abortSignal(signal)
        return q.maybeSingle()
      })()
    : Promise.resolve({ data: null, error: null })

  const productPromise = serialRow.product_id
    ? (() => {
        let q = supabase
          .from("products")
          .select("id, code, name, current_stock")
          .eq("id", serialRow.product_id)
        if (companyId) q = q.eq("company_id", companyId)
        if (signal) q = q.abortSignal(signal)
        return q.maybeSingle()
      })()
    : Promise.resolve({ data: null, error: null })

  const salePromise = serialRow.sale_id
    ? (() => {
        let q = supabase
          .from("sales")
          .select(
            "id, sale_number, sale_date, entity_name, entity_ruc, ocam, exp_siaf, sale_status, total_sale, warranty_number, linked_warranty_number",
          )
          .eq("id", serialRow.sale_id)
        if (companyId) q = q.eq("company_id", companyId)
        if (signal) q = q.abortSignal(signal)
        return q.maybeSingle()
      })()
    : Promise.resolve({ data: null, error: null })

  const deliveriesPromise = serialRow.sale_id
    ? (() => {
        let q = supabase
          .from("deliveries")
          .select("id, delivery_status, tracking_number, actual_delivery_date, estimated_delivery_date, delivery_address")
          .eq("sale_id", serialRow.sale_id)
          .order("created_at", { ascending: true })
        if (signal) q = q.abortSignal(signal)
        return q
      })()
    : Promise.resolve({ data: [], error: null })

  const ticketsPromise =
    serialTerm.length >= 2
      ? (() => {
          let q = supabase
            .from("support_tickets")
            .select("id, ticket_number, title, status, priority, created_at")
            .or(`title.ilike.%${serialTerm}%,description.ilike.%${serialTerm}%`)
            .order("created_at", { ascending: false })
            .limit(10)
          if (companyId) q = q.eq("company_id", companyId)
          if (signal) q = q.abortSignal(signal)
          return q
        })()
      : Promise.resolve({ data: [], error: null })

  const [lotRes, productRes, saleRes, deliveriesRes, ticketsRes] = await Promise.allSettled([
    lotPromise,
    productPromise,
    salePromise,
    deliveriesPromise,
    ticketsPromise,
  ])

  const unavailable = [lotRes, productRes, saleRes, deliveriesRes, ticketsRes].flatMap((result, i) =>
    result.status === "rejected" || result.value.error ? [["Lote", "Producto", "Venta", "Entregas", "Soporte"][i]] : [],
  )
  const lot = unwrapRow<NonNullable<SerialTraceabilityRecord["lot"]>>(lotRes)
  const product = unwrapRow<NonNullable<SerialTraceabilityRecord["product"]>>(productRes)
  const sale = unwrapRow<NonNullable<SerialTraceabilityRecord["sale"]>>(saleRes)
  const deliveries = unwrapList<SerialTraceabilityRecord["deliveries"][number]>(deliveriesRes)
  const supportTickets = unwrapList<SerialTraceabilityRecord["supportTickets"][number]>(ticketsRes)

  const events: SerialTraceEvent[] = []
  if (lot?.generated_date) {
    events.push({
      id: `lot-${lot.id}`,
      type: "lot",
      date: lot.generated_date,
      title: `Lote ${lot.lot_number} generado`,
      detail: `${lot.quantity} unidad(es) en lote`,
      statusLabel: lot.status ?? undefined,
    })
  }
  if (lot?.ingress_date) {
    events.push({
      id: `ing-${lot.id}`,
      type: "ingress",
      date: lot.ingress_date,
      title: "Ingreso a almacén",
      detail: `${serialRow.product_name} (${serialRow.product_code})`,
    })
  }
  if (sale) {
    events.push({
      id: `sale-${sale.id}`,
      type: "sale",
      date: sale.sale_date,
      title: `Asignada a ${sale.sale_number || "Venta"}`,
      detail: `${sale.entity_name} (RUC ${sale.entity_ruc})${sale.warranty_number ? ` · Garantía ${sale.warranty_number}` : ""}`,
      statusLabel: getSaleStatusLabel(sale.sale_status),
    })
  }
  for (const d of deliveries) {
    events.push({
      id: `del-${d.id}`,
      type: "delivery",
      date: d.actual_delivery_date ?? d.estimated_delivery_date ?? null,
      title: d.tracking_number ? `Entrega · Guía ${d.tracking_number}` : "Entrega registrada",
      detail: d.delivery_address || "Despacho logístico",
      statusLabel: getDeliveryStatusLabel(d.delivery_status),
    })
  }
  for (const t of supportTickets) {
    events.push({
      id: `sup-${t.id}`,
      type: "support",
      date: t.created_at,
      title: `Ticket ${t.ticket_number}: ${t.title}`,
      detail: t.priority ? `Prioridad: ${t.priority}` : "Atención posventa",
      statusLabel: t.status ?? undefined,
    })
  }

  events.sort((a, b) => {
    const ta = a.date ? Date.parse(a.date) : 0
    const tb = b.date ? Date.parse(b.date) : 0
    return (Number.isNaN(ta) ? 0 : ta) - (Number.isNaN(tb) ? 0 : tb)
  })

  return {
    unavailable,
    serial: serialRow,
    lot,
    product,
    sale,
    deliveries,
    supportTickets,
    events,
  }
}
