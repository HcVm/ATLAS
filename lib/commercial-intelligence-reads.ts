import { supabase } from "@/lib/supabase"
import { readRows } from "@/lib/list-reads"
import { sanitizeSearchTerm } from "@/lib/global-search"
import {
  analyzeCommercialIntelligence,
  computeMarketPriceBenchmark,
  type CIBrandAlertInput,
  type CIEntityInput,
  type CIFollowUpInput,
  type CIOpenDataEntryInput,
  type CIQuotationInput,
  type CIQuotationItemInput,
  type CISaleInput,
  type CommercialIntelligenceSummary,
  type MarketPriceBenchmark,
} from "@/lib/commercial-intelligence"

const ID_CHUNK_SIZE = 150
const RUC_CHUNK_SIZE = 100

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

export async function readCommercialIntelligenceDataset(
  companyId: string,
  year: string | "all",
  signal?: AbortSignal,
): Promise<CommercialIntelligenceSummary> {
  if (!companyId) {
    return analyzeCommercialIntelligence({
      quotations: [],
      quotationItems: [],
      sales: [],
      entities: [],
      followUps: [],
      brandAlerts: [],
      openDataEntries: [],
    })
  }

  const [rawQuotations, rawSales, rawEntities, rawFollowUps, rawBrandAlerts] = await Promise.all([
    readRows<any>((from, to) => {
      let q = supabase
        .from("quotations")
        .select(
          "id, quotation_number, quotation_date, valid_until, status, entity_id, entity_name, entity_ruc, delivery_location, observations, created_by, profiles!quotations_created_by_fkey(full_name)",
        )
        .eq("company_id", companyId)
        .order("quotation_date", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
      if (year !== "all" && /^\d{4}$/.test(year)) {
        q = q.gte("quotation_date", `${year}-01-01`).lte("quotation_date", `${year}-12-31`)
      }
      if (signal) q = q.abortSignal(signal)
      return q
    }),
    readRows<any>((from, to) => {
      let q = supabase
        .from("sales")
        .select("id, sale_number, sale_date, quotation_code, entity_id, entity_name, entity_ruc, sale_status, total_sale, ocam")
        .eq("company_id", companyId)
        .order("sale_date", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
      if (year !== "all" && /^\d{4}$/.test(year)) {
        // Incluye ventas desde enero del año seleccionado en adelante para no perder conversiones tardías
        q = q.gte("sale_date", `${year}-01-01`)
      } else {
        q = q.gte("sale_date", "2025-01-01")
      }
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(() => [] as any[]),
    readRows<any>((from, to) => {
      let q = supabase
        .from("sales_entities")
        .select("id, name, ruc, client_type, contact_person, email, fiscal_address, created_at")
        .eq("company_id", companyId)
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(() => [] as any[]),
    readRows<any>((from, to) => {
      let q = supabase
        .from("client_follow_ups")
        .select("id, client_id, company_id, notes, status, created_by, created_at, updated_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(() => [] as any[]),
    (async () => {
      try {
        let q = supabase
          .from("brand_alerts")
          .select(
            "id, acuerdo_marco, brand_name, orden_electronica, estado_orden_electronica, ruc_proveedor, razon_social_proveedor, status, notes, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(300)
        if (signal) q = q.abortSignal(signal)
        const { data, error } = await q
        if (error || !Array.isArray(data)) return [] as CIBrandAlertInput[]
        return data as CIBrandAlertInput[]
      } catch {
        return [] as CIBrandAlertInput[]
      }
    })(),
  ])

  const quotationIds = rawQuotations.map((q) => q.id as string)
  const entityRucs = Array.from(
    new Set(
      rawEntities
        .map((e) => (typeof e.ruc === "string" ? e.ruc.trim() : ""))
        .filter((r) => /^\d{8,11}$/.test(r)),
    ),
  )

  const [quotationItems, openDataEntries] = await Promise.all([
    fetchChunks<any, string>(quotationIds, ID_CHUNK_SIZE, (chunk) => {
      let q = supabase
        .from("quotation_items")
        .select(
          "quotation_id, product_code, product_name, product_brand, quantity, platform_total, offer_total_with_tax, offer_unit_price_with_tax, platform_unit_price_with_tax, budget_ceiling_unit_price_with_tax",
        )
        .in("quotation_id", chunk)
      if (signal) q = q.abortSignal(signal)
      return q
    }),
    fetchChunks<any, string>(entityRucs, RUC_CHUNK_SIZE, (chunk) => {
      let q = supabase
        .from("open_data_entries")
        .select(
          "id, acuerdo_marco, catalogo, categoria, descripcion_ficha_producto, marca_ficha_producto, ruc_entidad, razon_social_entidad, dep_entrega, cantidad_entrega, precio_unitario, monto_total_entrega, fecha_publicacion, orden_electronica, estado_orden_electronica",
        )
        .in("ruc_entidad", chunk)
        .order("fecha_publicacion", { ascending: false })
        .limit(500)
      if (signal) q = q.abortSignal(signal)
      return q
    }),
  ])

  const quotations: CIQuotationInput[] = rawQuotations.map((q) => {
    const profile = Array.isArray(q.profiles) ? q.profiles[0] : q.profiles
    return {
      id: q.id,
      quotation_number: q.quotation_number ?? null,
      quotation_date: q.quotation_date ?? null,
      valid_until: q.valid_until ?? null,
      status: q.status ?? null,
      entity_id: q.entity_id ?? null,
      entity_name: q.entity_name,
      entity_ruc: q.entity_ruc,
      delivery_location: q.delivery_location ?? null,
      observations: q.observations ?? null,
      owner_name: profile?.full_name ?? null,
    }
  })

  return analyzeCommercialIntelligence({
    quotations,
    quotationItems: quotationItems as CIQuotationItemInput[],
    sales: rawSales as CISaleInput[],
    entities: rawEntities as CIEntityInput[],
    followUps: rawFollowUps as CIFollowUpInput[],
    brandAlerts: rawBrandAlerts,
    openDataEntries: openDataEntries as CIOpenDataEntryInput[],
  })
}

export async function readMarketPriceReference(
  params: { searchTerm: string; brand?: string; department?: string; maxDays?: number },
  signal?: AbortSignal,
): Promise<MarketPriceBenchmark> {
  const cleanTerm = sanitizeSearchTerm(params.searchTerm || "")
  const cleanBrand = sanitizeSearchTerm(params.brand || "")
  const cleanDept = sanitizeSearchTerm(params.department || "")

  if (cleanTerm.length < 2 && cleanBrand.length < 2) {
    return computeMarketPriceBenchmark([])
  }

  let q = supabase
    .from("open_data_entries")
    .select(
      "id, acuerdo_marco, catalogo, categoria, descripcion_ficha_producto, marca_ficha_producto, ruc_entidad, razon_social_entidad, dep_entrega, cantidad_entrega, precio_unitario, monto_total_entrega, fecha_publicacion, orden_electronica, estado_orden_electronica",
    )
    .order("fecha_publicacion", { ascending: false })
    .limit(250)

  if (cleanTerm.length >= 2) {
    q = q.or(`descripcion_ficha_producto.ilike.%${cleanTerm}%,marca_ficha_producto.ilike.%${cleanTerm}%`)
  }
  if (cleanBrand.length >= 2) {
    q = q.ilike("marca_ficha_producto", `%${cleanBrand}%`)
  }
  if (cleanDept.length >= 2) {
    q = q.ilike("dep_entrega", `%${cleanDept}%`)
  }
  if (params.maxDays && params.maxDays > 0) {
    const cutoff = new Date(Date.now() - params.maxDays * 86_400_000).toISOString().slice(0, 10)
    q = q.gte("fecha_publicacion", cutoff)
  }
  if (signal) q = q.abortSignal(signal)

  const { data, error } = await q
  if (error || !Array.isArray(data)) {
    return computeMarketPriceBenchmark([])
  }

  return computeMarketPriceBenchmark(data as CIOpenDataEntryInput[], {
    department: cleanDept || undefined,
    maxDays: params.maxDays,
  })
}
