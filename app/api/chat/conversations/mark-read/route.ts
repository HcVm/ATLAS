import { type NextRequest, NextResponse } from "next/server"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"
import { createAdminClient } from "@/lib/supabase-admin"

export async function POST(request: NextRequest) {
  try {
    const supabase = await createAuthenticatedServerClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 })
    }

    const body = await request.json()

    const { conversation_id } = body

    if (!conversation_id) {
      return NextResponse.json({ error: "conversation_id es requerido" }, { status: 400 })
    }

    // Usar admin client para actualizar
    const adminClient = createAdminClient()

    const { data, error } = await adminClient
      .from("chat_participants")
      .update({ last_read_at: new Date().toISOString() })
      .eq("conversation_id", conversation_id)
      .eq("user_id", user.id)
      .eq("is_active", true)
      .select("id").maybeSingle()

    if (error) {
      console.error("[v0] Error marking as read:", error)
      throw error
    }

    if (!data) return NextResponse.json({ error: "Conversación no disponible" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("[v0] Mark read error:", error)
    return NextResponse.json({ error: error.message || "Error al marcar como leído" }, { status: 500 })
  }
}
