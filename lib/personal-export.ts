import { supabase } from "@/lib/supabase"
import { readRows } from "@/lib/list-reads"

export async function readPersonalExport(userId: string) {
  const [profile, documents, movements, sales, quotations, tickets, notifications] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    readRows((from, to) => supabase.from("documents").select("*")
      .eq("created_by", userId).order("id").range(from, to)),
    readRows((from, to) => supabase.from("document_movements").select("*")
      .eq("moved_by", userId).order("id").range(from, to)),
    readRows((from, to) => supabase.from("sales").select("*")
      .eq("created_by", userId).order("id").range(from, to)),
    readRows((from, to) => supabase.from("quotations").select("*")
      .eq("created_by", userId).order("id").range(from, to)),
    readRows((from, to) => supabase.from("support_tickets").select("*")
      .eq("created_by", userId).order("id").range(from, to)),
    readRows((from, to) => supabase.from("notifications").select("*")
      .eq("user_id", userId).order("id").range(from, to)),
  ])
  if (profile.error) throw profile.error
  return { profile: profile.data, documents, movements, sales, quotations, support_tickets: tickets, notifications }
}
