"use client"

import { useState, useCallback, useRef } from "react"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Upload, X, File, Download } from "lucide-react"

export interface DeliveryAttachment {
  id: string
  file_name: string
  file_url: string
  file_size?: number | null
  file_type?: string | null
  created_at: string | null
}

interface DeliveryAttachmentsProps {
  deliveryId: string
  attachments: DeliveryAttachment[]
  /** Actualiza tanto el estado local del diálogo como el padre (Kanban) */
  onAttachmentsChange: (attachments: DeliveryAttachment[]) => void
  isLoading?: boolean
  canEdit?: boolean
}

// Leer también las URL guardadas por versiones anteriores a la migración.
export function attachmentPath(deliveryId: string, value: string) {
  const prefix = "/storage/v1/object/public/delivery-attachments/"
  const path = value.startsWith(deliveryId + "/") ? value : decodeURIComponent(value.split(prefix)[1] ?? "")
  const [folder, name, ...rest] = path.split("/")
  if (folder !== deliveryId || !name || rest.length || name === "." || name === ".." || name.includes("\\")) {
    throw new Error("Ruta de adjunto no válida")
  }
  return path
}

async function downloadAttachment(deliveryId: string, file: DeliveryAttachment) {
  try {
    const path = attachmentPath(deliveryId, file.file_url)
    const { data, error } = await supabase.storage.from("delivery-attachments").download(path)
    if (error) throw error
    const link = document.createElement("a")
    link.href = URL.createObjectURL(data)
    link.download = file.file_name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  } catch {
    toast.error("No se pudo descargar " + file.file_name)
  }
}

export function DeliveryAttachments({
  deliveryId,
  attachments,
  onAttachmentsChange,
  isLoading = false,
  canEdit = true,
}: DeliveryAttachmentsProps) {
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const localAttachments = attachments
  const [failed, setFailed] = useState<File[]>([])

  const formatFileSize = (bytes?: number | null) => {
    if (!bytes) return "N/A"
    if (bytes < 1024) return bytes + " B"
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + " KB"
    return (bytes / (1024 * 1024)).toFixed(2) + " MB"
  }

  const handleFileUpload = useCallback(
    async (files: File[]) => {
      if (!canEdit) return

      if (!files.length || uploading || deleting) return
      setUploading(true)
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) throw new Error("Sesión no disponible")
        const added: DeliveryAttachment[] = []
        const retry: File[] = []
        for (const file of files) {
          try {
            const id = crypto.randomUUID()
            const extension = file.name.match(/\.[a-z0-9]{1,10}$/i)?.[0] ?? ""
            const fileName = deliveryId + "/" + id + extension.toLowerCase()
            const bucket = supabase.storage.from("delivery-attachments")
            const { error: uploadError } = await bucket.upload(fileName, file, { cacheControl: "3600", upsert: false })
            if (uploadError) throw uploadError
            const { data: attachment, error: dbError } = await supabase
              .from("delivery_attachments")
              .insert({
                id,
                delivery_id: deliveryId,
                file_name: file.name,
                file_url: fileName,
                file_size: file.size,
                file_type: file.type,
                uploaded_by: user.id,
              })
              .select()
              .single()

            if (dbError) {
              // Si se perdió la respuesta, comprobar primero si el servidor confirmó el registro.
              const check = await supabase.from("delivery_attachments").select()
                .eq("delivery_id", deliveryId).eq("id", id).maybeSingle()
              if (check.error) {
                toast.warning("Comprueba la lista al reconectar antes de repetir " + file.name)
                continue
              }
              if (check.data) {
                added.push(check.data)
                continue
              }
              const cleanup = await bucket.remove([fileName])
              if (cleanup.error || !cleanup.data?.length) toast.warning("No se pudo retirar la copia de " + file.name)
              throw dbError
            }
            added.push(attachment)
          } catch {
            retry.push(file)
            toast.error("No se pudo cargar " + file.name)
          }
        }
        setFailed(previous => [...previous.filter(file => !files.includes(file)), ...retry])
        if (added.length) {
          onAttachmentsChange([...added.reverse(), ...attachments])
          toast.success(added.length === 1 ? "Archivo cargado" : "Archivos cargados")
        }
      } catch (error: any) {
        console.error("[DeliveryAttachments] Upload error:", error.message)
        toast.error("Error al cargar: " + error.message)
      } finally {
        setUploading(false)
      }
    },
    [deliveryId, attachments, onAttachmentsChange, canEdit, uploading, deleting],
  )

  const handleDelete = useCallback(
    async (attachmentId: string, fileUrl: string) => {
      if (!canEdit || uploading || deleting) return
      setDeleting(true)
      try {
        const filePath = attachmentPath(deliveryId, fileUrl)
        const { data: removed, error } = await supabase.from("delivery_attachments").delete()
          .eq("delivery_id", deliveryId).eq("id", attachmentId).select().single()
        if (error || !removed) throw new Error("Actualiza la lista y comprueba tus permisos.")
        const bucket = supabase.storage.from("delivery-attachments")
        const result = await bucket.remove([filePath])
        if (result.error || !result.data?.length) {
          // Conservar la referencia si el objeto todavía existe.
          const listing = await bucket.list(deliveryId, { search: filePath.split("/")[1] })
          if (listing.error || listing.data?.some(item => deliveryId + "/" + item.name === filePath)) {
            const restore = await supabase.from("delivery_attachments").insert(removed)
            if (restore.error) throw new Error("No se pudo restaurar la referencia al adjunto. Revisa Storage.")
            throw new Error("No se pudo eliminar el archivo. Vuelve a intentarlo.")
          }
        }
        onAttachmentsChange(attachments.filter(a => a.id !== attachmentId))
        toast.success("Archivo eliminado")
      } catch (error: any) {
        console.error("[DeliveryAttachments] Delete error:", error.message)
        toast.error("Error al eliminar: " + error.message)
      } finally {
        setDeleting(false)
      }
    },
    [deliveryId, attachments, onAttachmentsChange, canEdit, uploading, deleting],
  )

  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Archivos Adjuntos</h3>
        <Badge variant="secondary">{localAttachments.length}</Badge>
      </div>

      {canEdit && (
        <div className="flex gap-2">
          <Input
            ref={input}
            type="file"
            aria-label="Adjuntar archivos de entrega"
            multiple
            disabled={uploading || deleting || isLoading}
            onChange={(e) => {
              if (e.target.files) {
                void handleFileUpload(Array.from(e.target.files))
                e.target.value = ""
              }
            }}
            className="flex-1"
          />
          <Button type="button" variant="outline" size="sm" disabled={uploading || deleting || isLoading} onClick={() => input.current?.click()}>
            <Upload className="h-4 w-4 mr-2" />
            {uploading ? "Cargando…" : "Subir"}
          </Button>
        </div>
      )}

      {canEdit && failed.length > 0 && (
        <div role="status" className="space-y-2 text-sm">
          <p className="break-all">Pendientes de carga · {failed.map(file => file.name).join(", ")}</p>
          <Button type="button" size="sm" variant="outline" disabled={uploading || deleting || isLoading}
            onClick={() => void handleFileUpload(failed)}>Reintentar pendientes</Button>
        </div>
      )}
      <div className="space-y-2">
        {localAttachments.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No hay archivos adjuntos</p>
        ) : (
          localAttachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center justify-between p-3 bg-muted rounded-lg hover:bg-muted/80 transition-colors"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <File className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{att.file_name}</p>
                  <p className="text-xs text-muted-foreground">{formatFileSize(att.file_size)}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0"
                  aria-label={"Descargar " + att.file_name} onClick={() => downloadAttachment(deliveryId, att)}>
                  <Download className="h-4 w-4" />
                </Button>

                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={uploading || deleting || isLoading}
                    type="button"
                    aria-label={"Eliminar " + att.file_name}
                    onClick={() => handleDelete(att.id, att.file_url)}
                    className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  )
}
