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
        for (const file of files) {
          try {
            const fileName = `${deliveryId}/${crypto.randomUUID()}-${file.name}`
            const bucket = supabase.storage.from("delivery-attachments")
            const { error: uploadError } = await bucket.upload(fileName, file, { cacheControl: "3600", upsert: false })
            if (uploadError) throw uploadError
            const { data } = bucket.getPublicUrl(fileName)
            const { data: attachment, error: dbError } = await supabase
              .from("delivery_attachments")
              .insert({
                delivery_id: deliveryId,
                file_name: file.name,
                file_url: data.publicUrl,
                file_size: file.size,
                file_type: file.type,
                uploaded_by: user.id,
              })
              .select()
              .single()

            if (dbError) throw dbError
            added.push(attachment)
          } catch {
            toast.error("No se pudo cargar " + file.name)
          }
        }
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
        // 1. Extraer path del storage
        const urlParts = fileUrl.split("/storage/v1/object/public/delivery-attachments/")
        const filePath = urlParts[1]
        if (filePath) {
          const { error: storageError } = await supabase.storage.from("delivery-attachments").remove([filePath])
          if (storageError) throw storageError
        }

        // 2. Borrar registro
        const { error } = await supabase.from("delivery_attachments").delete().eq("id", attachmentId)
        if (error) throw error

        onAttachmentsChange(attachments.filter(a => a.id !== attachmentId))
        toast.success("Archivo eliminado")
      } catch (error: any) {
        console.error("[DeliveryAttachments] Delete error:", error.message)
        toast.error("Error al eliminar: " + error.message)
      } finally {
        setDeleting(false)
      }
    },
    [attachments, onAttachmentsChange, canEdit, uploading, deleting],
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
                <Button variant="ghost" size="sm" asChild className="h-8 w-8 p-0">
                  <a href={att.file_url} target="_blank" rel="noopener noreferrer">
                    <Download className="h-4 w-4" />
                  </a>
                </Button>

                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={uploading || deleting || isLoading}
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
