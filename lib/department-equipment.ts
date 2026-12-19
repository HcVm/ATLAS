import { supabase } from "@/lib/supabase"
import { groupByKey, readRows } from "@/lib/list-reads"

export async function readEquipment(companyId: string, signal: AbortSignal) {
  const [departments, products] = await Promise.all([
    readRows((from, to) => supabase.from("departments")
      .select("id, name, color").eq("company_id", companyId)
      .order("name").order("id").range(from, to).abortSignal(signal)),
    readRows((from, to) => supabase.from("internal_products")
      .select("id, name, code, cost_price, internal_product_categories(name, color)")
      .eq("company_id", companyId).eq("is_active", true).eq("is_serialized", true)
      .order("name").order("id").range(from, to).abortSignal(signal)),
  ])
  const categories = ["mobiliario", "tecnolog", "equipo", "oficina", "computo", "cómputo"]
  const relevant = products.filter(product => {
    const name = product.internal_product_categories?.name?.toLowerCase() ?? ""
    return categories.some(category => name.includes(category))
  })
  const locations = new Map(departments.map(dept => [dept.id, dept.name]))
  // Bound the URL size for UUID filters and page serials independently of products.
  const readBatch = async (ids: string[]) => readRows((from, to) => supabase
    .from("internal_product_serials")
    .select("id, product_id, serial_number, status, current_location, condition")
    .eq("company_id", companyId).in("product_id", ids).in("status", ["in_stock", "out_of_stock"])
    .order("created_at").order("id").range(from, to).abortSignal(signal))
  const serials: Awaited<ReturnType<typeof readBatch>> = []
  for (let i = 0; i < relevant.length; i += 80) {
    const batch = await readBatch(relevant.slice(i, i + 80).map(product => product.id))
    for (const row of batch) serials.push(row)
  }
  const byProduct = groupByKey(serials, serial => serial.product_id)
  const equipment = relevant.flatMap(product => (byProduct.get(product.id) ?? []).map(serial => ({
    id: serial.id,
    name: product.name,
    code: product.code,
    serial_number: serial.serial_number,
    current_location: serial.current_location,
    cost_price: product.cost_price,
    condition: serial.condition ?? undefined,
    is_serialized: true,
    internal_product_categories: product.internal_product_categories ?? undefined,
    status: serial.status,
    departmentId: serial.current_location ?? undefined,
    departmentName: locations.get(serial.current_location ?? "") || serial.current_location || "Sin asignar",
  })))
  return { departments, equipment }
}
