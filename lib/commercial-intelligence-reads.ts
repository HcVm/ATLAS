import { supabase } from "@/lib/supabase"
import { restrictedRows, fetchChunks, readRows } from "@/lib/list-reads"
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

export async function readCommercialIntelligenceDataset(
  companyId: string,
  year: string | "all",
  signal?: AbortSignal,
): Promise<CommercialIntelligenceSummary & { restrictedSources?: string[] }> {
  const restrictedSources: string[] = []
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
    }).catch(restrictedRows(restrictedSources, "Ventas")),
    readRows<any>((from, to) => {
      let q = supabase
        .from("sales_entities")
        .select("id, name, ruc, client_type, contact_person, email, fiscal_address, created_at")
        .eq("company_id", companyId)
        .order("id", { ascending: true })
        .range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Entidades")),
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
    }).catch(restrictedRows(restrictedSources, "Seguimientos")),
    (async () => {
      let q = supabase
        .from("brand_alerts")
        .select(
          "id, acuerdo_marco, brand_name, orden_electronica, estado_orden_electronica, ruc_proveedor, razon_social_proveedor, status, notes, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(300)
      if (signal) q = q.abortSignal(signal)
      const { data, error } = await q
      if (error) throw error
      if (!data) throw new Error("Respuesta incompleta de alertas de marca")
      return data as CIBrandAlertInput[]
    })().catch(restrictedRows(restrictedSources, "Alertas de marca")),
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
    fetchChunks<any, string>(quotationIds, ID_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("quotation_items")
        .select(
          "quotation_id, product_code, product_name, product_brand, quantity, platform_total, offer_total_with_tax, offer_unit_price_with_tax, platform_unit_price_with_tax, budget_ceiling_unit_price_with_tax",
        )
        .in("quotation_id", chunk)
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }).catch(restrictedRows(restrictedSources, "Detalle de cotizaciones")),
    fetchChunks<any, string>(entityRucs, RUC_CHUNK_SIZE, (chunk, from, to) => {
      let q = supabase
        .from("open_data_entries")
        .select(
          "id, acuerdo_marco, catalogo, categoria, descripcion_ficha_producto, marca_ficha_producto, ruc_entidad, razon_social_entidad, dep_entrega, cantidad_entrega, precio_unitario, monto_total_entrega, fecha_publicacion, orden_electronica, estado_orden_electronica",
        )
        .in("ruc_entidad", chunk)
        .order("fecha_publicacion", { ascending: false })
      q = q.order("id").range(from, to)
      if (signal) q = q.abortSignal(signal)
      return q
    }, true /* muestra de 500 órdenes por bloque */).catch(restrictedRows(restrictedSources, "Compras públicas")),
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

  const summary = analyzeCommercialIntelligence({
    quotations,
    quotationItems: quotationItems as CIQuotationItemInput[],
    sales: rawSales as CISaleInput[],
    entities: rawEntities as CIEntityInput[],
    followUps: rawFollowUps as CIFollowUpInput[],
    brandAlerts: rawBrandAlerts,
    openDataEntries: openDataEntries as CIOpenDataEntryInput[],
  })
  return { ...summary, restrictedSources }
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
  if (error) throw error
  if (!Array.isArray(data)) throw new Error("Respuesta incompleta de Perú Compras")

  return computeMarketPriceBenchmark(data as CIOpenDataEntryInput[], {
    department: cleanDept || undefined,
    maxDays: params.maxDays,
  })
}
