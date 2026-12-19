import type { SupabaseClient } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"

export type DeliveryScope = { company: string; year: string; owner?: string }

const client: SupabaseClient = supabase
const boardFields = `
  id,sale_id,delivery_status,actual_delivery_date,created_at,updated_at,
  sales!deliveries_sale_id_fkey!inner(
    id,sale_number,sale_date,entity_name,entity_ruc,total_sale,sale_status,ocam,company_id,
    is_multi_product,items_count,final_destination,delivery_end_date,warehouse_manager,
    sale_items(product_name)
  )`
const detailFields = `
  id,sale_id,delivery_status,tracking_number,estimated_delivery_date,actual_delivery_date,
  notes,assigned_to,created_at,updated_at,assigned_user:profiles!deliveries_assigned_to_fkey(full_name),
  sales!deliveries_sale_id_fkey!inner(
    id,sale_number,sale_date,entity_name,entity_ruc,quotation_code,total_sale,sale_status,ocam,company_id,
    is_multi_product,items_count,final_destination,delivery_start_date,delivery_end_date,warehouse_manager,
    created_by,profiles!sales_created_by_fkey(full_name),
    sale_items(product_name,product_brand,product_code,product_description,quantity)
  )`
const editFields = `
  id,sale_id,delivery_status,tracking_number,notes,assigned_to,created_at,updated_at,
  sales!deliveries_sale_id_fkey!inner(id,company_id),
  delivery_attachments(id,file_name,file_url,file_size,file_type,created_at),
  delivery_documents(id,document_id,document:documents!delivery_documents_document_id_fkey(id,title,document_number,status))`

function scoped(scope: DeliveryScope, fields: string) {
  let q = client.from("deliveries").select(fields)
    .eq("sales.company_id", scope.company)
    .neq("sales.sale_status", "rechazada")
    .gte("sales.sale_date", scope.year + "-01-01")
    .lt("sales.sale_date", (Number(scope.year) + 1) + "-01-01")
  if (scope.owner) q = q.eq("sales.created_by", scope.owner)
  return q
}

// Los recuentos y el arrastre usan el tablero completo, aun con más de mil filas.
export async function readBoard<Row extends { id: string }>(scope: DeliveryScope, signal: AbortSignal) {
  const rows = new Map<string, Row>()
  for (let offset = 0; ; offset += 250) {
    signal.throwIfAborted()
    const { data, error } = await scoped(scope, boardFields)
      .order("created_at", { ascending: false }).order("id")
      .limit(1, { referencedTable: "sales.sale_items" })
      .range(offset, offset + 249).abortSignal(signal)
    if (error) throw error
    const batch = (data ?? []) as unknown as Row[]
    for (const row of batch) rows.set(row.id, row)
    if (batch.length < 250) return [...rows.values()]
  }
}

export async function readDelivery(scope: DeliveryScope, id: string, edit: boolean, signal: AbortSignal) {
  const fields = edit ? editFields : detailFields +
    ",delivery_status_history(id,delivery_id,previous_status,new_status,changed_at,changed_by)"
  const { data, error } = await scoped(scope, fields).eq("id", id).abortSignal(signal).single()
  if (error || !data) throw error ?? new Error("Entrega no disponible")
  if (edit) return data
  const history = (data as unknown as { delivery_status_history: { changed_by: string | null }[] }).delivery_status_history ?? []
  const ids = [...new Set(history.flatMap(h => h.changed_by ? [h.changed_by] : []))]
  const names = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 100) {
    const { data: profiles } = await supabase.from("profiles").select("id,full_name")
      .in("id", ids.slice(i, i + 100)).abortSignal(signal)
    profiles?.forEach(p => names.set(p.id, p.full_name))
  }
  return { ...(data as unknown as Record<string, unknown>), delivery_status_history: history.map(entry => ({
    ...entry, changed_by_user: entry.changed_by && names.has(entry.changed_by)
      ? { full_name: names.get(entry.changed_by) } : null,
  })) }
}
