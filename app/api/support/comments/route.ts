import { NextResponse, type NextRequest } from "next/server"
import { canAccessCompany, getAuthenticatedActor, isValidUuid } from "@/lib/server-auth"

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  try {
    const body = await request.json()
    const { ticket_id, content, is_internal = false } = body

    if (!isValidUuid(ticket_id) || !content?.trim()) {
      return NextResponse.json({ error: "Datos requeridos faltantes" }, { status: 400 })
    }

    const { data: ticket, error: ticketError } = await actor.client
      .from("support_tickets")
      .select("id, status, title, company_id")
      .eq("id", ticket_id)
      .maybeSingle()

    if (ticketError || !ticket || !canAccessCompany(actor, ticket.company_id)) {
      return NextResponse.json({ error: "Ticket no encontrado" }, { status: 404 })
    }

    if (ticket.status === "closed") {
      return NextResponse.json(
        { error: "No se pueden agregar comentarios a un ticket cerrado" },
        { status: 403 },
      )
    }

    const { data, error } = await actor.client
      .from("support_comments")
      .insert({
        ticket_id,
        user_id: actor.user.id,
        content: String(content).trim(),
        is_internal: Boolean(is_internal) && (actor.isAdmin || actor.departmentName === "Tecnología"),
      })
      .select(`
        *,
        profiles (
          full_name,
          avatar_url
        )
      `)
      .single()

    if (error) {
      console.error("Error creating comment:", error)
      return NextResponse.json({ error: "Error al crear comentario" }, { status: 500 })
    }

    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
