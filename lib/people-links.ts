import { supabase } from "@/lib/supabase"

// Los errores de lectura nunca deben interpretarse como ausencia de vínculos.
export async function checkPeopleLinks(kind: "department" | "user", id: string) {
  const [documents, related] = await Promise.all([
    supabase.from("documents").select("id")
      .eq(kind === "department" ? "current_department_id" : "created_by", id).limit(1),
    kind === "department"
      ? supabase.from("profiles").select("id").eq("department_id", id).limit(1)
      : supabase.from("document_movements").select("id").eq("moved_by", id).limit(1),
  ])
  if (documents.error || related.error || !documents.data || !related.data) {
    throw new Error("No se pudieron verificar los registros asociados. Vuelve a intentarlo.")
  }
  return { hasDocuments: documents.data.length > 0, hasRelated: related.data.length > 0 }
}
