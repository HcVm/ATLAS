import { type NextRequest, NextResponse } from "next/server"
import { getAuthenticatedActor, resolveScopedCompanyId } from "@/lib/server-auth"

export async function GET(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  try {
    const requestedCompanyId = request.nextUrl.searchParams.get("companyId") || request.nextUrl.searchParams.get("company_id")
    const scoped = resolveScopedCompanyId(actor, requestedCompanyId)
    if (scoped.error) return scoped.error

    let query = actor.client.from("departments").select("*").order("name")
    if (scoped.companyId && (requestedCompanyId || !actor.isAdmin)) {
      query = query.eq("company_id", scoped.companyId)
    }

    const { data, error } = await query

    if (error) {
      console.error("Error fetching departments:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data)
  } catch (error: any) {
    console.error("Unexpected error in GET /api/departments:", error)
    return NextResponse.json({ error: "Error al obtener departamentos" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  if (!actor.isAdmin && actor.profile.role !== "supervisor") {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { name, description, color, company_id } = body

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: "Nombre requerido" }, { status: 400 })
    }

    const scoped = resolveScopedCompanyId(actor, company_id)
    if (scoped.error) return scoped.error
    if (!scoped.companyId) {
      return NextResponse.json({ error: "company_id es requerido" }, { status: 400 })
    }

    const { data, error } = await actor.client
      .from("departments")
      .insert({
        name: String(name).trim(),
        description: description || null,
        color: color || null,
        company_id: scoped.companyId,
      })
      .select()
      .single()

    if (error) {
      console.error("Error creating department:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(data)
  } catch (error: any) {
    console.error("Unexpected error in POST /api/departments:", error)
    return NextResponse.json({ error: "Error al crear departamento" }, { status: 500 })
  }
}
