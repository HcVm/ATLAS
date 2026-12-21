import { createServiceClient } from "@/lib/supabase-server"
import { checkQuota, productToken, qrError, qrJson } from "@/lib/qr-access"

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    const hash = body?.productHash
    const serial = typeof body?.serial === "string" ? body.serial.trim() : ""
    if (typeof hash !== "string" || !productToken.test(hash) || !serial ||
      serial.length > 128 || /[\u0000-\u001f\u007f]/.test(serial)) return qrError(404)
    const db = createServiceClient()
    const blocked = await checkQuota(db, request, "serial")
    if (blocked) return blocked
    const { data: product, error } = await db.from("products").select("id,company_id,name,code")
      .eq("qr_code_hash", hash).eq("is_active", true).maybeSingle()
    if (error) return qrError(503)
    if (!product?.company_id) return qrError(404)
    const { data, error: serialError } = await db.from("product_serials")
      .select("product_lots:lot_id(status,delivery_date,company_id,product_id),sales:sale_id(company_id,delivery_start_date,delivery_end_date,sale_date)")
      .eq("product_id", product.id).eq("company_id", product.company_id).eq("serial_number", serial).maybeSingle()
    if (serialError) return qrError(503)
    if (!data) return qrError(404)
    const lot = data.product_lots
    const sale = data.sales
    if ((lot && (lot.company_id !== product.company_id || lot.product_id !== product.id)) ||
        (sale && sale.company_id !== product.company_id)) return qrError(404)
    const details = { isValid: true, serialNumber: serial, productName: product.name, productCode: product.code }
    const deliveryDate = lot?.delivery_date || sale?.delivery_end_date || sale?.delivery_start_date || sale?.sale_date
    if (!deliveryDate || (lot?.status !== "delivered" && lot?.status !== "sold")) {
      return qrJson({ ...details, isDelivered: false, message: "Producto registrado sin entrega confirmada" })
    }
    const expires = new Date(deliveryDate)
    expires.setUTCMonth(expires.getUTCMonth() + 12)
    const remainingDays = Math.max(0, Math.ceil((expires.getTime() - Date.now()) / 86400000))
    return qrJson({ ...details, isDelivered: true, deliveryDate, warrantyExpirationDate: expires.toISOString(),
      isWarrantyActive: remainingDays > 0, remainingDays, remainingMonths: Math.floor(remainingDays / 30),
      message: remainingDays > 0 ? "Garantía activa" : "Garantía expirada" })
  } catch {
    return qrError(503)
  }
}
