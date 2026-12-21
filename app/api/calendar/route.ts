import { type NextRequest, NextResponse } from "next/server"
import { getAuthenticatedActor, isValidUuid, resolveScopedCompanyId } from "@/lib/server-auth"

export async function GET(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const requestedUserId = searchParams.get("userId")
  const requestedCompanyId = searchParams.get("companyId")
  const startDate = searchParams.get("startDate")
  const endDate = searchParams.get("endDate")

  if (!startDate || !endDate) {
    return NextResponse.json({ error: "Start date and end date are required." }, { status: 400 })
  }

  const targetUserId = actor.isAdmin && requestedUserId && isValidUuid(requestedUserId) ? requestedUserId : actor.user.id
  if (requestedUserId && requestedUserId !== actor.user.id && !actor.isAdmin) {
    return NextResponse.json({ error: "No tienes acceso al calendario de otro usuario" }, { status: 403 })
  }

  const scoped = resolveScopedCompanyId(actor, requestedCompanyId)
  if (scoped.error) return scoped.error

  try {
    let query = actor.client
      .from("calendar_events")
      .select("*")
      .eq("user_id", targetUserId)
      .gte("event_date", startDate)
      .lte("event_date", endDate)
      .order("event_date", { ascending: true })
      .order("created_at", { ascending: true })

    if (scoped.companyId && (requestedCompanyId || !actor.isAdmin)) {
      query = query.eq("company_id", scoped.companyId)
    }

    const { data, error } = await query

    if (error) {
      console.error("Error fetching calendar events:", error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data)
  } catch (error: any) {
    console.error("Unexpected error in GET /api/calendar:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const { userId: requestedUserId, companyId, title, description, eventDate, importance, isCompleted } = await request.json()

  if (!title || !eventDate) {
    return NextResponse.json({ error: "Title and event date are required." }, { status: 400 })
  }

  const targetUserId = actor.isAdmin && requestedUserId && isValidUuid(requestedUserId) ? requestedUserId : actor.user.id
  if (requestedUserId && requestedUserId !== actor.user.id && !actor.isAdmin) {
    return NextResponse.json({ error: "No puedes crear eventos para otro usuario" }, { status: 403 })
  }

  const scoped = resolveScopedCompanyId(actor, companyId)
  if (scoped.error) return scoped.error

  try {
    const { data, error } = await actor.client
      .from("calendar_events")
      .insert({
        user_id: targetUserId,
        company_id: scoped.companyId,
        title,
        description,
        event_date: eventDate,
        importance: importance || "medium",
        is_completed: isCompleted || false,
        notification_sent: false,
      })
      .select()
      .single()

    if (error) {
      console.error("Error creating calendar event:", error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await actor.client.from("notifications").insert({
      user_id: targetUserId,
      company_id: scoped.companyId,
      title: "Nuevo Evento Creado",
      message: `Has creado el evento: "${title}" para el ${eventDate}.`,
      type: "calendar_event_created",
      related_id: data.id,
      read: false,
    })

    return NextResponse.json(data, { status: 201 })
  } catch (error: any) {
    console.error("Unexpected error in POST /api/calendar:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}
