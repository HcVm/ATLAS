import { supabase } from "@/lib/supabase"
import { readRows } from "@/lib/list-reads"
import {
  analyzeSupplyChain,
  type ProductAvailabilityRow,
  type SupplyChainSummary,
  type SupplyDeliveryInput,
  type SupplyLotInput,
  type SupplyMovementInput,
  type SupplyProductInput,
  type SupplySaleInput,
  type SupplySaleItemInput,
} from "@/lib/supply-chain"

const ID_CHUNK_SIZE = 150

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

async function fetchChunks<T, K>(
  keys: K[],
  chunkSize: number,
  runner: (chunk: K[]) => PromiseLike<{ data: T[] | null; error: any }>,
): Promise<T[]> {
  if (keys.length === 0) return []
  const chunks = chunkArray(keys, chunkSize)
  const settled = await Promise.allSettled(chunks.map((c) => runner(c)))
  const out: T[] = []
  for (const res of settled) {
    if (res.status === "fulfilled" && !res.value.error && Array.isArray(res.value.data)) {
      out.push(...res.value.data)
    }
  }
  return out
}

function mapProduct(raw: any): SupplyProductInput {
  const brand = Array.isArray(raw.brands) ? raw.brands[0] : raw.brands
  const cat = Array.isArray(raw.product_categories) ? raw.product_categories[0] : raw.product_categories
  return {
    id: raw.id,
    code: raw.code ?? "",
    name: raw.name ?? "",
    current_stock: raw.current_stock ?? 0,
    minimum_stock: raw.minimum_stock ?? 0,
    cost_price: raw.cost_price ?? null,
    sale_price: raw.sale_price ?? null,
    is_active: raw.is_active ?? true,
    unit_of_measure: raw.unit_of_measure ?? null,
    location: raw.location ?? null,
    brand_name: brand?.name ?? null,
    category_name: cat?.name ?? null,
  }
}

export async function readSupplyChainDataset(
  companyId: string,
  signal?: AbortSignal,
): Promise<SupplyChainSummary> {
  if (!companyId) {
    return analyzeSupplyChain({
      products: [],
      movements: [],
      sales: [],
      saleItems: [],
      deliveries: [],
      lots: [],
    })
  }

  const [rawProducts, rawSales, rawMovements, rawLots] = await Promise.all([
    readRows<any>((from, to) => {
      let q = supabase
        .from("products")
        .select(
          "id, code, name, current_stock, minimum_stock, cost_price, sale_price, is_active, unit_of_measure, location, brands(name), product_categories(name)",
        )
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }),
    readRows<any>((from, to) => {
      let q = supabase
        .from("sales")
        .select(
          "id, sale_number, sale_date, entity_name, entity_ruc, sale_status, delivery_start_date, delivery_end_date, final_destination, warehouse_manager, product_id, product_code, product_name, quantity",
        )
        .eq("company_id", companyId)
        .gte("sale_date", "2025-01-01")
        .order("sale_date", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }),
    readRows<any>((from, to) => {
      let q = supabase
        .from("inventory_movements")
        .select(
          "id, product_id, movement_type, quantity, entry_price, unit_cost, total_amount, supplier, purchase_order_number, movement_date, created_at, notes",
        )
        .eq("company_id", companyId)
        .eq("movement_type", "entrada")
        .order("movement_date", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(() => [] as any[]),
    readRows<any>((from, to) => {
      let q = supabase
        .from("product_lots")
        .select("id, product_id, sale_id, lot_number, quantity, status, is_archived")
        .eq("company_id", companyId)
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(() => [] as any[]),
  ])

  const activeSaleIds = rawSales
    .filter((s) => !["cancelled", "rechazada", "rejected"].includes((s.sale_status || "").toLowerCase()))
    .map((s) => s.id as string)

  const [rawSaleItems, rawDeliveries] = await Promise.all([
    fetchChunks<any, string>(activeSaleIds, ID_CHUNK_SIZE, (chunk) => {
      let q = supabase
        .from("sale_items")
        .select("id, sale_id, product_id, product_code, product_name, quantity")
        .in("sale_id", chunk)
      if (signal) q = q.abortSignal(signal)
      return q
    }),
    fetchChunks<any, string>(activeSaleIds, ID_CHUNK_SIZE, (chunk) => {
      let q = supabase
        .from("deliveries")
        .select(
          "id, sale_id, delivery_status, tracking_number, estimated_delivery_date, actual_delivery_date, delivery_address",
        )
        .in("sale_id", chunk)
      if (signal) q = q.abortSignal(signal)
      return q
    }),
  ])

  const salesWithItems = new Set(rawSaleItems.map((i) => i.sale_id as string))
  const saleItems: SupplySaleItemInput[] = rawSaleItems.map((i) => ({
    sale_id: i.sale_id,
    product_id: i.product_id ?? null,
    product_code: i.product_code ?? null,
    product_name: i.product_name ?? null,
    quantity: Number(i.quantity ?? 0),
  }))

  // Respaldo para ventas single-product legacy sin filas en sale_items
  for (const s of rawSales) {
    if (salesWithItems.has(s.id)) continue
    if (Number(s.quantity ?? 0) > 0 && (s.product_id || s.product_code)) {
      saleItems.push({
        sale_id: s.id,
        product_id: s.product_id ?? null,
        product_code: s.product_code ?? null,
        product_name: s.product_name ?? null,
        quantity: Number(s.quantity),
      })
    }
  }

  return analyzeSupplyChain({
    products: rawProducts.map(mapProduct),
    movements: rawMovements as SupplyMovementInput[],
    sales: rawSales as SupplySaleInput[],
    saleItems,
    deliveries: rawDeliveries as SupplyDeliveryInput[],
    lots: rawLots as SupplyLotInput[],
  })
}

export async function readQuickStockCommitment(
  companyId: string,
  productIds: string[],
  signal?: AbortSignal,
): Promise<Map<string, ProductAvailabilityRow>> {
  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)))
  if (!companyId || uniqueIds.length === 0) return new Map()

  const [productsRes, itemsRes, movRes, lotsRes] = await Promise.allSettled([
    (() => {
      let q = supabase
        .from("products")
        .select(
          "id, code, name, current_stock, minimum_stock, cost_price, sale_price, is_active, unit_of_measure, location, brands(name), product_categories(name)",
        )
        .eq("company_id", companyId)
        .in("id", uniqueIds)
      if (signal) q = q.abortSignal(signal)
      return q
    })(),
    (() => {
      let q = supabase
        .from("sale_items")
        .select("sale_id, product_id, product_code, product_name, quantity")
        .in("product_id", uniqueIds)
      if (signal) q = q.abortSignal(signal)
      return q
    })(),
    (() => {
      let q = supabase
        .from("inventory_movements")
        .select(
          "id, product_id, movement_type, quantity, entry_price, unit_cost, total_amount, supplier, purchase_order_number, movement_date, created_at",
        )
        .eq("company_id", companyId)
        .eq("movement_type", "entrada")
        .in("product_id", uniqueIds)
        .order("movement_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(100)
      if (signal) q = q.abortSignal(signal)
      return q
    })(),
    (() => {
      let q = supabase
        .from("product_lots")
        .select("id, product_id, sale_id, quantity, status, is_archived")
        .eq("company_id", companyId)
        .eq("status", "pending")
        .in("product_id", uniqueIds)
      if (signal) q = q.abortSignal(signal)
      return q
    })(),
  ])

  const products =
    productsRes.status === "fulfilled" && !productsRes.value.error && productsRes.value.data
      ? productsRes.value.data.map(mapProduct)
      : []
  if (products.length === 0) return new Map()

  const saleItems =
    itemsRes.status === "fulfilled" && !itemsRes.value.error && itemsRes.value.data
      ? (itemsRes.value.data as SupplySaleItemInput[])
      : []
  const movements =
    movRes.status === "fulfilled" && !movRes.value.error && movRes.value.data
      ? (movRes.value.data as SupplyMovementInput[])
      : []
  const lots =
    lotsRes.status === "fulfilled" && !lotsRes.value.error && lotsRes.value.data
      ? (lotsRes.value.data as SupplyLotInput[])
      : []

  const saleIds = Array.from(new Set(saleItems.map((i) => i.sale_id).filter(Boolean)))
  const [sales, deliveries] = await Promise.all([
    fetchChunks<any, string>(saleIds, ID_CHUNK_SIZE, (chunk) => {
      let q = supabase
        .from("sales")
        .select("id, sale_number, sale_date, entity_name, entity_ruc, sale_status, delivery_end_date")
        .eq("company_id", companyId)
        .in("id", chunk)
      if (signal) q = q.abortSignal(signal)
      return q
    }),
    fetchChunks<any, string>(saleIds, ID_CHUNK_SIZE, (chunk) => {
      let q = supabase
        .from("deliveries")
        .select("id, sale_id, delivery_status, estimated_delivery_date, actual_delivery_date")
        .in("sale_id", chunk)
      if (signal) q = q.abortSignal(signal)
      return q
    }),
  ])

  const companySaleIds = new Set(sales.map((s) => s.id as string))
  const scopedItems = saleItems.filter((i) => companySaleIds.has(i.sale_id))

  return analyzeSupplyChain({
    products,
    movements,
    sales: sales as SupplySaleInput[],
    saleItems: scopedItems,
    deliveries: deliveries as SupplyDeliveryInput[],
    lots,
  }).productMap
}
