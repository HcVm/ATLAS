// API Route para limpiar mensajes expirados

import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { isAuthorizedAutomationRequest } from "@/lib/automation-engine"

function authorized(request: Request) {
  return isAuthorizedAutomationRequest({
    authorizationHeader: request.headers.get("authorization"),
    cronSecret: process.env.CRON_SECRET,
  })
}

function presenceCutoff() {
  return new Date(Date.now() - 180_000).toISOString()
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const { data: deletedMessages, error: deleteError } = await supabaseAdmin
      .from("chat_messages")
      .delete()
      .lt("expires_at", new Date().toISOString())
      .select("id")

    if (deleteError) {
      console.error("Error deleting expired messages:", deleteError)
      return NextResponse.json({ error: deleteError.message }, { status: 500 })
    }

    const deletedCount = deletedMessages?.length || 0

    const { data: allConversations, error: convError } = await supabaseAdmin.from("chat_conversations").select("id")

    if (!convError && allConversations) {
      for (const conv of allConversations) {
        const { count } = await supabaseAdmin
          .from("chat_messages")
          .select("id", { count: "exact", head: true })
          .eq("conversation_id", conv.id)

        if (count === 0) {
          await supabaseAdmin.from("chat_participants").delete().eq("conversation_id", conv.id)
          await supabaseAdmin.from("chat_conversations").delete().eq("id", conv.id)
        }
      }
    }

    await supabaseAdmin.from("chat_user_presence").update({ is_online: false }).lt("last_seen", presenceCutoff())

    return NextResponse.json({
      success: true,
      deleted_messages: deletedCount,
      timestamp: new Date().toISOString(),
    })
  } catch (error: any) {
    console.error("Error in chat cleanup:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    const { count: expiringCount } = await supabaseAdmin
      .from("chat_messages")
      .select("id", { count: "exact", head: true })
      .lt("expires_at", tomorrow)

    const { count: totalCount } = await supabaseAdmin.from("chat_messages").select("id", { count: "exact", head: true })

    const { count: conversationsCount } = await supabaseAdmin
      .from("chat_conversations")
      .select("id", { count: "exact", head: true })

    const { count: onlineCount } = await supabaseAdmin
      .from("chat_user_presence")
      .select("user_id", { count: "exact", head: true })
      .eq("is_online", true)
      .gte("last_seen", presenceCutoff())

    return NextResponse.json({
      status: "healthy",
      stats: {
        total_messages: totalCount || 0,
        expiring_soon: expiringCount || 0,
        active_conversations: conversationsCount || 0,
        online_users: onlineCount || 0,
      },
      retention_days: 7,
      timestamp: new Date().toISOString(),
    })
  } catch (error: any) {
    console.error("Error getting chat stats:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
