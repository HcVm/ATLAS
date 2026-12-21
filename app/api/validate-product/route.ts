import { createServiceClient } from "@/lib/supabase-server"
import { checkQuota, productToken, qrError, qrJson } from "@/lib/qr-access"

function publicLink(value: string | null) {
  if (!value || !URL.canParse(value)) return null
  const url = new URL(value)
  return url.protocol === "https:" && !url.username && !url.password ? url.href : null
}

export async function POST(request: Request) {
  try {
    const code = (await request.json().catch(() => null))?.productHash
    if (typeof code !== "string" || !productToken.test(code)) return qrError(404)
    const db = createServiceClient()
    const blocked = await checkQuota(db, request, "product")
    if (blocked) return blocked
    const { data, error } = await db.from("products")
      .select("code,name,description,unit_of_measure,modelo,ficha_tecnica,manual,image_url,company_id,brands(name,color,company_id),product_categories(name,color,company_id)")
      .eq("qr_code_hash", code).eq("is_active", true).maybeSingle()
    if (error) return qrError(503)
    if (!data?.company_id) return qrError(404)
    const label = (entry: { company_id: string | null; name: string; color: string | null } | null) =>
      entry && entry.company_id === data.company_id ? { name: entry.name, color: entry.color } : null
    return qrJson({ product: {
      code: data.code, name: data.name, description: data.description,
      unit_of_measure: data.unit_of_measure, modelo: data.modelo,
      ficha_tecnica: publicLink(data.ficha_tecnica), manual: publicLink(data.manual),
      image_url: publicLink(data.image_url), brands: label(data.brands),
      product_categories: label(data.product_categories),
    } })
  } catch {
    return qrError(503)
  }
}
