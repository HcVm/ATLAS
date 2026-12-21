import { createServiceClient } from "@/lib/supabase-server"
import { checkQuota, qrError, qrJson, quotationToken } from "@/lib/qr-access"

export async function GET(request: Request, { params }: { params: Promise<{ hash: string }> }) {
  try {
    const { hash } = await params
    if (!quotationToken.test(hash)) return qrError(404)
    const db = createServiceClient()
    const blocked = await checkQuota(db, request, "quotation")
    if (blocked) return blocked
    // expires_at es timestamp sin zona, almacenado en hora local de Lima.
    const nowLima = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, -1)
    const { data, error } = await db.from("quotation_validations")
      .select("quotation_number,company_name,company_ruc,total_amount,quotation_date,created_at")
      .eq("validation_hash", hash).eq("is_active", true).gt("expires_at", nowLima).maybeSingle()
    if (error) return qrError(503)
    if (!data) return qrError(404)
    return qrJson({ success: true, validation: {
      quotationNumber: data.quotation_number, companyName: data.company_name,
      companyRuc: data.company_ruc, totalAmount: data.total_amount,
      quotationDate: data.quotation_date, createdAt: data.created_at,
    } })
  } catch {
    return qrError(503)
  }
}
