import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "./database.types"

export interface PendingAttachment {
  id: string
  file: File
  type: "factura" | "adjunto"
}

// Conservar la identidad del archivo durante toda la vida del diálogo.
// Si se pierde la respuesta, comprobar el objeto o la fila antes de avanzar.
export async function persistAttachment(
  client: SupabaseClient<Database>, movementId: string, userId: string,
  { id, file, type }: PendingAttachment, uploaded: Set<string>,
) {
  const bucket = client.storage.from("inventory-attachments")
  const extension = file.name.match(/\.[a-z0-9]{1,12}$/i)?.[0] ?? ""
  const path = userId + "/" + id + extension
  if (!uploaded.has(path)) {
    const { error } = await bucket.upload(path, file)
    if (error) {
      const duplicate = ("statusCode" in error && String(error.statusCode) === "409") ||
        ("status" in error && error.status === 409) || error.name === "Duplicate" ||
        ("error" in error && error.error === "Duplicate")
      if (!duplicate) throw error
      const existing = await bucket.download(path)
      if (existing.error || existing.data.size !== file.size) throw error
      const bytes = new Uint8Array(await file.arrayBuffer())
      const saved = new Uint8Array(await existing.data.arrayBuffer())
      if (!bytes.every((value, i) => value === saved[i])) throw error
    }
    uploaded.add(path)
  }
  const { data: { publicUrl } } = bucket.getPublicUrl(path)
  const table = client.from("inventory_movement_attachments")
  const { error } = await table.insert({
    id, movement_id: movementId, file_name: file.name, file_url: publicUrl,
    file_size: file.size, file_type: file.type, attachment_type: type, uploaded_by: userId,
  })
  if (error) {
    if (error.code !== "23505") throw error
    const { data } = await table.select("id").eq("id", id).eq("movement_id", movementId)
      .eq("uploaded_by", userId).eq("file_url", publicUrl).maybeSingle()
    if (!data) throw error
  }
  uploaded.delete(path)
}
