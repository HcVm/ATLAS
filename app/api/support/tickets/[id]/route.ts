import { type NextRequest, NextResponse } from "next/server"
import { canAccessCompany, getAuthenticatedActor, isValidUuid } from "@/lib/server-auth"

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  try {
    const { id } = await params
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Ticket inválido" }, { status: 400 })
    }

    const { data, error } = await actor.client
      .from("support_tickets")
      .select(`
        *,
        profiles!support_tickets_created_by_fkey (
          full_name,
          avatar_url
        ),
        assigned_profile:profiles!support_tickets_assigned_to_fkey (
          full_name,
          avatar_url
        )
      `)
      .eq("id", id)
      .maybeSingle()

    if (error || !data || !canAccessCompany(actor, data.company_id)) {
      return NextResponse.json({ error: "Ticket no encontrado" }, { status: 404 })
    }

    return NextResponse.json(data)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  // Siempre exigir admin o Tecnología, independientemente del cuerpo recibido.
  const canManage = actor.isAdmin || actor.departmentName === "Tecnología"
  if (!canManage) {
    return NextResponse.json(
      { error: "Solo administradores y personal de tecnología pueden gestionar tickets" },
      { status: 403 },
    )
  }

  try {
    const { id } = await params
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Ticket inválido" }, { status: 400 })
    }

    const body = await request.json()
    const { status, assigned_to } = body

    const { data: currentTicket, error: fetchError } = await actor.client
      .from("support_tickets")
      .select("id, status, company_id")
      .eq("id", id)
      .maybeSingle()

    if (fetchError || !currentTicket || !canAccessCompany(actor, currentTicket.company_id)) {
      return NextResponse.json({ error: "Ticket no encontrado" }, { status: 404 })
    }

    if (currentTicket.status === "closed") {
      return NextResponse.json({ error: "No se puede modificar un ticket cerrado" }, { status: 403 })
    }

    const updateData: any = {
      updated_at: new Date().toISOString(),
    }

    if (status) {
      updateData.status = status
      if (status === "resolved") {
        updateData.resolved_at = new Date().toISOString()
      } else if (status === "closed") {
        updateData.closed_at = new Date().toISOString()
      }
    }

    if (assigned_to !== undefined) {
      updateData.assigned_to = assigned_to
    }

    const { data, error } = await actor.client
      .from("support_tickets")
      .update(updateData)
      .eq("id", id)
      .select(`
        *,
        profiles!support_tickets_created_by_fkey (
          full_name,
          avatar_url
        ),
        assigned_profile:profiles!support_tickets_assigned_to_fkey (
          full_name,
          avatar_url
        )
      `)
      .single()

    if (error) {
      console.error("Error updating ticket:", error)
      return NextResponse.json({ error: "Error al actualizar ticket" }, { status: 500 })
    }

    if (status && data.created_by !== actor.user.id) {
      try {
        await actor.client.from("notifications").insert({
          user_id: data.created_by,
          company_id: currentTicket.company_id,
          title: "Ticket actualizado",
          message: `Tu ticket "${data.title}" ha cambiado a estado: ${status}`,
          type: "support_ticket_updated",
          related_id: data.id,
          read: false,
        })
      } catch (notificationError) {
        console.error("Error sending notification:", notificationError)
      }
    }

    return NextResponse.json(data)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
