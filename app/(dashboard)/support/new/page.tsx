"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Upload, X, Ticket, HelpCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/auth-context"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import Link from "next/link"
import { motion } from "framer-motion"
import { ClarityFormHeader, ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"

interface AttachmentFile {
  file: File
  preview?: string
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4 },
  },
}

export default function NewSupportTicketPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    priority: "medium",
    category: "other",
  })
  const [attachments, setAttachments] = useState<AttachmentFile[]>([])

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])

    files.forEach((file) => {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`El archivo ${file.name} es demasiado grande (máximo 10MB)`)
        return
      }

      const newAttachment: AttachmentFile = { file }

      if (file.type.startsWith("image/")) {
        const reader = new FileReader()
        reader.onload = (e) => {
          newAttachment.preview = e.target?.result as string
          setAttachments((prev) => [...prev, newAttachment])
        }
        reader.readAsDataURL(file)
      } else {
        setAttachments((prev) => [...prev, newAttachment])
      }
    })

    event.target.value = ""
  }

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index))
  }

  const uploadAttachments = async (ticketId: string) => {
    const uploadPromises = attachments.map(async (attachment) => {
      const fileExt = attachment.file.name.match(/\.([a-z0-9]{1,12})$/i)?.[1] ?? "bin"
      const fileName = `${ticketId}/${crypto.randomUUID()}.${fileExt}`

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from("support-attachments")
        .upload(fileName, attachment.file)

      if (uploadError) {
        console.error("Error uploading file:", uploadError)
        throw uploadError
      }

      const fileUrl = "/api/files/support-attachments/" + fileName

      const { error: dbError } = await supabase.from("support_attachments").insert({
        ticket_id: ticketId,
        file_name: attachment.file.name,
        file_url: fileUrl,
        file_size: attachment.file.size,
        file_type: attachment.file.type,
        uploaded_by: user!.id,
      })

      if (dbError) {
        if (dbError.code) await supabase.storage.from("support-attachments").remove([fileName])
        console.error("Error saving attachment to database:", dbError)
        throw dbError
      }
    })

    const results = await Promise.allSettled(uploadPromises)
    return results.filter(item => item.status === "rejected").length
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!user) {
      toast.error("Debes estar autenticado")
      return
    }

    if (!formData.title.trim() || !formData.description.trim()) {
      toast.error("El título y la descripción son requeridos")
      return
    }

    try {
      setLoading(true)

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user.id)
        .single()

      if (profileError || !profile?.company_id) {
        console.error("Error getting user profile:", profileError)
        toast.error("No se pudo determinar tu empresa")
        return
      }

      console.log("Creating ticket with data:", {
        title: formData.title.trim(),
        description: formData.description.trim(),
        priority: formData.priority,
        category: formData.category,
        created_by: user.id,
        company_id: profile.company_id,
        status: "open",
      })

      const { data: ticket, error: ticketError } = await supabase
        .from("support_tickets")
        .insert({
          title: formData.title.trim(),
          description: formData.description.trim(),
          priority: formData.priority,
          category: formData.category,
          created_by: user.id,
          company_id: profile.company_id!,
          status: "open",
          ticket_number: `TK-${Date.now().toString(36).toUpperCase()}`,
        })
        .select()
        .single()

      if (ticketError) {
        console.error("Error creating ticket:", ticketError)
        toast.error(`Error al crear el ticket: ${ticketError.message}`)
        return
      }

      const failed = await uploadAttachments(ticket.id)
      if (failed) toast.error(`Ticket creado. No se pudieron guardar ${failed} de ${attachments.length} archivos.`)
      else toast.success(`Ticket ${ticket.ticket_number} creado exitosamente`)
      router.push(`/support/${ticket.id}`)
    } catch (error) {
      toast.error("Error al crear el ticket")
    } finally {
      setLoading(false)
    }
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 mx-auto w-full max-w-5xl space-y-6"
    >
      <ClarityFormHeader
        backHref="/support"
        backLabel="Volver a Soporte"
        eyebrow="Mesa de ayuda"
        title="Nuevo ticket"
        description="Describe el incidente o solicitud para asignarlo al equipo correcto."
      />

      <form onSubmit={handleSubmit} className="space-y-2">
        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Detalle del problema"
            description="Un título claro y pasos concretos nos ayudan a resolverlo más rápido."
          >
            <div className="space-y-1.5">
              <Label htmlFor="title">Título *</Label>
              <Input
                id="title"
                placeholder="Ej: Error al generar reporte de ventas"
                value={formData.title}
                onChange={(e) => handleInputChange("title", e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Descripción *</Label>
              <Textarea
                id="description"
                placeholder="Describe detalladamente el problema, pasos para reproducirlo o mensajes de error..."
                value={formData.description}
                onChange={(e) => handleInputChange("description", e.target.value)}
                rows={5}
                required
                className="min-h-[140px] resize-none"
              />
            </div>
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Clasificación"
            description="Indica la urgencia y el área técnica relacionada."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="priority">Prioridad</Label>
                <Select value={formData.priority} onValueChange={(value) => handleInputChange("priority", value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Baja — No es urgente</SelectItem>
                    <SelectItem value="medium">Media — Problema normal</SelectItem>
                    <SelectItem value="high">Alta — Afecta el trabajo</SelectItem>
                    <SelectItem value="urgent">Urgente — Sistema detenido</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="category">Categoría</Label>
                <Select value={formData.category} onValueChange={(value) => handleInputChange("category", value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hardware">Hardware — Equipos, impresoras</SelectItem>
                    <SelectItem value="software">Software — Aplicaciones</SelectItem>
                    <SelectItem value="network">Red — Internet, conectividad</SelectItem>
                    <SelectItem value="email">Email — Correo electrónico</SelectItem>
                    <SelectItem value="system">Sistema — Plataforma ATLAS</SelectItem>
                    <SelectItem value="other">Otro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Adjuntos"
            description="Capturas de pantalla o documentos que evidencien el caso (opcional)."
            badge={
              attachments.length > 0 ? (
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {attachments.length} archivo(s)
                </span>
              ) : undefined
            }
          >
            <div className="rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center transition-colors hover:border-foreground/40">
              <input
                id="attachments"
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx,.txt,.zip,.rar"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => document.getElementById("attachments")?.click()}
                className="flex w-full flex-col items-center gap-2 focus-visible:outline-none"
              >
                <Upload className="h-6 w-6 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Haz clic para seleccionar archivos</span>
                <span className="text-xs text-muted-foreground">Máx. 10 MB por archivo · Imágenes, PDF, Docs, ZIP</span>
              </button>
            </div>

            {attachments.length > 0 && (
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {attachments.map((attachment, index) => (
                  <div key={index} className="flex items-center gap-3 bg-background px-3.5 py-2.5">
                    {attachment.preview ? (
                      <img
                        src={attachment.preview || "/placeholder.svg"}
                        alt="Preview"
                        className="h-9 w-9 shrink-0 rounded-lg object-cover border border-border"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-[10px] font-bold uppercase text-muted-foreground">
                        {attachment.file.name.split(".").pop()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{attachment.file.name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {(attachment.file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeAttachment(index)}
                      className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormFooter>
            <Button type="button" variant="outline" asChild className="rounded-xl px-5">
              <Link href="/support">Cancelar</Link>
            </Button>
            <Button type="submit" disabled={loading} className="rounded-xl px-6">
              {loading ? "Creando..." : "Crear ticket"}
            </Button>
          </ClarityFormFooter>
        </motion.div>
      </form>
    </motion.div>
  )
}
