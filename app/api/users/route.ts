import { checkPwnedPassword, LEAKED_PASSWORD_ERROR, passwordError } from "@/lib/password-policy"
import { type NextRequest, NextResponse } from "next/server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { requireAdmin } from "@/lib/require-admin"
import { getAuthenticatedActor, isValidUuid, resolveScopedCompanyId } from "@/lib/server-auth"
import { z } from "zod"

const userSchema = z.object({
  email: z.string().email(),
  password: z.string().superRefine((value, ctx) => {
    const message = passwordError(value)
    if (message) ctx.addIssue({ code: "custom", message })
  }).optional(),
  fullName: z.string().min(1),
  departmentId: z.string().uuid(),
  companyId: z.string().uuid().nullable().optional(),
  phone: z.string().nullable().optional(),
  role: z.enum(["admin", "supervisor", "user", "support"]).optional(),
  id: z.string().uuid().optional(),
})

async function departmentMatchesCompany(departmentId: string, companyId?: string | null): Promise<boolean> {
  const { data: dept, error } = await supabaseAdmin
    .from("departments")
    .select("id, company_id")
    .eq("id", departmentId)
    .maybeSingle()
  if (error || !dept) return false
  if (!companyId) return true
  return dept.company_id === null || dept.company_id === companyId
}

// GET: listar usuarios (acotado por empresa salvo admin global)
export async function GET(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  const requestedCompanyId = request.nextUrl.searchParams.get("companyId")
  const scoped = resolveScopedCompanyId(actor, requestedCompanyId)
  if (scoped.error) return scoped.error

  let query = actor.client
    .from("profiles")
    .select(
      `*,
      departments!profiles_department_id_fkey (id, name),
      companies!profiles_company_id_fkey (id, name, code, color)`,
    )
    .order("created_at", { ascending: false })

  if (scoped.companyId && (requestedCompanyId || !actor.isAdmin)) {
    query = query.eq("company_id", scoped.companyId)
  }

  const { data, error } = await query

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ users: data })
}

// Las altas de usuarios requieren una sesión administrativa.
export async function POST(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const body = await request.json()
    const parsed = userSchema.safeParse(body)

    if (!parsed.success || !parsed.data.password) {
      return NextResponse.json({ error: parsed.success ? "Falta la contraseña" : parsed.error.format().password?._errors[0] || "Datos inválidos", issues: parsed.success ? undefined : parsed.error.format() }, { status: 400 })
    }

    const { email, password, fullName, departmentId, companyId, phone, role } = parsed.data

    const deptValid = await departmentMatchesCompany(departmentId, companyId ?? null)
    if (!deptValid) {
      return NextResponse.json({ error: "El departamento no existe o no pertenece a la empresa indicada" }, { status: 400 })
    }

    const pwned = await checkPwnedPassword(password)
    if (pwned.leaked) {
      return NextResponse.json({ error: LEAKED_PASSWORD_ERROR }, { status: 400 })
    }

    const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })

    if (createError) {
      console.error("Error creando usuario en Auth:", createError)
      return NextResponse.json({ error: `Error creando usuario: ${createError.message}` }, { status: 500 })
    }

    const { error: profileError } = await supabaseAdmin.from("profiles").insert({
      id: userData.user.id,
      email,
      full_name: fullName,
      role: (role || "user") as "admin" | "supervisor" | "user",
      department_id: departmentId,
      company_id: companyId ?? null,
      phone: phone || null,
    })

    if (profileError) {
      console.error("Error creando perfil:", profileError)
      await supabaseAdmin.auth.admin.deleteUser(userData.user.id)
      return NextResponse.json({ error: `Error creando perfil: ${profileError.message}` }, { status: 500 })
    }

    return NextResponse.json({ success: true, user: userData.user })
  } catch (error: any) {
    console.error("Error inesperado al crear usuario:", error)
    return NextResponse.json({ error: `Error inesperado: ${error.message}` }, { status: 500 })
  }
}

// PUT: actualizar usuario (solo admin)
export async function PUT(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }
  if (!actor.isAdmin) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 })
  }

  const body = await request.json()
  const parsed = userSchema.safeParse(body)
  if (!parsed.success || !parsed.data.id) {
    return NextResponse.json({ error: "Datos inválidos o falta ID" }, { status: 400 })
  }

  const { id, email, fullName, departmentId, companyId, phone, role } = parsed.data

  const deptValid = await departmentMatchesCompany(departmentId, companyId ?? null)
  if (!deptValid) {
    return NextResponse.json({ error: "El departamento no existe o no pertenece a la empresa indicada" }, { status: 400 })
  }

  const { error: updateError } = await supabaseAdmin
    .from("profiles")
    .update({
      email,
      full_name: fullName,
      department_id: departmentId,
      company_id: companyId || null,
      phone: phone || null,
      role: (role || "user") as "admin" | "supervisor" | "user",
    })
    .eq("id", id)

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}

// DELETE: eliminar usuario (solo admin, impide auto-eliminación)
export async function DELETE(request: NextRequest) {
  const actor = await getAuthenticatedActor()
  if (!actor) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }
  if (!actor.isAdmin) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 })
  }

  const body = await request.json()
  const { id } = body

  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Falta ID válido de usuario" }, { status: 400 })
  }

  if (id === actor.user.id) {
    return NextResponse.json({ error: "No puedes eliminar tu propia cuenta" }, { status: 400 })
  }

  const { error: deleteProfileError } = await supabaseAdmin.from("profiles").delete().eq("id", id)
  if (deleteProfileError) {
    return NextResponse.json({ error: deleteProfileError.message }, { status: 500 })
  }

  const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(id)
  if (deleteAuthError) {
    return NextResponse.json({ error: deleteAuthError.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
