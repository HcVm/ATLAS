import { type NextRequest, NextResponse } from "next/server"
import { canAccessCompany, getAuthenticatedActor, isValidUuid } from "@/lib/server-auth"

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const { id } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID de departamento inválido" }, { status: 400 })
  }

  try {
    const { data, error } = await actor.client
      .from("departments")
      .select("*")
      .eq("id", id)
      .maybeSingle()

    if (error) {
      console.error("Supabase error fetching department:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    if (!data || !canAccessCompany(actor, data.company_id)) {
      return NextResponse.json({ error: "Departamento no encontrado" }, { status: 404 })
    }

    return NextResponse.json(data)
  } catch (error: any) {
    console.error("Unexpected error in GET /api/departments/[id]:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  if (!actor.isAdmin && actor.profile.role !== "supervisor") {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 })
  }

  const { id } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID de departamento inválido" }, { status: 400 })
  }

  try {
    const body = await request.json()
    const { name, description, color } = body

    if (!name || !color) {
      return NextResponse.json({ error: "Nombre y color son requeridos" }, { status: 400 })
    }

    const { data: existingDept, error: checkError } = await actor.client
      .from("departments")
      .select("id, company_id")
      .eq("id", id)
      .maybeSingle()

    if (checkError) {
      console.error("Error checking department existence:", checkError)
      return NextResponse.json({ error: checkError.message }, { status: 500 })
    }

    if (!existingDept) {
      return NextResponse.json({ error: "Departamento no encontrado" }, { status: 404 })
    }

    if (!canAccessCompany(actor, existingDept.company_id)) {
      return NextResponse.json({ error: "Acceso denegado a otra empresa" }, { status: 403 })
    }

    const updateData = {
      name,
      description: description || null,
      color,
      updated_at: new Date().toISOString(),
    }

    const { data: updatedDept, error: updateError } = await actor.client
      .from("departments")
      .update(updateData)
      .eq("id", id)
      .select("*")
      .maybeSingle()

    if (updateError) {
      console.error("Error updating department:", updateError)
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    if (!updatedDept) {
      return NextResponse.json({ error: "No se pudo actualizar el departamento" }, { status: 403 })
    }

    return NextResponse.json(updatedDept)
  } catch (error: any) {
    console.error("Unexpected error in PUT /api/departments/[id]:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getAuthenticatedActor()
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  if (!actor.isAdmin && actor.profile.role !== "supervisor") {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 })
  }

  const { id } = await params
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID de departamento inválido" }, { status: 400 })
  }

  try {
    const { data: existingDept, error: checkError } = await actor.client
      .from("departments")
      .select("id, company_id")
      .eq("id", id)
      .maybeSingle()

    if (checkError) {
      console.error("Error checking department existence:", checkError)
      return NextResponse.json({ error: checkError.message }, { status: 500 })
    }

    if (!existingDept) {
      return NextResponse.json({ error: "Departamento no encontrado" }, { status: 404 })
    }

    if (!canAccessCompany(actor, existingDept.company_id)) {
      return NextResponse.json({ error: "Acceso denegado a otra empresa" }, { status: 403 })
    }

    const { error } = await actor.client.from("departments").delete().eq("id", id)

    if (error) {
      console.error("Error deleting department:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("Unexpected error in DELETE /api/departments/[id]:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
