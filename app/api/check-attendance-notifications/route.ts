import { absenceDate, attendanceExclusions } from "@/lib/attendance-alerts"
import { readRows } from "@/lib/list-reads"
import { type NextRequest, NextResponse } from "next/server"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import {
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

  // Un supervisor solo puede ejecutar notificaciones sobre su propia empresa.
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
    const now = new Date()
    const { date: todayLima, hour: currentHour, minute: currentMinute } = getLimaDateTimeParts(now)
    const summary = {
      dateLima: todayLima,
      hourLima: currentHour,
      minuteLima: currentMinute,
      lateNotifications: 0,
      missingNotifications: 0,
      incompleteNotifications: 0,
    }

    if (currentHour >= 8 && currentHour <= 19) {
      summary.lateNotifications = await checkLateArrivals(supabaseAdmin, todayLima, scopedCompanyId)
    }

    if (absenceDate(now) && currentHour <= 18) {
      summary.missingNotifications = await checkMissingAttendance(supabaseAdmin, todayLima, scopedCompanyId)
      summary.incompleteNotifications = await checkIncompleteAttendance(supabaseAdmin, todayLima, scopedCompanyId)
    }

    return NextResponse.json({
      message: "Control diario de asistencia ejecutado en hora de Lima.",
      ...summary,
    })
  } catch (error: any) {
    console.error("Error in attendance notifications check:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}

async function checkLateArrivals(supabaseAdmin: SupabaseClient, todayLima: string, companyId: string | null): Promise<number> {
  let query = supabaseAdmin
    .from("attendance")
    .select("id, user_id, company_id, check_in_time, late_minutes, late_notification_sent")
    .eq("attendance_date", todayLima)
    .eq("is_late", true)
    .eq("late_notification_sent", false)
  if (companyId) query = query.eq("company_id", companyId)
  const { data: lateArrivals, error } = await query

  if (error) throw error
  if (!lateArrivals || lateArrivals.length === 0) return 0

  const notifications = lateArrivals.map((att) => ({
    user_id: att.user_id,
    company_id: att.company_id,
    title: "Justificación de Tardanza Requerida",
    message: `Se registró una tardanza de ${att.late_minutes ?? 0} minutos el ${todayLima}. Presenta tu justificación dentro de las próximas 24 horas.`,
    type: "attendance_late",
    related_id: att.id,
    read: false,
  }))

  const { error: insertError } = await supabaseAdmin.from("notifications").insert(notifications)
  if (insertError) throw insertError

  const ids = lateArrivals.map((att) => att.id)
  const { error: updateError } = await supabaseAdmin
    .from("attendance")
    .update({ late_notification_sent: true })
    .in("id", ids)
  if (updateError) throw updateError

  return notifications.length
}

async function checkMissingAttendance(supabaseAdmin: SupabaseClient, todayLima: string, companyId: string | null): Promise<number> {
  const [employees, excluded] = await Promise.all([
    readRows<{ id: string; company_id: string | null }>((from, to) => {
      let query = supabaseAdmin.from("profiles").select("id, company_id").neq("role", "admin")
      if (companyId) query = query.eq("company_id", companyId)
      return query.order("id").range(from, to)
    }),
    attendanceExclusions(supabaseAdmin, todayLima),
  ])
  const toNotify = employees.filter(emp => !excluded.has(emp.id))
  if (toNotify.length === 0) return 0

  const notifications = toNotify.map((emp) => ({
    user_id: emp.id,
    company_id: emp.company_id,
    title: "Justificación de Ausencia Requerida",
    message: `No se registró tu marcación de asistencia el ${todayLima}. Presenta una justificación en el módulo de solicitudes.`,
    type: "attendance_missing",
    read: false,
  }))

  const { error: insertError } = await supabaseAdmin.from("notifications").insert(notifications)
  if (insertError) throw insertError

  return notifications.length
}

async function checkIncompleteAttendance(supabaseAdmin: SupabaseClient, todayLima: string, companyId: string | null): Promise<number> {
  let query = supabaseAdmin
    .from("attendance")
    .select("id, user_id, company_id, check_in_time, check_out_time, incomplete_notification_sent")
    .eq("attendance_date", todayLima)
    .not("check_in_time", "is", null)
    .is("check_out_time", null)
    .eq("incomplete_notification_sent", false)
  if (companyId) query = query.eq("company_id", companyId)
  const { data: incomplete, error } = await query

  if (error) throw error
  if (!incomplete || incomplete.length === 0) return 0

  const notifications = incomplete.map((att) => ({
    user_id: att.user_id,
    company_id: att.company_id,
    title: "Recordatorio: Marcar Salida",
    message: `Has marcado entrada el ${todayLima} pero aún no registras salida. Recuerda completarla al finalizar tu jornada.`,
    type: "attendance_incomplete",
    related_id: att.id,
    read: false,
  }))

  const { error: insertError } = await supabaseAdmin.from("notifications").insert(notifications)
  if (insertError) throw insertError

  const ids = incomplete.map((att) => att.id)
  const { error: updateError } = await supabaseAdmin
    .from("attendance")
    .update({ incomplete_notification_sent: true })
    .in("id", ids)
  if (updateError) throw updateError

  return notifications.length
}
