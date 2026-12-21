import { type NextRequest, NextResponse } from "next/server"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"
import { sanitizePostgrestSearch } from "@/lib/server-auth"

export async function GET(request: NextRequest) {
  try {
    const supabase = await createAuthenticatedServerClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const sanitized = sanitizePostgrestSearch(searchParams.get("q") || "")

    if (!sanitized) {
      return NextResponse.json({ users: [] })
    }

    // RLS (atlas_profile_scope) aísla los perfiles por empresa salvo para admin global.
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, avatar_url, email, company_id, companies(name, code, color)")
      .neq("id", user.id)
      .or(`full_name.ilike.%${sanitized}%,email.ilike.%${sanitized}%`)
      .limit(20)

    if (error) {
      console.error("Error searching users:", error)
      throw error
    }

    return NextResponse.json({ users: data || [] })
  } catch (error: any) {
    console.error("Search users error:", error)
    return NextResponse.json({ error: error.message || "Error al buscar usuarios" }, { status: 500 })
  }
}
