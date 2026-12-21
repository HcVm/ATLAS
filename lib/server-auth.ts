import "server-only"
import { NextResponse } from "next/server"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"

export interface AuthenticatedActor {
  client: Awaited<ReturnType<typeof createAuthenticatedServerClient>>
  user: { id: string; email?: string | null }
  profile: {
    id: string
    role: string | null
    company_id: string | null
    department_id: string | null
  }
  isAdmin: boolean
  departmentName: string | null
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value)
}

export function sanitizePostgrestSearch(input: string): string {
  return input
    .replace(/[,()*\\"'`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export async function getAuthenticatedActor(): Promise<AuthenticatedActor | null> {
  const client = await createAuthenticatedServerClient()
  const {
    data: { user },
    error,
  } = await client.auth.getUser()
  if (error || !user) return null

  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("id, role, company_id, department_id, departments!profiles_department_id_fkey(name)")
    .eq("id", user.id)
    .maybeSingle()

  if (profileError || !profile) return null

  const dept = (profile as { departments?: { name?: string | null } | { name?: string | null }[] | null }).departments
  const departmentName = Array.isArray(dept) ? dept[0]?.name ?? null : dept?.name ?? null

  return {
    client,
    user: { id: user.id, email: user.email ?? null },
    profile: {
      id: profile.id,
      role: profile.role ?? null,
      company_id: profile.company_id ?? null,
      department_id: profile.department_id ?? null,
    },
    isAdmin: profile.role === "admin",
    departmentName,
  }
}

export function canAccessCompany(actor: AuthenticatedActor, companyId: string | null | undefined): boolean {
  if (actor.isAdmin) return true
  return Boolean(actor.profile.company_id && companyId && actor.profile.company_id === companyId)
}

export function resolveScopedCompanyId(
  actor: AuthenticatedActor,
  requestedCompanyId?: string | null,
): { companyId: string | null; error?: NextResponse } {
  const normalized =
    requestedCompanyId && requestedCompanyId !== "null" && requestedCompanyId !== "undefined"
      ? requestedCompanyId
      : null

  if (actor.isAdmin) {
    return { companyId: normalized ?? actor.profile.company_id ?? null }
  }

  if (!actor.profile.company_id) {
    return {
      companyId: null,
      error: NextResponse.json({ error: "Usuario sin empresa asignada" }, { status: 403 }),
    }
  }

  if (normalized && normalized !== actor.profile.company_id) {
    return {
      companyId: null,
      error: NextResponse.json({ error: "Acceso denegado a otra empresa" }, { status: 403 }),
    }
  }

  return { companyId: actor.profile.company_id }
}
