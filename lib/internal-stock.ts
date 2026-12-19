import { supabase } from "@/lib/supabase"
import { readRows } from "@/lib/list-reads"

// Only the low stock filter needs a comparison between two columns.
// Read counts, not individual serials, before slicing the filtered IDs.
export async function lowStockIds(company: string, category: string, search: string, signal: AbortSignal) {
  const rows = await readRows((from, to) => {
    let query = supabase.from("internal_products")
      .select("id, current_stock, minimum_stock, is_serialized, stock:internal_product_serials!internal_product_serials_product_id_fkey(count)")
      .eq("company_id", company)
      .eq("stock.company_id", company).eq("stock.status", "in_stock")
    if (category !== "all") query = query.eq("category_id", category)
    if (search) query = query.or(`name.ilike.%${search}%,code.ilike.%${search}%`)
    return query.order("created_at", { ascending: false }).order("id")
      .range(from, to).abortSignal(signal)
  })
  return rows.filter(product => {
    const current = product.is_serialized ? product.stock[0]?.count : product.current_stock
    return (current ?? 0) <= (product.minimum_stock ?? 0)
  }).map(product => product.id)
}

export async function serialPrintStats(company: string, ids: string[], signal: AbortSignal) {
  const stats = new Map<string, { totalInStock: number; printedCount: number; lastPrintAt: string | null }>()
  if (!ids.length) return stats
  const serials = await readRows((from, to) => supabase.from("internal_product_serials")
    .select("product_id, latest:sticker_prints!sticker_prints_serial_id_fkey(printed_at)")
    .eq("company_id", company).in("product_id", ids).eq("status", "in_stock")
    .order("printed_at", { ascending: false, referencedTable: "latest" })
    .limit(1, { referencedTable: "latest" })
    .order("id").range(from, to).abortSignal(signal))
  for (const serial of serials) {
    const item = stats.get(serial.product_id) ?? { totalInStock: 0, printedCount: 0, lastPrintAt: null }
    item.totalInStock++
    const date = serial.latest[0]?.printed_at
    if (date) {
      item.printedCount++
      if (!item.lastPrintAt || Date.parse(date) > Date.parse(item.lastPrintAt)) item.lastPrintAt = date
    }
    stats.set(serial.product_id, item)
  }
  return stats
}
