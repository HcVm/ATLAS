"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { FileText, ArrowLeft, Loader2, X, File, UploadCloud, Info, CheckCircle2 } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/hooks/use-toast"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import Link from "next/link"
import { createNotification } from "@/lib/notifications"
import { useCompany } from "@/lib/company-context"
import { ClarityFormHeader, ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"
import { cn } from "@/lib/utils"

const formSchema = z.object({
  title: z.string().min(3, {
    message: "El título debe tener al menos 3 caracteres.",
  }),
  description: z.string().optional(),
  department_id: z.string().min(1, {
    message: "El departamento es requerido.",
  }),
  is_public: z.boolean(),
  file: z.any().optional(),
})

const containerVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: "easeOut" as const }
  }
}

const formItemVariants = {
  hidden: { opacity: 0, x: -10 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.3 }
  }
}

export default function NewDocumentPage() {
  const [departments, setDepartments] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingDepartments, setLoadingDepartments] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [attachments, setAttachments] = useState<File[]>([])
  const [uploadingAttachments, setUploadingAttachments] = useState(false)
  const { toast } = useToast()
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      department_id: "",
      is_public: false,
    },
  })

  // Cargar departamentos usando useEffect
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        setLoadingDepartments(true)
        let companyToFilter = null

        if (user?.role === "admin") {
          companyToFilter = selectedCompany?.id || null
        } else {
          companyToFilter = user?.company_id || null
        }

        if (!companyToFilter) {
          setDepartments([])
          return
        }

        const { data, error } = await supabase
          .from("departments")
          .select("*")
          .eq("company_id", companyToFilter)
          .order("name")

        if (error) throw error
        setDepartments(data || [])
      } catch (error) {
        console.error("Error fetching departments:", error)
        toast({
          title: "Error",
          description: "No se pudieron cargar los departamentos.",
          variant: "destructive",
        })
      } finally {
        setLoadingDepartments(false)
      }
    }

    fetchDepartments()
  }, [toast, user?.company_id, user?.role, selectedCompany?.id])

  const uploadFile = async (file: File): Promise<string | null> => {
    try {
      const fileExt = file.name.match(/\.([a-z0-9]{1,12})$/i)?.[1] || "bin"
      const fileName = `${crypto.randomUUID()}.${fileExt}`
      const filePath = `documents/${fileName}`

      const { error: uploadError } = await supabase.storage.from("documents").upload(filePath, file)

      if (uploadError) {
        throw new Error("Error al subir el archivo: " + uploadError.message)
      }

      const fileUrl = "/api/files/documents/" + filePath
      return fileUrl
    } catch (error: any) {
      console.error("Error uploading file:", error)
      toast({
        title: "Error al subir archivo",
        description: error.message || "No se pudo subir el archivo",
        variant: "destructive",
      })
      return null
    }
  }

  const handleAttachmentAdd = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (files) {
      const newFiles = Array.from(files)
      setAttachments((prev) => [...prev, ...newFiles])
      event.target.value = ""
    }
  }

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index))
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes"
    const k = 1024
    const sizes = ["Bytes", "KB", "MB", "GB"]
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Number.parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i]
  }

  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (loading || uploading || uploadingAttachments) return

    if (!user) {
      toast({ title: "Error", description: "Debes iniciar sesión.", variant: "destructive" })
      return
    }

    let companyToUse = user.role === "admin" ? selectedCompany?.id : user.company_id
    if (!companyToUse) {
      toast({ title: "Error", description: "Falta empresa.", variant: "destructive" })
      return
    }

    setLoading(true)
    try {
      let fileUrl = null

      if (values.file && values.file.length > 0) {
        setUploading(true)
        const file = values.file[0]
        fileUrl = await uploadFile(file)
        if (!fileUrl) {
          setLoading(false)
          setUploading(false)
          return
        }
        setUploading(false)
      }

      const { data: documentNumber, error: rpcError } = await supabase.rpc("generate_document_number", {
        p_company_id: companyToUse,
        p_department_id: values.department_id,
        p_user_id: user.id,
      })

      if (rpcError) throw new Error("Error al generar el número de documento: " + rpcError.message)

      const trackingHash = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)

      const { data: document, error } = await supabase
        .from("documents")
        .insert({
          title: values.title,
          description: values.description || null,
          document_number: documentNumber,
          status: "pending",
          created_by: user.id,
          company_id: companyToUse,
          current_department_id: values.department_id,
          file_url: fileUrl,
          is_public: values.is_public,
          tracking_hash: trackingHash,
        })
        .select()
        .single()

      if (error) throw error

      let movementId = null
      try {
        const { data: movement } = await supabase.from("document_movements").insert({
          document_id: document.id,
          from_department_id: user.department_id,
          to_department_id: values.department_id,
          moved_by: user.id,
          notes: "Documento creado",
        }).select().single()
        
        if (movement) {
          movementId = movement.id
        }
      } catch (e) { console.error(e) }

      let failedAttachments = 0
      if (attachments.length > 0) {
        setUploadingAttachments(true)
        for (const attachment of attachments) {
          try {
            const attachmentUrl = await uploadFile(attachment)
            if (attachmentUrl) {
              const { error: insertError } = await supabase.from("document_attachments").insert({
                document_id: document.id,
                movement_id: movementId,
                file_name: attachment.name,
                file_url: attachmentUrl,
                file_size: attachment.size,
                file_type: attachment.type,
                uploaded_by: user.id,
              })
              if (insertError) throw insertError
            } else failedAttachments++
          } catch (e) { failedAttachments++; console.error(e) }
        }
        setUploadingAttachments(false)
      }

      try {
        await createNotification({
          userId: user.id,
          title: "Documento creado",
          message: `Has creado el documento "${values.title}" (${document.document_number})`,
          type: "document_created",
          relatedId: document.id,
          companyId: companyToUse,
        })
      } catch (e) { console.error(e) }

      // Notificar al departamento destino
      try {
        const { data: departmentData } = await supabase.from("departments").select("name").eq("id", values.department_id).single()
        const departmentName = departmentData?.name || "un departamento"
        const { data: usersInDepartment } = await supabase.from("profiles").select("id").eq("department_id", values.department_id).eq("company_id", companyToUse)

        if (usersInDepartment) {
          for (const deptUser of usersInDepartment) {
            if (deptUser.id !== user.id) {
              await createNotification({
                userId: deptUser.id,
                title: "Nuevo Documento Recibido",
                message: `Se ha creado un nuevo documento "${values.title}" en tu departamento (${departmentName}).`,
                type: "document_created",
                relatedId: document.id,
                companyId: companyToUse,
              })
            }
          }
        }
      } catch (e) { console.error(e) }

      try {
        const { generateDocumentQR } = await import("@/lib/qr-generator")
        const qrCodeDataUrl = await generateDocumentQR(document.id)
        await supabase.from("documents").update({ qr_code: qrCodeDataUrl }).eq("id", document.id)
      } catch (e) { console.error(e) }

      toast({
        title: failedAttachments ? "Documento creado con adjuntos pendientes" : "¡Éxito!",
        description: failedAttachments ? `No se guardaron ${failedAttachments} de ${attachments.length} adjuntos.` : `Documento ${document.document_number} creado correctamente.`,
      })

      router.push(`/documents/${document.id}`)
    } catch (error: any) {
      console.error(error)
      toast({ title: "Error", description: error.message || "Error al crear el documento.", variant: "destructive" })
    } finally {
      setLoading(false)
      setUploading(false)
      setUploadingAttachments(false)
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
        backHref="/documents"
        backLabel="Volver a Documentos"
        eyebrow={user?.role === "admin" && selectedCompany ? selectedCompany.name : "Gestión documental"}
        title="Nuevo documento"
        description="El número correlativo y código QR se generan automáticamente al guardar."
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2">
          <ClarityFormSection
            title="Información general"
            description="Define el título, departamento de destino, visibilidad y resumen del expediente."
          >
            <div className="grid gap-5 md:grid-cols-2">
              <motion.div variants={formItemVariants} className="md:col-span-2">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Título del documento *</FormLabel>
                      <FormControl>
                        <Input placeholder="Ej: Informe de Gestión 2026" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </motion.div>

              <motion.div variants={formItemVariants}>
                <FormField
                  control={form.control}
                  name="department_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Departamento destino *</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {loadingDepartments ? (
                            <div className="flex items-center justify-center p-4 text-sm text-muted-foreground">
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Cargando...
                            </div>
                          ) : departments.length === 0 ? (
                            <div className="p-4 text-center text-sm text-muted-foreground">No hay departamentos</div>
                          ) : (
                            departments.map((dept) => (
                              <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </motion.div>

              <motion.div variants={formItemVariants}>
                <FormField
                  control={form.control}
                  name="is_public"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Visibilidad</FormLabel>
                      <div className="flex h-10 flex-row items-center justify-between rounded-xl border border-border bg-background px-3.5">
                        <span className="text-sm text-foreground">Acceso público</span>
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </motion.div>

              <motion.div variants={formItemVariants} className="md:col-span-2">
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Descripción</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Detalles adicionales sobre el documento..."
                          className="min-h-[120px] resize-none"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </motion.div>
            </div>
          </ClarityFormSection>

          <ClarityFormSection
            title="Archivos adjuntos"
            description="Sube el archivo principal en PDF y cualquier sustento complementario."
            badge={
              attachments.length > 0 ? (
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {attachments.length} extra
                </span>
              ) : undefined
            }
          >
            <motion.div variants={formItemVariants}>
              <FormField
                control={form.control}
                name="file"
                render={({ field: { onChange, value, ...field } }) => (
                  <FormItem>
                    <FormLabel>Archivo principal</FormLabel>
                    <FormControl>
                      <Input
                        type="file"
                        className="h-12 cursor-pointer pt-2.5 file:mr-4 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-1 file:text-xs file:font-semibold file:text-foreground hover:file:bg-muted/80"
                        onChange={(e) => onChange(e.target.files)}
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>Formato recomendado: PDF. Máx 10 MB.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </motion.div>

            <motion.div variants={formItemVariants} className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[13px] font-medium leading-none text-foreground/90">Archivos adicionales</label>
                <Input
                  type="file"
                  multiple
                  className="h-12 cursor-pointer pt-2.5 file:mr-4 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-1 file:text-xs file:font-semibold file:text-foreground hover:file:bg-muted/80"
                  onChange={handleAttachmentAdd}
                />
              </div>

              <AnimatePresence>
                {attachments.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="divide-y divide-border overflow-hidden rounded-xl border border-border"
                  >
                    {attachments.map((file, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0 }}
                        className="flex items-center justify-between gap-3 bg-background px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <File className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                            <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                          </div>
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
                      </motion.div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </ClarityFormSection>

          <ClarityFormFooter note="Se notificará automáticamente al departamento destino.">
            <Button variant="outline" type="button" asChild className="rounded-xl px-5">
              <Link href="/documents">Cancelar</Link>
            </Button>
            <Button type="submit" disabled={loading || uploading || uploadingAttachments} className="min-w-[160px] rounded-xl px-6">
              {loading || uploading || uploadingAttachments ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  Crear documento
                </>
              )}
            </Button>
          </ClarityFormFooter>
        </form>
      </Form>
    </motion.div>
  )
}
