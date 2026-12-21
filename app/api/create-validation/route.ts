import { randomBytes } from "node:crypto"
import type { NextRequest } from "next/server"
import { createServiceClient } from "@/lib/supabase-server"
import { canAccessCompany, getAuthenticatedActor } from "@/lib/server-auth"
import { checkQuota, qrError, qrJson } from "@/lib/qr-access"

export async function POST(request: NextRequest) {
  try {
    const actor = await getAuthenticatedActor()
    if (!actor) return qrJson({ error: "Sesión requerida" }, 401)
    const body = await request.json().catch(() => null)
    const number = typeof body?.quotationNumber === "string" ? body.quotationNumber.trim() : ""
    const ruc = typeof body?.companyRuc === "string" ? body.companyRuc.trim() : ""
    if (!number || number.length > 100 || !ruc || ruc.length > 32 || !Number.isFinite(body.totalAmount)) {
      return qrError(400)
    }

    // El servidor reproduce el cálculo de los PDF con las líneas visibles bajo RLS.
    const { data: quote, error } = await actor.client.from("quotations")
      .select("company_id,company_ruc,company_name,quotation_number,quotation_date,entity_name,entity_ruc,quotation_items(offer_total_with_tax,platform_total)")
      .eq("quotation_number", number).eq("company_ruc", ruc).maybeSingle()
    if (error || !quote || !canAccessCompany(actor, quote.company_id)) return qrError(403)
    const items = quote.quotation_items
    const total = items.reduce((sum, item) => sum + (item.offer_total_with_tax || item.platform_total || 0), 0)
    if (!items.length || !quote.quotation_date || quote.entity_ruc !== body.clientRuc ||
      Math.round(total * 100) !== Math.round(body.totalAmount * 100)) {
      return qrJson({ error: "La cotización no coincide con los datos guardados. Actualiza la página." }, 409)
    }
    const db = createServiceClient()
    const blocked = await checkQuota(db, request, "issue", actor.user.id)
    if (blocked) return blocked
    const validationHash = randomBytes(32).toString("hex")
    const { error: insertError } = await db.from("quotation_validations").insert({
      validation_hash: validationHash, quotation_number: number,
      client_ruc: quote.entity_ruc, client_name: quote.entity_name,
      company_ruc: quote.company_ruc, company_name: quote.company_name,
      total_amount: Math.round(total * 100) / 100, quotation_date: quote.quotation_date,
      created_by: actor.user.id, is_active: true, validated_count: 0,
    })
    if (insertError) return qrError(503)
    const origin = process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin
    const validationUrl = new URL("/validate-quotation/" + validationHash, origin).href
    return qrJson({ success: true, validationHash, validationUrl })
  } catch {
    return qrError(503)
  }
}
