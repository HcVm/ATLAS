import type { SupabaseClient } from "@supabase/supabase-js"
import { addDaysToDateString, getLimaDateTimeParts } from "./automation-engine"
import { readRows } from "./list-reads"

export function absenceDate(now = new Date()) {
  const { date, hour, minute } = getLimaDateTimeParts(now)
  if (hour * 60 + minute < 17 * 60 + 30 || new Date(date).getUTCDay() === 0) return null
  return date
}

// A failed lookup must never be interpreted as an absence.
export async function attendanceExclusions(db: SupabaseClient, date: string, userId?: string) {
  const [marked, notified] = await Promise.all([
    readRows<{ user_id: string }>((from, to) => {
      let query = db.from("attendance").select("user_id")
        .eq("attendance_date", date).not("check_in_time", "is", null)
      if (userId) query = query.eq("user_id", userId)
      return query.order("id").range(from, to)
    }),
    readRows<{ user_id: string }>((from, to) => {
      let query = db.from("notifications").select("user_id")
        .in("type", ["attendance_missing", "attendance_absence"])
        .gte("created_at", date + "T05:00:00Z")
        .lt("created_at", addDaysToDateString(date, 1) + "T05:00:00Z")
      if (userId) query = query.eq("user_id", userId)
      return query.order("id").range(from, to)
    }),
  ])
  return new Set([...marked, ...notified].map(row => row.user_id))
}
