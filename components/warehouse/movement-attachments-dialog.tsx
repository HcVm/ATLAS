"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Upload, X, Paperclip, Download, Trash2, Plus, FileText, Calendar, User } from "lucide-react"
import { persistAttachment, type PendingAttachment } from "@/lib/attachment-retry"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useToast } from "@/hooks/use-toast"

interface MovementAttachment {
  id: string
  movement_id: string
  file_name: string
  file_url: string
  file_size: number | null
  file_type: string | null
  attachment_type: string | null
  created_at: string | null
  profiles?: {
    full_name: string
  } | null
}

interface MovementAttachmentsDialogProps {
  open: boolean
  onClose: () => void
  movementId: string
  movementInfo: {
    movement_type: string
    quantity: number
    movement_date: string
    sale_price: number | null
    total_amount: number | null
    purchase_order_number: string | null
    destination_entity_name: string | null
    destination_address: string | null
    supplier: string | null
    reason: string | null
    notes: string | null
    products?: {
      name: string
      code: string
      unit_of_measure: string
    } | null
    profiles?: {
      full_name: string
    } | null
    peru_departments?: {
      name: string
    } | null
  }
}

export function MovementAttachmentsDialog({ open, onClose, movementId, movementInfo }: MovementAttachmentsDialogProps) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [attachments, setAttachments] = useState<MovementAttachment[]>([])
  const [newFiles, setNewFiles] = useState<PendingAttachment[]>([])
  const [uploaded] = useState(() => new Set<string>())
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (open && movementId) {
      fetchAttachments()
    }
  }, [open, movementId])

  const fetchAttachments = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from("inventory_movement_attachments")
        .select(`
          id,
          movement_id,
          file_name,
          file_url,
          file_size,
          file_type,
          attachment_type,
          created_at,
          profiles:uploaded_by (
            full_name
          )
        `)
        .eq("movement_id", movementId)
        .order("created_at", { ascending: false })

      if (error) throw error

      setAttachments(data || [])
    } catch (error: any) {
      console.error("Error fetching attachments:", error)
      toast({
        title: "Error",
        description: "Error al cargar los archivos adjuntos",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>, attachmentType: "factura" | "adjunto") => {
    const files = Array.from(event.target.files || [])

    const validFiles = files.filter((file) => {
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: "Archivo muy grande",
          description: `El archivo "${file.name}" excede el límite de 10MB.`,
          variant: "destructive",
        })
        return false
      }
      return true
    })

    const filesWithType = validFiles.map((file) => ({ id: crypto.randomUUID(), file, type: attachmentType }))
    setNewFiles((prev) => [...prev, ...filesWithType])
  }

  const removeNewFile = (index: number) => {
    setNewFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const uploadNewFiles = async () => {
    if (!user || uploading || newFiles.length === 0) return

    setUploading(true)

    try {
      for (const item of newFiles) {
        await persistAttachment(supabase, movementId, user.id, item, uploaded)
        setNewFiles(prev => prev.filter(file => file.id !== item.id))
      }

      toast({
        title: "Archivos subidos",
        description: `Se subieron ${newFiles.length} archivo(s) correctamente.`,
      })

      await fetchAttachments()
    } catch (error: any) {
      await fetchAttachments()
      console.error("Error uploading files:", error)
      toast({
        title: "Error al subir archivos",
        description: error.message || "Error al subir algunos archivos adjuntos.",
        variant: "destructive",
      })
    } finally {
      setUploading(false)
    }
  }

  const replaceAttachment = async (
    attachmentId: string,
    oldFileUrl: string,
    newFile: File,
    attachmentType: "factura" | "adjunto",
  ) => {
    try {
      setUploading(true)

      const fileExt = newFile.name.match(/\.([a-z0-9]{1,12})$/i)?.[1] || "bin"
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`
      const filePath = `${user?.id}/${fileName}`

      const { error: uploadError } = await supabase.storage.from("inventory-attachments").upload(filePath, newFile)

      if (uploadError) {
        console.error("Upload error:", uploadError)
        throw uploadError
      }

      const fileUrl = "/api/files/inventory-attachments/" + filePath

      const { error: dbError } = await supabase
        .from("inventory_movement_attachments")
        .update({
          file_name: newFile.name,
          file_url: fileUrl,
          file_size: newFile.size,
          file_type: newFile.type,
          attachment_type: attachmentType,
          uploaded_by: user!.id,
          created_at: new Date().toISOString(),
        })
        .eq("id", attachmentId)

      if (dbError) throw dbError

      const oldUrlParts = oldFileUrl.split("/")
      const oldFileName = oldUrlParts[oldUrlParts.length - 1]
      const oldUserId = oldUrlParts[oldUrlParts.length - 2]
      const oldFilePath = `${oldUserId}/${oldFileName}`

      const { error: deleteError } = await supabase.storage.from("inventory-attachments").remove([oldFilePath])

      if (deleteError) {
        console.warn("Error deleting old file from storage:", deleteError)
      }

      toast({
        title: "Archivo reemplazado",
        description: "El archivo se reemplazó correctamente.",
      })

      await fetchAttachments()
    } catch (error: any) {
      console.error("Error replacing attachment:", error)
      toast({
        title: "Error",
        description: "Error al reemplazar el archivo adjunto.",
        variant: "destructive",
      })
    } finally {
      setUploading(false)
    }
  }

  const deleteAttachment = async (attachmentId: string, fileUrl: string) => {
    try {
      const urlParts = fileUrl.split("/")
      const fileName = urlParts[urlParts.length - 1]
      const userId = urlParts[urlParts.length - 2]
      const filePath = `${userId}/${fileName}`

      const { error: storageError } = await supabase.storage.from("inventory-attachments").remove([filePath])

      if (storageError) {
        console.warn("Error deleting file from storage:", storageError)
      }

      const { error: dbError } = await supabase.from("inventory_movement_attachments").delete().eq("id", attachmentId)

      if (dbError) throw dbError

      toast({
        title: "Archivo eliminado",
        description: "El archivo se eliminó correctamente.",
      })

      await fetchAttachments()
    } catch (error: any) {
      console.error("Error deleting attachment:", error)
      toast({
        title: "Error",
        description: "Error al eliminar el archivo adjunto.",
        variant: "destructive",
      })
    }
  }

  const formatFileSize = (bytes: number) => {
    return (bytes / 1024 / 1024).toFixed(1) + " MB"
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("es-PE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const getMovementTypeColor = (type: string) => {
    switch (type) {
      case "entrada":
        return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
      case "salida":
        return "bg-destructive/10 text-destructive border-destructive/25"
      case "ajuste":
        return "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25"
      default:
        return "bg-muted text-muted-foreground border-border"
    }
  }

  const formatCurrency = (amount: number | null) => {
    if (!amount) return "-"
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: "PEN",
    }).format(amount)
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="atlas-dialog max-w-4xl">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-lg sm:text-xl">
            <Paperclip className="h-5 w-5 text-primary shrink-0" />
            <span>Gestionar Archivos Adjuntos</span>
            <Badge variant="outline" className={getMovementTypeColor(movementInfo.movement_type)}>
              {movementInfo.movement_type.charAt(0).toUpperCase() + movementInfo.movement_type.slice(1)}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            Consulta, reemplaza o agrega facturas y documentos de sustento para este movimiento.
          </DialogDescription>
        </DialogHeader>

        <div className="atlas-dialog-body space-y-6">
          {/* Compact Movement Summary */}
          <section className="rounded-xl border border-border bg-muted/35 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="sm:col-span-2 min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Producto</p>
                <p className="font-semibold text-foreground truncate">
                  {movementInfo.products?.name || "Producto eliminado"}
                </p>
                <p className="text-xs font-mono text-muted-foreground">
                  Código: {movementInfo.products?.code || "N/A"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Cantidad</p>
                <p className="font-semibold tabular-nums text-foreground">
                  {movementInfo.movement_type === "entrada"
                    ? "+"
                    : movementInfo.movement_type === "salida"
                      ? "-"
                      : "±"}
                  {movementInfo.quantity} {movementInfo.products?.unit_of_measure || "unidades"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Fecha</p>
                <p className="flex items-center gap-1.5 text-foreground tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span>{formatDate(movementInfo.movement_date)}</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-border text-xs">
              <div>
                <span className="text-muted-foreground">Creado por: </span>
                <span className="font-medium text-foreground">
                  {movementInfo.profiles?.full_name || "Usuario eliminado"}
                </span>
              </div>
              {movementInfo.movement_type === "salida" && (movementInfo.sale_price || movementInfo.total_amount) && (
                <div>
                  <span className="text-muted-foreground">Total venta: </span>
                  <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(movementInfo.total_amount || movementInfo.sale_price)}
                  </span>
                </div>
              )}
              {movementInfo.purchase_order_number && (
                <div>
                  <span className="text-muted-foreground">O/C: </span>
                  <span className="font-mono font-medium text-foreground">{movementInfo.purchase_order_number}</span>
                </div>
              )}
              {movementInfo.destination_entity_name && (
                <div className="sm:col-span-2">
                  <span className="text-muted-foreground">Destino: </span>
                  <span className="font-medium text-foreground">{movementInfo.destination_entity_name}</span>
                  {movementInfo.peru_departments?.name ? ` (${movementInfo.peru_departments.name})` : ""}
                  {movementInfo.destination_address ? ` · ${movementInfo.destination_address}` : ""}
                </div>
              )}
              {movementInfo.supplier && (
                <div>
                  <span className="text-muted-foreground">Proveedor: </span>
                  <span className="font-medium text-foreground">{movementInfo.supplier}</span>
                </div>
              )}
              {movementInfo.reason && (
                <div className="sm:col-span-2">
                  <span className="text-muted-foreground">Motivo: </span>
                  <span className="text-foreground">{movementInfo.reason}</span>
                </div>
              )}
            </div>

            {movementInfo.notes && (
              <div className="pt-2.5 border-t border-border">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground mb-1">
                  Notas Adicionales
                </p>
                <p className="text-xs text-foreground bg-card rounded-lg border border-border p-2.5">
                  {movementInfo.notes}
                </p>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Facturas */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                Facturas ({attachments.filter((a) => a.attachment_type === "factura").length})
              </h3>
              {loading ? (
                <div className="text-center py-6 text-sm text-muted-foreground">Cargando archivos...</div>
              ) : attachments.filter((a) => a.attachment_type === "factura").length > 0 ? (
                <div className="space-y-2.5">
                  {attachments
                    .filter((a) => a.attachment_type === "factura")
                    .map((attachment) => (
                      <div
                        key={attachment.id}
                        className="rounded-xl border border-border bg-card p-3.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <Paperclip className="h-4 w-4 text-muted-foreground shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{attachment.file_name}</p>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                              <span>{formatFileSize(attachment.file_size ?? 0)}</span>
                              <span>{attachment.profiles?.full_name || "Usuario eliminado"}</span>
                              <span className="tabular-nums">
                                {attachment.created_at ? formatDate(attachment.created_at) : "-"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => window.open(attachment.file_url, "_blank")}
                            title="Descargar archivo"
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          <Label htmlFor={`replace-invoice-${attachment.id}`} className="cursor-pointer">
                            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                              <span title="Reemplazar archivo">
                                <Upload className="h-4 w-4" />
                              </span>
                            </Button>
                          </Label>
                          <Input
                            id={`replace-invoice-${attachment.id}`}
                            type="file"
                            className="hidden"
                            accept=".pdf,.jpg,.jpeg,.png"
                            onChange={(e) => {
                              const file = e.target.files?.[0]
                              if (file) {
                                if (file.size > 10 * 1024 * 1024) {
                                  toast({
                                    title: "Archivo muy grande",
                                    description: "El archivo excede el límite de 10MB.",
                                    variant: "destructive",
                                  })
                                  return
                                }
                                replaceAttachment(attachment.id, attachment.file_url, file, "factura")
                              }
                              e.target.value = ""
                            }}
                          />
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" title="Eliminar archivo">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar factura?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Esta acción no se puede deshacer. La factura &quot;{attachment.file_name}&quot; será
                                  eliminada permanentemente.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteAttachment(attachment.id, attachment.file_url)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Eliminar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                  No hay facturas para este movimiento
                </div>
              )}
            </section>

            {/* Adjuntos */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-muted-foreground" />
                Adjuntos ({attachments.filter((a) => a.attachment_type === "adjunto").length})
              </h3>
              {loading ? (
                <div className="text-center py-6 text-sm text-muted-foreground">Cargando archivos...</div>
              ) : attachments.filter((a) => a.attachment_type === "adjunto").length > 0 ? (
                <div className="space-y-2.5">
                  {attachments
                    .filter((a) => a.attachment_type === "adjunto")
                    .map((attachment) => (
                      <div
                        key={attachment.id}
                        className="rounded-xl border border-border bg-card p-3.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <Paperclip className="h-4 w-4 text-muted-foreground shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{attachment.file_name}</p>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                              <span>{formatFileSize(attachment.file_size ?? 0)}</span>
                              <span>{attachment.profiles?.full_name || "Usuario eliminado"}</span>
                              <span className="tabular-nums">
                                {attachment.created_at ? formatDate(attachment.created_at) : "-"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => window.open(attachment.file_url, "_blank")}
                            title="Descargar archivo"
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          <Label htmlFor={`replace-attachment-${attachment.id}`} className="cursor-pointer">
                            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                              <span title="Reemplazar archivo">
                                <Upload className="h-4 w-4" />
                              </span>
                            </Button>
                          </Label>
                          <Input
                            id={`replace-attachment-${attachment.id}`}
                            type="file"
                            className="hidden"
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                            onChange={(e) => {
                              const file = e.target.files?.[0]
                              if (file) {
                                if (file.size > 10 * 1024 * 1024) {
                                  toast({
                                    title: "Archivo muy grande",
                                    description: "El archivo excede el límite de 10MB.",
                                    variant: "destructive",
                                  })
                                  return
                                }
                                replaceAttachment(attachment.id, attachment.file_url, file, "adjunto")
                              }
                              e.target.value = ""
                            }}
                          />
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" title="Eliminar archivo">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar adjunto?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Esta acción no se puede deshacer. El adjunto &quot;{attachment.file_name}&quot; será
                                  eliminado permanentemente.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteAttachment(attachment.id, attachment.file_url)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Eliminar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                  No hay adjuntos para este movimiento
                </div>
              )}
            </section>
          </div>

          {/* Agregar Nuevos Archivos */}
          <section className="border-t border-border pt-5 space-y-4">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              Agregar Nuevos Archivos
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="new-invoices" className="cursor-pointer block">
                  <div className="border-2 border-dashed border-border bg-muted/30 rounded-xl p-5 text-center hover:border-primary/40 hover:bg-muted/50 transition-colors">
                    <Upload className="h-7 w-7 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm font-medium text-foreground">Subir Factura(s)</p>
                    <p className="text-xs text-muted-foreground mt-1">PDF, JPG, PNG (máx. 10MB c/u)</p>
                  </div>
                </Label>
                <Input
                  id="new-invoices"
                  type="file"
                  multiple
                  className="hidden"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => handleFileSelect(e, "factura")}
                />
              </div>

              <div>
                <Label htmlFor="new-attachments" className="cursor-pointer block">
                  <div className="border-2 border-dashed border-border bg-muted/30 rounded-xl p-5 text-center hover:border-primary/40 hover:bg-muted/50 transition-colors">
                    <Upload className="h-7 w-7 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm font-medium text-foreground">Subir Adjuntos</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      PDF, DOC, XLS, JPG, PNG (máx. 10MB c/u)
                    </p>
                  </div>
                </Label>
                <Input
                  id="new-attachments"
                  type="file"
                  multiple
                  className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                  onChange={(e) => handleFileSelect(e, "adjunto")}
                />
              </div>
            </div>

            {newFiles.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Archivos seleccionados ({newFiles.length})
                </Label>
                <div className="space-y-2 max-h-44 overflow-y-auto border border-border rounded-xl p-2 bg-muted/20">
                  {newFiles.map(({ file, type }, index) => (
                    <div key={index} className="flex items-center justify-between gap-2 p-2.5 bg-card border border-border rounded-lg">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <Paperclip className="h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm truncate font-medium text-foreground">{file.name}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <Badge variant={type === "factura" ? "default" : "secondary"} className="text-[11px]">
                              {type === "factura" ? "Factura" : "Adjunto"}
                            </Badge>
                            <p className="text-xs text-muted-foreground truncate">
                              {formatFileSize(file.size)}
                            </p>
                          </div>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeNewFile(index)}
                        className="shrink-0 h-8 w-8"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="atlas-dialog-footer flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cerrar
          </Button>
          {newFiles.length > 0 && (
            <Button size="sm" onClick={uploadNewFiles} disabled={uploading}>
              {uploading ? "Subiendo..." : `Subir ${newFiles.length} archivo(s)`}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
