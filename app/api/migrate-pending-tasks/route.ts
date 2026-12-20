import { type NextRequest, NextResponse } from "next/server"
import { getLimaDateTimeParts, isAuthorizedAutomationRequest } from "@/lib/automation-engine"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"
import { v5 as uuid } from "uuid"
import { readRows } from "@/lib/list-reads"
import { createClient } from "@supabase/supabase-js"

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || "",
)

type Board = { id: string; company_id: string | null; board_date: string }
type PendingTask = {
  id: string; title: string; description: string | null; priority: string | null
  estimated_time: number | null; due_time: string | null; created_by: string
  assigned_by: string | null; status: string; task_boards: Board | Board[]
}

// The automatic call comes from the signed-in user's Tasks page. Attendance is
// handled independently by check-attendance-notifications.
export async function POST() {
  const client = await createAuthenticatedServerClient()
  const { data: session, error: authError } = await client.auth.getUser()
  if (authError || !session.user) return NextResponse.json({ error: "Sesión requerida" }, { status: 401 })
  const userId = session.user.id
  const { date } = getLimaDateTimeParts()
  let createdBoards = 0
  let migratedTasks = 0
  try {
    const tasks = await readRows<PendingTask>((from, to) =>
      client.from("tasks")
        .select(`id,title,description,priority,estimated_time,due_time,created_by,assigned_by,status,
          task_boards!tasks_board_id_fkey!inner(id,company_id,board_date)`)
        .eq("task_boards.user_id", userId)
        .lt("task_boards.board_date", date)
        .in("status", ["pending", "in_progress"])
        .order("created_at").order("id").range(from, to))

    const groups = new Map<string | null, { task: PendingTask; board: Board }[]>()
    for (const task of tasks) {
      const board = Array.isArray(task.task_boards) ? task.task_boards[0] : task.task_boards
      if (!board) continue
      const group = groups.get(board.company_id) ?? []
      group.push({ task, board })
      groups.set(board.company_id, group)
    }
    if (groups.size === 0) {
      return NextResponse.json({ success: true, data: {
        migratedTasks: 0, createdBoards: 0, affectedUsers: [],
        message: "No hay tareas pendientes para migrar.",
      } })
    }

    // ATLASedu enforces UNIQUE (user_id, board_date) on task_boards, so only one
    // board can exist per user per day. Migrate strictly the tasks matching that
    // board's company_id and never mix companies or trigger 23505 conflicts.
    const { data: existingToday, error: todayError } = await supabaseAdmin
      .from("task_boards")
      .select("id, company_id, status")
      .eq("user_id", userId)
      .eq("board_date", date)
      .maybeSingle()
    if (todayError) throw todayError

    let targetBoard: { id: string; company_id: string | null; status: string | null } | null = null
    if (existingToday) {
      if (existingToday.status !== "active") {
        return NextResponse.json({ success: true, data: {
          migratedTasks: 0, createdBoards: 0, affectedUsers: [],
          message: "El pizarrón de hoy no está activo para recibir tareas.",
        } })
      }
      targetBoard = existingToday
    } else {
      let targetCompanyId: string | null = groups.keys().next().value ?? null
      if (groups.size > 1) {
        const { data: profile, error: profileError } = await client
          .from("profiles")
          .select("company_id")
          .eq("id", userId)
          .maybeSingle()
        if (profileError) throw profileError
        if (profile && groups.has(profile.company_id ?? null)) {
          targetCompanyId = profile.company_id ?? null
        }
      }
      const candidateId = uuid(JSON.stringify([targetCompanyId, date]), userId)
      const { data: created, error: createErr } = await supabaseAdmin
        .from("task_boards")
        .upsert({
          id: candidateId, user_id: userId, company_id: targetCompanyId, board_date: date, status: "active",
          title: "Tareas del " + date.split("-").reverse().join("/"),
        }, { onConflict: "user_id,board_date", ignoreDuplicates: true })
        .select("id, company_id, status")
      if (createErr) throw createErr
      if (created && created.length > 0) {
        createdBoards += created.length
        targetBoard = created[0]
      } else {
        const { data: raced, error: raceErr } = await supabaseAdmin
          .from("task_boards")
          .select("id, company_id, status")
          .eq("user_id", userId)
          .eq("board_date", date)
          .maybeSingle()
        if (raceErr) throw raceErr
        targetBoard = raced
      }
    }

    if (!targetBoard || targetBoard.status !== "active") {
      return NextResponse.json({ success: true, data: {
        migratedTasks: 0, createdBoards, affectedUsers: [],
        message: "El pizarrón de hoy no está activo para recibir tareas.",
      } })
    }

    const target = targetBoard.id
    const group = groups.get(targetBoard.company_id ?? null) ?? []
    if (group.length > 0) {
      const positions = await supabaseAdmin.from("tasks").select("position").eq("board_id", target)
        .order("position", { ascending: false, nullsFirst: false }).limit(1)
      if (positions.error) throw positions.error
      const start = (positions.data[0]?.position ?? -1) + 1
      const now = new Date().toISOString()
      for (let i = 0; i < group.length; i += 100) {
        const batch = group.slice(i, i + 100)
        const copies = batch.map(({ task, board }, index) => ({
          id: uuid(task.id, target), board_id: target, title: task.title,
          description: task.description, priority: task.priority, estimated_time: task.estimated_time,
          due_time: task.due_time, created_by: task.created_by, assigned_by: task.assigned_by,
          status: task.status, position: start + i + index, migrated_from_board: board.id,
          migrated_from_date: board.board_date, migrated_at: now,
        }))
        // Stable IDs allow a retry after the insert succeeded but its response was lost.
        const inserted = await supabaseAdmin.from("tasks").upsert(copies, { onConflict: "id", ignoreDuplicates: true })
        if (inserted.error) throw inserted.error
        const updated = await supabaseAdmin.from("tasks").update({
          status: "migrated", migrated_to_board: target, migrated_to_date: date,
          migrated_at: now, updated_at: now, updated_by: userId,
        }).in("id", batch.map(row => row.task.id)).in("status", ["pending", "in_progress"]).select("id")
        if (updated.error) throw updated.error
        migratedTasks += updated.data.length
      }
    }
    return NextResponse.json({ success: true, data: {
      migratedTasks, createdBoards, affectedUsers: migratedTasks ? [userId] : [],
      message: `Se migraron ${migratedTasks} tareas. Se crearon ${createdBoards} nuevos pizarrones.`,
    } })
  } catch (error) {
    console.error("Error migrating pending tasks:", error)
    return NextResponse.json({ success: false, error: "No se pudo completar la migración de tareas." }, { status: 500 })
  }
}

// Scheduled GET is a global count. The dashboard uses the current session and company.
export async function GET(request: NextRequest) {
  const scheduled = isAuthorizedAutomationRequest({
    authorizationHeader: request.headers.get("authorization"),
    cronSecret: process.env.CRON_SECRET,
  })
  const companyId = request.nextUrl.searchParams.get("companyId")
  const db = scheduled ? supabaseAdmin : await createAuthenticatedServerClient()
  if (!scheduled) {
    const { data, error } = await db.auth.getUser()
    if (error || !data.user) return NextResponse.json({ error: "Sesión requerida" }, { status: 401 })
    if (!companyId) return NextResponse.json({ error: "Selecciona una empresa" }, { status: 400 })
  }

  const { date: currentDate } = getLimaDateTimeParts()
  let query = db.from("tasks")
    .select("id, task_boards!tasks_board_id_fkey!inner(id)", { count: "exact", head: true })
    .in("status", ["pending", "in_progress"])
    .lt("task_boards.board_date", currentDate)
  if (companyId) query = query.eq("task_boards.company_id", companyId)
  const { count, error } = await query
  if (error || count === null) {
    return NextResponse.json({ error: "No se pudieron contar las tareas pendientes" }, { status: 500 })
  }
  return NextResponse.json({ currentDate, pendingMigrations: count })
}
