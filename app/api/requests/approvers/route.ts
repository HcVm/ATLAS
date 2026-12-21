import { type NextRequest, NextResponse } from "next/server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { canAccessCompany, getAuthenticatedActor, isValidUuid, resolveScopedCompanyId } from "@/lib/server-auth"

function canManageApprovers(actor: Awaited<ReturnType<typeof getAuthenticatedActor>>): boolean {
  if (!actor) return false
  return actor.isAdmin || actor.profile.role === "supervisor" || actor.departmentName === "Recursos Humanos"
}

export async function POST(request: NextRequest) {
  try {
    const actor = await getAuthenticatedActor()
    if (!actor) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }
    if (!canManageApprovers(actor)) {
      return NextResponse.json({ error: "Permisos insuficientes para gestionar aprobadores" }, { status: 403 })
    }

    const body = await request.json()
    const { company_id, approver_user_id, department_id, request_types, is_active } = body

    if (!isValidUuid(company_id) || !isValidUuid(approver_user_id) || !Array.isArray(request_types) || request_types.length === 0) {
      return NextResponse.json(
        { error: "Faltan campos requeridos: company_id, approver_user_id, request_types" },
        { status: 400 },
      )
    }

    if (!canAccessCompany(actor, company_id)) {
      return NextResponse.json({ error: "Acceso denegado a otra empresa" }, { status: 403 })
    }

    if (department_id !== null && department_id !== undefined && department_id !== "") {
      if (!isValidUuid(department_id)) {
        return NextResponse.json({ error: "department_id inválido" }, { status: 400 })
      }
      const { data: dept, error: deptError } = await supabaseAdmin
        .from("departments")
        .select("id, company_id")
        .eq("id", department_id)
        .maybeSingle()
      if (deptError || !dept || dept.company_id !== company_id) {
        return NextResponse.json({ error: "El departamento no pertenece a la empresa indicada" }, { status: 400 })
      }
    }

    const { data: approverUser, error: userError } = await supabaseAdmin
      .from("profiles")
      .select("id, role, company_id")
      .eq("id", approver_user_id)
      .maybeSingle()

    if (userError || !approverUser) {
      return NextResponse.json({ error: "Usuario aprobador no encontrado" }, { status: 404 })
    }

    if (!["supervisor", "admin"].includes(approverUser.role || "")) {
      return NextResponse.json(
        { error: "El usuario debe tener rol de supervisor o admin para ser aprobador" },
        { status: 400 },
      )
    }

    if (approverUser.role !== "admin" && approverUser.company_id !== company_id) {
      return NextResponse.json(
        { error: "El aprobador debe pertenecer a la misma empresa o ser administrador global" },
        { status: 403 },
      )
    }

    const normalizedDeptId = department_id || null
    let duplicateQuery = supabaseAdmin
      .from("request_approvers")
      .select("id")
      .eq("company_id", company_id)
      .eq("approver_user_id", approver_user_id)
    duplicateQuery = normalizedDeptId
      ? duplicateQuery.eq("department_id", normalizedDeptId)
      : duplicateQuery.is("department_id", null)

    const { data: existingApprover } = await duplicateQuery.maybeSingle()

    if (existingApprover) {
      return NextResponse.json({ error: "Ya existe un aprobador para este usuario y departamento" }, { status: 409 })
    }

    const { data: newApprover, error: insertError } = await supabaseAdmin
      .from("request_approvers")
      .insert({
        company_id,
        approver_user_id,
        department_id: normalizedDeptId,
        request_types,
        is_active: is_active !== undefined ? is_active : true,
      })
      .select(`
        *,
        profiles!request_approvers_approver_user_id_fkey(full_name),
        departments(name)
      `)
      .single()

    if (insertError) {
      console.error("Error creating approver:", insertError)
      return NextResponse.json({ error: "Error al crear el aprobador" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: {
        ...newApprover,
        approver_name: newApprover.profiles?.full_name || "Usuario Desconocido",
        department_name: newApprover.departments?.name,
      },
    })
  } catch (error) {
    console.error("Error in POST /api/requests/approvers:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const actor = await getAuthenticatedActor()
    if (!actor) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const requestedCompanyId = searchParams.get("company_id")
    const scoped = resolveScopedCompanyId(actor, requestedCompanyId)
    if (scoped.error) return scoped.error

    let query = actor.client
      .from("request_approvers")
      .select(`
        *,
        profiles!request_approvers_approver_user_id_fkey(full_name),
        departments(name)
      `)
      .eq("is_active", true)

    if (scoped.companyId && (requestedCompanyId || !actor.isAdmin)) {
      query = query.eq("company_id", scoped.companyId)
    }

    const { data, error } = await query

    if (error) {
      console.error("Error fetching approvers:", error)
      return NextResponse.json({ error: "Error al obtener aprobadores" }, { status: 500 })
    }

    const approvers =
      data?.map((approver) => ({
        ...approver,
        approver_name: approver.profiles?.full_name || "Usuario Desconocido",
        department_name: approver.departments?.name,
      })) || []

    return NextResponse.json({ success: true, data: approvers })
  } catch (error) {
    console.error("Error in GET /api/requests/approvers:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const actor = await getAuthenticatedActor()
    if (!actor) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }
    if (!canManageApprovers(actor)) {
      return NextResponse.json({ error: "Permisos insuficientes para gestionar aprobadores" }, { status: 403 })
    }

    const body = await request.json()
    const { id, approver_user_id, department_id, request_types, is_active } = body

    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "ID del aprobador es requerido" }, { status: 400 })
    }

    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("request_approvers")
      .select("id, company_id")
      .eq("id", id)
      .maybeSingle()

    if (fetchError || !existing) {
      return NextResponse.json({ error: "Aprobador no encontrado" }, { status: 404 })
    }

    if (!canAccessCompany(actor, existing.company_id)) {
      return NextResponse.json({ error: "Acceso denegado a otra empresa" }, { status: 403 })
    }

    if (approver_user_id !== undefined) {
      if (!isValidUuid(approver_user_id)) {
        return NextResponse.json({ error: "approver_user_id inválido" }, { status: 400 })
      }
      const { data: approverUser, error: userError } = await supabaseAdmin
        .from("profiles")
        .select("id, role, company_id")
        .eq("id", approver_user_id)
        .maybeSingle()
      if (userError || !approverUser) {
        return NextResponse.json({ error: "Usuario aprobador no encontrado" }, { status: 404 })
      }
      if (!["supervisor", "admin"].includes(approverUser.role || "")) {
        return NextResponse.json({ error: "El usuario debe tener rol de supervisor o admin" }, { status: 400 })
      }
      if (approverUser.role !== "admin" && approverUser.company_id !== existing.company_id) {
        return NextResponse.json({ error: "El aprobador debe pertenecer a la misma empresa o ser admin" }, { status: 403 })
      }
    }

    if (department_id !== null && department_id !== undefined && department_id !== "") {
      if (!isValidUuid(department_id)) {
        return NextResponse.json({ error: "department_id inválido" }, { status: 400 })
      }
      const { data: dept, error: deptError } = await supabaseAdmin
        .from("departments")
        .select("id, company_id")
        .eq("id", department_id)
        .maybeSingle()
      if (deptError || !dept || dept.company_id !== existing.company_id) {
        return NextResponse.json({ error: "El departamento no pertenece a la empresa del aprobador" }, { status: 400 })
      }
    }

    const { data: updatedApprover, error: updateError } = await supabaseAdmin
      .from("request_approvers")
      .update({
        approver_user_id,
        department_id: department_id || null,
        request_types,
        is_active,
      })
      .eq("id", id)
      .eq("company_id", existing.company_id)
      .select(`
        *,
        profiles!request_approvers_approver_user_id_fkey(full_name),
        departments(name)
      `)
      .single()

    if (updateError) {
      console.error("Error updating approver:", updateError)
      return NextResponse.json({ error: "Error al actualizar el aprobador" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: {
        ...updatedApprover,
        approver_name: updatedApprover.profiles?.full_name || "Usuario Desconocido",
        department_name: updatedApprover.departments?.name,
      },
    })
  } catch (error) {
    console.error("Error in PUT /api/requests/approvers:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
