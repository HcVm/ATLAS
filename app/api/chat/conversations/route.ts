// API para manejar conversaciones de chat

import { type NextRequest, NextResponse } from "next/server"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { isValidUuid } from "@/lib/server-auth"

// GET: Obtener conversaciones del usuario
export async function GET(request: NextRequest) {
  const supabase = await createAuthenticatedServerClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()


  if (authError || !user) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const client: SupabaseClient = supabaseAdmin
    const { data, error } = await client.rpc("atlas_chat_inbox", { p_user: user.id })
    if (error) throw error
    return NextResponse.json({ conversations: data ?? [] })
  } catch (error: any) {
    console.error("[v0] Error in GET conversations:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// POST: Crear nueva conversación
export async function POST(request: NextRequest) {
  const supabase = await createAuthenticatedServerClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { participant_ids, name } = body

    console.log("[v0] Creating conversation with participants:", participant_ids)

    if (!participant_ids || !Array.isArray(participant_ids) || participant_ids.length === 0) {
      return NextResponse.json({ error: "Se requiere al menos un participante" }, { status: 400 })
    }

    if (!participant_ids.every((id) => isValidUuid(id))) {
      return NextResponse.json({ error: "IDs de participantes inválidos" }, { status: 400 })
    }

    const uniqueOthers = [...new Set(participant_ids.filter((id) => id !== user.id))]
    if (uniqueOthers.length > 0) {
      // RLS (atlas_profile_scope) solo devuelve usuarios de la misma empresa salvo para admin global.
      const { data: visibleProfiles, error: visError } = await supabase
        .from("profiles")
        .select("id")
        .in("id", uniqueOthers)

      if (visError || !visibleProfiles || visibleProfiles.length !== uniqueOthers.length) {
        return NextResponse.json(
          { error: "No puedes iniciar conversaciones con usuarios fuera de tu empresa" },
          { status: 403 },
        )
      }
    }

    // Obtener el perfil del usuario para company_id
    const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

    if (participant_ids.length === 1) {
      const otherUserId = participant_ids[0]

      // Buscar conversaciones 1:1 existentes con una sola query optimizada
      const { data: existingConv } = await supabaseAdmin.rpc("find_existing_conversation", {
        p_user1_id: user.id,
        p_user2_id: otherUserId,
      })

      if (existingConv && existingConv.length > 0) {
        const conversationId = existingConv[0].id
        console.log("[v0] Found existing 1:1 conversation via RPC:", conversationId)

        const { data: deletion } = await supabaseAdmin
          .from("chat_conversation_deletions")
          .select("id")
          .eq("conversation_id", conversationId)
          .eq("user_id", user.id)
          .maybeSingle()

        if (deletion) {
          console.log("[v0] User had deleted this conversation, restoring it")
          await supabaseAdmin
            .from("chat_conversation_deletions")
            .delete()
            .eq("conversation_id", conversationId)
            .eq("user_id", user.id)
        }

        return NextResponse.json({
          conversation: { id: conversationId },
          existing: true,
        })
      }

      const { data: myParticipations } = await supabaseAdmin
        .from("chat_participants")
        .select("conversation_id")
        .eq("user_id", user.id)
        .eq("is_active", true)

      if (myParticipations && myParticipations.length > 0) {
        const myConversationIds = myParticipations.map((p) => p.conversation_id)

        const { data: conversations } = await supabaseAdmin
          .from("chat_conversations")
          .select("id, is_group")
          .in("id", myConversationIds)
          .eq("is_group", false)

        if (conversations) {
          for (const conv of conversations) {
            const { data: participants } = await supabaseAdmin
              .from("chat_participants")
              .select("user_id")
              .eq("conversation_id", conv.id)
              .eq("is_active", true)

            if (participants?.length === 2 && participants.some((p) => p.user_id === otherUserId)) {
              console.log("[v0] Found existing 1:1 conversation:", conv.id)

              const { data: deletion } = await supabaseAdmin
                .from("chat_conversation_deletions")
                .select("id")
                .eq("conversation_id", conv.id)
                .eq("user_id", user.id)
                .maybeSingle()

              if (deletion) {
                console.log("[v0] User had deleted this conversation, restoring it")
                await supabaseAdmin
                  .from("chat_conversation_deletions")
                  .delete()
                  .eq("conversation_id", conv.id)
                  .eq("user_id", user.id)
              }

              return NextResponse.json({
                conversation: { id: conv.id },
                existing: true,
              })
            }
          }
        }
      }
    }

    console.log("[v0] Creating new conversation with admin client")

    const { data: conversation, error: convError } = await supabaseAdmin
      .from("chat_conversations")
      .insert({
        name: name || null,
        is_group: participant_ids.length > 1,
        company_id: profile?.company_id || null,
        created_by: user.id,
      })
      .select()
      .single()

    if (convError) {
      console.error("[v0] Error creating conversation:", convError)
      throw convError
    }

    console.log("[v0] Conversation created:", conversation.id)

    const allParticipants = [...new Set([user.id, ...participant_ids])]
    const { error: partError } = await supabaseAdmin.from("chat_participants").insert(
      allParticipants.map((userId) => ({
        conversation_id: conversation.id,
        user_id: userId,
      })),
    )

    if (partError) {
      console.error("[v0] Error adding participants:", partError)
      throw partError
    }

    console.log("[v0] Participants added successfully")

    return NextResponse.json({ conversation, existing: false })
  } catch (error: any) {
    console.error("[v0] Error in POST conversation:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
