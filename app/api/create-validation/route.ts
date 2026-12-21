import { type NextRequest, NextResponse } from "next/server"
import { createServiceClient } from "@/lib/supabase-server"
import { canAccessCompany, getAuthenticatedActor } from "@/lib/server-auth"

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) {
    return NextResponse.json({ error: "Sesión requerida" }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { quotationNumber, clientRuc, clientName, companyRuc, companyName, totalAmount, quotationDate } = body

    if (!quotationNumber || !clientRuc || !companyRuc || totalAmount === undefined || totalAmount === null) {
      return NextResponse.json({ error: "Faltan datos requeridos" }, { status: 400 })
    }

    // Validar bajo RLS que la cotización sea visible para el usuario y coincida con la empresa indicada.
    const { data: quote, error: quoteError } = await actor.client
      .from("quotations")
      .select("id, company_id, company_ruc, quotation_number")
      .eq("quotation_number", String(quotationNumber).trim())
      .eq("company_ruc", String(companyRuc).trim())
      .maybeSingle()

    if (quoteError || !quote || !canAccessCompany(actor, quote.company_id)) {
      return NextResponse.json({ error: "Cotización no autorizada para validación" }, { status: 403 })
    }

    const timestamp = new Date().getTime()
    const uniqueData = `${quotationNumber}-${clientRuc}-${totalAmount}-${quotationDate}-${companyRuc}-${timestamp}`

    const encoder = new TextEncoder()
    const dataBuffer = encoder.encode(uniqueData)
    const hashBuffer = await crypto.subtle.digest("SHA-256", dataBuffer)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    const validationHash = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("")

    const supabase = createServiceClient()

    const { error: insertError } = await supabase
      .from("quotation_validations")
      .insert({
        validation_hash: validationHash,
        quotation_number: String(quotationNumber).trim(),
        client_ruc: String(clientRuc).trim(),
        client_name: String(clientName || ""),
        company_ruc: String(companyRuc).trim(),
        company_name: String(companyName || ""),
        total_amount: Number(totalAmount),
        quotation_date: String(quotationDate || new Date().toISOString().slice(0, 10)),
        created_by: actor.user.id,
        is_active: true,
        validated_count: 0,
      })

    if (insertError) {
      console.error("❌ Error guardando en BD:", insertError)
      return NextResponse.json({ error: `Error en base de datos: ${insertError.message}` }, { status: 500 })
    }

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin
    const validationUrl = `${baseUrl}/validate-quotation/${validationHash}`

    return NextResponse.json({
      success: true,
      validationHash,
      validationUrl,
      message: "Validación creada exitosamente",
    })
  } catch (error) {
    console.error("❌ Error completo en API:", error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Error interno del servidor",
      },
      { status: 500 },
    )
  }
}
