import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import {
  addDaysToDateString,
  getLimaDateTimeParts,
  isAuthorizedAutomationRequest,
} from "@/lib/automation-engine"

async function checkAdminOrSupervisorSession(): Promise<{ role: string | null; companyId: string | null }> {
  try {
    const cookieStore = await cookies()
    const authClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll() {
            // Read-only inside route authorization check
          },
        },
      },
    )
    const { data: authData } = await authClient.auth.getUser()
    if (!authData.user) return { role: null, companyId: null }
    const { data: profile } = await authClient
      .from("profiles")
      .select("role, company_id")
      .eq("id", authData.user.id)
      .maybeSingle()
    return { role: profile?.role ?? null, companyId: profile?.company_id ?? null }
  } catch {
    return { role: null, companyId: null }
  }
}

export async function GET(request: NextRequest) {
  const authorizationHeader = request.headers.get("authorization")
  const hasSecretMatch = isAuthorizedAutomationRequest({
    authorizationHeader,
    cronSecret: process.env.CRON_SECRET,
  })
  const session = hasSecretMatch ? { role: null, companyId: null } : await checkAdminOrSupervisorSession()
  const userRole = session.role

  if (
    !isAuthorizedAutomationRequest({
      authorizationHeader,
      cronSecret: process.env.CRON_SECRET,
      userRole,
    })
  ) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  // Un supervisor solo puede ejecutar recordatorios de calendario sobre su propia empresa.
  const scopedCompanyId = !hasSecretMatch && userRole === "supervisor" ? session.companyId : null
  if (!hasSecretMatch && userRole === "supervisor" && !scopedCompanyId) {
    return NextResponse.json({ error: "Supervisor sin empresa asignada" }, { status: 403 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { error: "Configuración de servidor incompleta para automatización" },
      { status: 500 },
    )
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })

  try {
    const { date: todayLima } = getLimaDateTimeParts()
    const tomorrowLima = addDaysToDateString(todayLima, 1)

    let query = supabaseAdmin
      .from("calendar_events")
      .select("id, user_id, company_id, title, description, event_date")
      .or(`event_date.eq.${todayLima},event_date.eq.${tomorrowLima}`)
      .eq("is_completed", false)
      .eq("notification_sent", false)
    if (scopedCompanyId) query = query.eq("company_id", scopedCompanyId)
    const { data: upcomingEvents, error } = await query

    if (error) {
      console.error("Error fetching upcoming calendar events:", error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    if (!upcomingEvents || upcomingEvents.length === 0) {
      return NextResponse.json({
        dateLima: todayLima,
        processed: 0,
        message: "No hay eventos próximos pendientes de notificación.",
      })
    }

    const notificationsToInsert = upcomingEvents.map((event) => {
      const eventDay = String(event.event_date || "").slice(0, 10)
      return {
        user_id: event.user_id,
        title: eventDay === todayLima ? "¡Evento para hoy!" : "Evento próximo mañana",
        message: `"${event.title}" - ${event.description || "Sin descripción"}`,
        type: "calendar_event_reminder",
        related_id: event.id,
        company_id: event.company_id || null,
        read: false,
      }
    })

    const { error: insertError } = await supabaseAdmin
      .from("notifications")
      .insert(notificationsToInsert)

    if (insertError) {
      console.error("Error batch inserting notifications:", insertError)
      throw insertError
    }

    const eventIds = upcomingEvents.map((e) => e.id)
    const { error: updateError } = await supabaseAdmin
      .from("calendar_events")
      .update({ notification_sent: true })
      .in("id", eventIds)

    if (updateError) {
      console.error("Error batch updating calendar events:", updateError)
      throw updateError
    }

    return NextResponse.json({
      dateLima: todayLima,
      processed: upcomingEvents.length,
      message: `Se procesaron ${upcomingEvents.length} evento(s) próximos para notificación.`,
    })
  } catch (error: any) {
    console.error("Unexpected error in /api/check-calendar-notifications:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}
