"use server"

import { createAuthenticatedServerClient } from "@/lib/supabase-server"

export async function checkWarrantyExistence(warrantyNumber: string, excludeSaleId?: string) {
  const trimmed = warrantyNumber?.trim()
  if (!trimmed) return { success: false, message: "Número de garantía vacío" }

  try {
    const supabase = await createAuthenticatedServerClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, message: "Sesión requerida." }
    }

    // Si hay venta de contexto, acotar la búsqueda a su misma empresa incluso para admins globales.
    let scopeCompanyId: string | null = null
    if (excludeSaleId) {
      const { data: saleCtx } = await supabase
        .from("sales")
        .select("company_id")
        .eq("id", excludeSaleId)
        .maybeSingle()
      scopeCompanyId = saleCtx?.company_id ?? null
    }

    let warrantyQuery = supabase
      .from("sales")
      .select("entity_name, warranty_number, sale_number, company_id")
      .eq("warranty_number", trimmed)
    if (scopeCompanyId) warrantyQuery = warrantyQuery.eq("company_id", scopeCompanyId)

    const { data, error } = await warrantyQuery.maybeSingle()

    if (error) {
      console.error("Warranty check DB error:", error)
      return { success: false, message: `Error de base de datos: ${error.message}` }
    }

    if (!data) {
      return { success: false, message: "No se encontró ninguna garantía con este número." }
    }

    const effectiveCompanyId = scopeCompanyId || data.company_id
    let linkedQuery = supabase
      .from("sales")
      .select("sale_number, id")
      .eq("linked_warranty_number", trimmed)
    if (effectiveCompanyId) linkedQuery = linkedQuery.eq("company_id", effectiveCompanyId)

    const { data: linkedData } = await linkedQuery.maybeSingle()

    if (linkedData && (!excludeSaleId || linkedData.id !== excludeSaleId)) {
      return { success: false, message: `Garantía ya vinculada a la venta ${linkedData.sale_number}.` }
    }

    return {
      success: true,
      data: {
        entity_name: data.entity_name,
        warranty_number: data.warranty_number,
      },
    }
  } catch (error: any) {
    console.error("Server Action Error:", error)
    return { success: false, message: "Error interno del servidor al validar garantía." }
  }
}
