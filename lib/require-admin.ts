import "server-only"
import { NextResponse } from "next/server"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"

// Validar la sesión y el perfil antes de usar un cliente con privilegios.
export async function requireAdmin() {
  const client = await createAuthenticatedServerClient()
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user) {
    return NextResponse.json({ error: "Sesión requerida" }, { status: 401 })
  }
  const { data: profile, error: lookupError } = await client
    .from("profiles").select("role").eq("id", user.id).single()
  if (lookupError || profile?.role !== "admin") {
    return NextResponse.json({ error: "Se requiere un administrador" }, { status: 403 })
  }
  return null
}
