import { type NextRequest, NextResponse } from "next/server"
import { canAccessCompany, getAuthenticatedActor, isValidUuid } from "@/lib/server-auth"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const { id } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Event ID is invalid." }, { status: 400 })
  }

  const { title, description, eventDate, importance, isCompleted, notificationSent } = await request.json()

  try {
    const { data: existing, error: fetchError } = await actor.client
      .from("calendar_events")
      .select("id, user_id, company_id")
      .eq("id", id)
      .maybeSingle()

    if (fetchError || !existing) {
      return NextResponse.json({ error: "Evento no encontrado" }, { status: 404 })
    }

    if (!actor.isAdmin && (existing.user_id !== actor.user.id || !canAccessCompany(actor, existing.company_id))) {
      return NextResponse.json({ error: "No tienes acceso a este evento" }, { status: 403 })
    }

    const { data, error } = await actor.client
      .from("calendar_events")
      .update({
        title,
        description,
        event_date: eventDate,
        importance,
        is_completed: isCompleted,
        notification_sent: notificationSent,
      })
      .eq("id", id)
      .select()
      .single()

    if (error) {
      console.error("Error updating calendar event:", error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await actor.client.from("notifications").insert({
      user_id: data.user_id,
      company_id: data.company_id,
      title: "Evento Actualizado",
      message: `El evento "${data.title}" ha sido actualizado.`,
      type: "calendar_event_updated",
      related_id: data.id,
      read: false,
    })

    return NextResponse.json(data)
  } catch (error: any) {
    console.error("Unexpected error in PUT /api/calendar/[id]:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const { id } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Event ID is invalid." }, { status: 400 })
  }

  try {
    const { data: existing, error: fetchError } = await actor.client
      .from("calendar_events")
      .select("id, user_id, company_id")
      .eq("id", id)
      .maybeSingle()

    if (fetchError || !existing) {
      return NextResponse.json({ error: "Evento no encontrado" }, { status: 404 })
    }

    if (!actor.isAdmin && (existing.user_id !== actor.user.id || !canAccessCompany(actor, existing.company_id))) {
      return NextResponse.json({ error: "No tienes acceso a este evento" }, { status: 403 })
    }

    const { error } = await actor.client.from("calendar_events").delete().eq("id", id)

    if (error) {
      console.error("Error deleting calendar event:", error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ message: "Event deleted successfully." }, { status: 200 })
  } catch (error: any) {
    console.error("Unexpected error in DELETE /api/calendar/[id]:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}
