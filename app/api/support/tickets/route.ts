import { type NextRequest, NextResponse } from "next/server"
import { getAuthenticatedActor, resolveScopedCompanyId } from "@/lib/server-auth"

export async function GET(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  try {
    const { searchParams } = new URL(request.url)
    const status = searchParams.get("status")
    const priority = searchParams.get("priority")
    const category = searchParams.get("category")
    const userId = searchParams.get("userId")
    const requestedCompanyId = searchParams.get("companyId")

    const scoped = resolveScopedCompanyId(actor, requestedCompanyId)
    if (scoped.error) return scoped.error

    let query = actor.client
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
      .order("created_at", { ascending: false })

    if (scoped.companyId && (requestedCompanyId || !actor.isAdmin)) {
      query = query.eq("company_id", scoped.companyId)
    }

    if (status && status !== "all") {
      query = query.eq("status", status)
    }

    if (priority && priority !== "all") {
      query = query.eq("priority", priority)
    }

    if (category && category !== "all") {
      query = query.eq("category", category)
    }

    if (userId) {
      query = query.eq("created_by", userId)
    }

    const { data, error } = await query

    if (error) {
      console.error("Error fetching tickets:", error)
      return NextResponse.json({ error: "Error al obtener tickets" }, { status: 500 })
    }

    return NextResponse.json(data)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  try {
    const body = await request.json()
    const { title, description, priority, category, company_id } = body

    if (!title || !description) {
      return NextResponse.json({ error: "Faltan campos requeridos" }, { status: 400 })
    }

    const scoped = resolveScopedCompanyId(actor, company_id)
    if (scoped.error) return scoped.error
    if (!scoped.companyId) {
      return NextResponse.json({ error: "company_id es requerido" }, { status: 400 })
    }

    const { data, error } = await actor.client
      .from("support_tickets")
      .insert({
        title: String(title).trim(),
        description: String(description).trim(),
        priority: priority || "medium",
        category: category || "other",
        created_by: actor.user.id,
        company_id: scoped.companyId,
        status: "open",
        ticket_number: `TK-${Date.now().toString(36).toUpperCase()}`,
      })
      .select(`
        *,
        profiles!support_tickets_created_by_fkey (
          full_name,
          avatar_url
        )
      `)
      .single()

    if (error) {
      console.error("Error creating ticket:", error)
      return NextResponse.json({ error: "Error al crear ticket" }, { status: 500 })
    }

    try {
      const { data: companyUsers } = await actor.client
        .from("profiles")
        .select("id, role, departments!profiles_department_id_fkey(name)")
        .eq("company_id", scoped.companyId)

      const techUsers = (companyUsers || []).filter((u: any) => {
        const dept = Array.isArray(u.departments) ? u.departments[0] : u.departments
        return u.role === "admin" || dept?.name === "Tecnología"
      })

      if (techUsers.length > 0) {
        await actor.client.from("notifications").insert(
          techUsers.map((u: any) => ({
            user_id: u.id,
            company_id: scoped.companyId,
            title: "Nuevo ticket de soporte",
            message: `Se ha creado un nuevo ticket: ${String(title).trim()}`,
            type: "support_ticket_created",
            related_id: data.id,
            read: false,
          })),
        )
      }
    } catch (notificationError) {
      console.error("Error sending notifications:", notificationError)
    }

    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
