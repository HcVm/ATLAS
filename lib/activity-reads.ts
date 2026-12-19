import type { SupabaseClient } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"

export async function readActivity<T>(
  name: "atlas_documents_page" | "atlas_notification_page" | "atlas_attendance_batch",
  args: Record<string, unknown>, signal: AbortSignal,
): Promise<T> {
  const client: SupabaseClient = supabase
  const { data, error } = await client.rpc(name, args).abortSignal(signal)
  if (error || data == null) throw error ?? new Error("Respuesta incompleta")
  return data as T
}

export async function attendancePeriod<T extends { id: string }>(
  company: string | null, start: string, end: string, signal: AbortSignal,
) {
  const rows: T[] = []
  const seen = new Set<string>()
  for (;;) {
    signal.throwIfAborted()
    const batch = await readActivity<T[]>("atlas_attendance_batch", {
      p_company: company, p_start: start, p_end: end, p_offset: rows.length,
    }, signal)
    for (const row of batch) {
      if (seen.has(row.id)) throw new Error("Cambió la asistencia. Actualiza el período.")
      rows.push(row)
      seen.add(row.id)
    }
    if (batch.length < 500) return rows
  }
}
