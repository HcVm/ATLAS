"use client"

import type React from "react"

import type { ReactElement } from "react"
import { useState, use } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useAuth } from "@/lib/auth-context"
import { supabase } from "@/lib/supabase"
import { useToast } from "@/hooks/use-toast"
import Link from "next/link"
import { motion } from "framer-motion"
import {
  Clock,
  UserX,
  Plus,
  Calendar,
  Wrench,
  MessageSquare,
  ArrowLeft,
  AlertCircle,
  Loader2,
  Upload,
  X,
  CheckCircle,
  XCircle,
  FileText,
  Trash2,
} from "lucide-react"

const REQUEST_TYPES = {
  late_justification: {
    title: "Justificación de Tardanza",
    description: "Justificar llegadas tardías al trabajo",
    icon: Clock,
    color: "text-orange-600 dark:text-orange-400",
    bg: "bg-orange-50 dark:bg-orange-900/20",
    gradient: "from-orange-500 to-amber-500",
    timeLimit: "24 horas",
    urgent: true,
  },
  absence_justification: {
    title: "Justificación de Ausencia",
    description: "Justificar ausencias al trabajo",
    icon: UserX,
    color: "text-red-600 dark:text-red-400",
    bg: "bg-red-50 dark:bg-red-900/20",
    gradient: "from-red-500 to-rose-500",
    timeLimit: "24 horas",
    urgent: true,
  },
  overtime_request: {
    title: "Registro de Horas Extras",
    description: "Registrar horas extras trabajadas",
    icon: Plus,
    color: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-50 dark:bg-blue-900/20",
    gradient: "from-blue-500 to-cyan-500",
    timeLimit: "24 horas",
    urgent: true,
  },
  permission_request: {
    title: "Solicitud de Permiso",
    description: "Solicitar permisos y vacaciones",
    icon: Calendar,
    color: "text-green-600 dark:text-green-400",
    bg: "bg-green-50 dark:bg-green-900/20",
    gradient: "from-green-500 to-emerald-500",
    timeLimit: "3 días",
    urgent: false,
  },
  equipment_request: {
    title: "Solicitud de Equipos/Materiales",
    description: "Solicitar equipos o materiales para tu departamento",
    icon: Wrench,
    color: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-50 dark:bg-purple-900/20",
    gradient: "from-purple-500 to-violet-500",
    timeLimit: "Sin límite",
    urgent: false,
  },
  general_request: {
    title: "Solicitud General",
    description: "Comentarios, sugerencias y solicitudes generales",
    icon: MessageSquare,
    color: "text-slate-600 dark:text-slate-400",
    bg: "bg-slate-50 dark:bg-slate-900/20",
    gradient: "from-slate-500 to-gray-500",
    timeLimit: "Sin límite",
    urgent: false,
  },
}

const baseSchema = z.object({
  reason: z.string().min(10, "La razón debe tener al menos 10 caracteres"),
  attachments: z.array(z.any()).optional(),
})

const lateJustificationSchema = baseSchema.extend({
  incident_date: z.string().min(1, "La fecha del incidente es requerida"),
  incident_time: z.string().min(1, "La hora del incidente es requerida"),
})

const absenceJustificationSchema = baseSchema.extend({
  incident_date: z.string().min(1, "La fecha de ausencia es requerida"),
})

const overtimeRequestSchema = baseSchema.extend({
  incident_date: z.string().min(1, "La fecha de trabajo es requerida"),
  incident_time: z.string().min(1, "La hora de inicio es requerida"),
  end_time: z.string().min(1, "La hora de fin es requerida"),
})

const permissionRequestSchema = baseSchema.extend({
  incident_date: z.string().min(1, "La fecha de inicio es requerida"),
  end_date: z.string().optional(),
})

const equipmentRequestSchema = baseSchema.extend({
  requerimiento_numero: z.string().optional(),
  fecha_entrega_solicitada: z.string().min(1, "La fecha de entrega es requerida"),
  dirigido_a: z.string().min(1, "Campo 'Dirigido a' es requerido"),
  area_solicitante: z.string().min(1, "El área solicitante es requerida"),
  solicitante_nombre: z.string().min(1, "El solicitante es requerido"),
  motivo_requerimiento: z.string().min(10, "El motivo debe tener al menos 10 caracteres"),
  items_requeridos: z
    .array(
      z.object({
        item: z.number().min(1),
        especificaciones: z.string().min(1, "Las especificaciones son requeridas"),
        cantidad: z.number().min(1, "Debe haber al menos 1 item"),
      }),
    )
    .min(1, "Debe agregar al menos un item"),
  urgencia: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
})

const generalRequestSchema = baseSchema

interface RequestFormValues {
  reason: string
  attachments?: any[]
  incident_date?: string
  incident_time?: string
  end_time?: string
  end_date?: string
  requerimiento_numero?: string
  fecha_entrega_solicitada?: string
  dirigido_a?: string
  area_solicitante?: string
  solicitante_nombre?: string
  motivo_requerimiento?: string
  items_requeridos?: Array<{ item: number; especificaciones: string; cantidad: number }>
  urgencia?: "low" | "normal" | "high" | "urgent"
  urgency?: "low" | "normal" | "high" | "urgent"
}

function getSchemaForType(type: string) {
  switch (type) {
    case "late_justification":
      return lateJustificationSchema
    case "absence_justification":
      return absenceJustificationSchema
    case "overtime_request":
      return overtimeRequestSchema
    case "permission_request":
      return permissionRequestSchema
    case "equipment_request":
      return equipmentRequestSchema
    case "general_request":
      return generalRequestSchema
    default:
      return baseSchema
  }
}

export default function NewRequestTypePage({ params }: { params: Promise<{ type: string }> }): ReactElement {
  const { user } = useAuth()
  const router = useRouter()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])

  const resolvedParams = use(params)
  const searchParams = useSearchParams()
  const dateParam = searchParams.get("date")

  const requestType = REQUEST_TYPES[resolvedParams.type as keyof typeof REQUEST_TYPES]

  const schema = getSchemaForType(resolvedParams.type)
  const Icon = requestType?.icon
  const form = useForm<RequestFormValues>({
    resolver: zodResolver(schema) as any,
    defaultValues: {
      reason: "",
      attachments: [],
      ...(resolvedParams.type === "equipment_request" && {
        requerimiento_numero: "",
        fecha_entrega_solicitada: "",
        dirigido_a: "",
        area_solicitante: "",
        solicitante_nombre: "",
        motivo_requerimiento: "",
        items_requeridos: [{ item: 1, especificaciones: "", cantidad: 1 }],
        urgencia: "normal",
      }),
      ...(resolvedParams.type === "absence_justification" &&
        dateParam && {
          incident_date: dateParam,
        }),
    },
  })

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    const validFiles = files.filter((file) => {
      const maxSize = 10 * 1024 * 1024 // 10MB
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/gif",
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ]

      if (file.size > maxSize) {
        toast({
          title: "Archivo muy grande",
          description: `${file.name} excede el límite de 10MB`,
          variant: "destructive",
        })
        return false
      }

      if (!allowedTypes.includes(file.type)) {
        toast({
          title: "Tipo de archivo no permitido",
          description: `${file.name} no es un tipo de archivo válido`,
          variant: "destructive",
        })
        return false
      }

      return true
    })

    setUploadedFiles((prev) => [...prev, ...validFiles])
  }

  const removeFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const onSubmit = async (values: any) => {
    if (!user) {
      toast({
        title: "Error",
        description: "Debes iniciar sesión para crear solicitudes",
        variant: "destructive",
      })
      return
    }

    setLoading(true)
    try {
      const attachmentUrls: string[] = []
      const uploadedPaths: string[] = []

      if (uploadedFiles.length > 0) {
        for (const file of uploadedFiles) {
          const fileName = `${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`

          const { data: uploadData, error: uploadError } = await supabase.storage
            .from("request-attachments")
            .upload(fileName, file)

          if (uploadError) {
            if (uploadedPaths.length) {
              const result = await supabase.storage.from("request-attachments").remove(uploadedPaths)
              if (result.error || result.data?.length !== uploadedPaths.length) {
                throw new Error("No se envió la solicitud y quedaron archivos pendientes de limpieza.")
              }
            }
            throw new Error("No se envió la solicitud. No se pudo subir " + file.name)
          }
          uploadedPaths.push(fileName)
          const fileUrl = "/api/files/request-attachments/" + fileName

          attachmentUrls.push(fileUrl)
        }
      }

      const requestData = {
        user_id: user.id,
        company_id: user.company_id,
        department_id: user.department_id,
        request_type: resolvedParams.type,
        incident_date:
          ["equipment_request", "general_request"].includes(resolvedParams.type) ? new Date().toISOString().split("T")[0] : values.incident_date,
        end_date: values.end_date || null,
        incident_time: values.incident_time || null,
        end_time: values.end_time || null,
        reason: resolvedParams.type === "equipment_request" ? values.motivo_requerimiento : values.reason,
        ...(resolvedParams.type === "equipment_request" && {
          requerimiento_numero: values.requerimiento_numero || `REQ-${Date.now()}`,
          fecha_entrega_solicitada: values.fecha_entrega_solicitada,
          dirigido_a: values.dirigido_a,
          area_solicitante: values.area_solicitante,
          solicitante_nombre: values.solicitante_nombre,
          motivo_requerimiento: values.motivo_requerimiento,
          items_requeridos: values.items_requeridos,
          urgencia: values.urgencia,
        }),
        priority: resolvedParams.type === "equipment_request" ? values.urgencia : values.urgency || "normal",
        supporting_documents: attachmentUrls.length > 0 ? attachmentUrls : null,
      }

      const { data, error } = await supabase.from("employee_requests").insert(requestData as any).select().single()

      if (error) {
        console.error("[v0] Error creating request:", error)
        throw error
      }

      toast({
        title: "Solicitud creada",
        description: `Tu ${requestType?.title.toLowerCase()} ha sido enviada correctamente`,
      })

      router.push("/requests")
    } catch (error: any) {
      console.error("[v0] Error in onSubmit:", error)
      toast({
        title: "Error",
        description: error.message || "No se pudo crear la solicitud",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const isTimeSensitive = requestType?.urgent
  const timeWarning = isTimeSensitive ? `Esta solicitud debe presentarse dentro de ${requestType?.timeLimit}` : null

  if (!requestType) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <Alert variant="destructive" className="max-w-md">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Tipo de solicitud no válido: "{resolvedParams.type}". Por favor, selecciona un tipo de solicitud válido.
          </AlertDescription>
        </Alert>
        <Button variant="outline" asChild>
          <Link href="/requests/new">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Selección
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="atlas-application"
    >
      <aside className="space-y-5 rounded-2xl border border-border bg-accent/55 p-5">
        <div className="flex flex-col gap-4">
          <Button variant="ghost" size="sm" asChild className="w-fit -ml-2 text-muted-foreground hover:text-foreground">
            <Link href="/requests/new">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Tipos de Solicitud
            </Link>
          </Button>

          <div className="flex items-start gap-3.5">
            <div className={`p-3 rounded-2xl shrink-0 border border-border/60 ${requestType.bg} ${requestType.color}`}>
              <Icon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="atlas-heading text-foreground">{requestType.title}</h1>
              <p className="text-muted-foreground mt-1">{requestType.description}</p>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border/70 bg-card/80 p-3.5 text-xs">
          <div>
            <dt className="text-muted-foreground">Plazo límite</dt>
            <dd className="font-semibold text-foreground mt-0.5">{requestType.timeLimit}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Adjuntos</dt>
            <dd className="font-semibold text-foreground mt-0.5">Máx. 10 MB c/u</dd>
          </div>
        </dl>

        {timeWarning && (
          <Alert className="border-amber-500/30 bg-amber-500/10 text-foreground">
            <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <AlertDescription>
              <strong>Importante:</strong> {timeWarning}
            </AlertDescription>
          </Alert>
        )}
      </aside>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Formulario de Solicitud</CardTitle>
          <CardDescription>
            Completa los detalles a continuación. Los campos marcados con * son obligatorios.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid gap-5">
                {resolvedParams.type === "late_justification" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="incident_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Fecha de la Tardanza</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="incident_time"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Hora de Llegada</FormLabel>
                          <FormControl>
                            <Input type="time" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )}

                {resolvedParams.type === "absence_justification" && (
                  <FormField
                    control={form.control}
                    name="incident_date"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Fecha de la Ausencia</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                {resolvedParams.type === "overtime_request" && (
                  <>
                    <FormField
                      control={form.control}
                      name="incident_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Fecha del Trabajo Extra</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="incident_time"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Hora de Inicio</FormLabel>
                            <FormControl>
                              <Input type="time" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="end_time"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Hora de Fin</FormLabel>
                            <FormControl>
                              <Input type="time" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </>
                )}

                {resolvedParams.type === "permission_request" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="incident_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Fecha de Inicio</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="end_date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Fecha de Fin (opcional)</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )}

                {resolvedParams.type === "equipment_request" && (
                  <div className="space-y-5">
                    <div className="space-y-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Datos del Requerimiento
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="requerimiento_numero"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Requerimiento N°</FormLabel>
                              <FormControl>
                                <Input placeholder="Auto-generado" disabled className="bg-muted opacity-75" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="fecha_entrega_solicitada"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Fecha de Entrega Solicitada</FormLabel>
                              <FormControl>
                                <Input type="date" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="dirigido_a"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Dirigido a</FormLabel>
                              <FormControl>
                                <Input placeholder="Nombre del responsable o área" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="area_solicitante"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Área Solicitante</FormLabel>
                              <FormControl>
                                <Input placeholder="Área que solicita" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="solicitante_nombre"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Solicitante</FormLabel>
                              <FormControl>
                                <Input placeholder="Nombre del solicitante" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="urgencia"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Urgencia</FormLabel>
                              <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Selecciona la urgencia" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="low">Baja</SelectItem>
                                  <SelectItem value="normal">Normal</SelectItem>
                                  <SelectItem value="high">Alta</SelectItem>
                                  <SelectItem value="urgent">Urgente</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <div className="space-y-3 rounded-xl border border-border bg-muted/35 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">Ítems Requeridos</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const items = form.getValues("items_requeridos") || []
                            form.setValue("items_requeridos", [
                              ...items,
                              { item: items.length + 1, especificaciones: "", cantidad: 1 },
                            ])
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Agregar Ítem
                        </Button>
                      </div>

                      <div className="atlas-table overflow-x-auto rounded-xl border border-border bg-card">
                        <table className="w-full min-w-[460px] text-sm">
                          <thead>
                            <tr>
                              <th className="p-3 text-left w-10">#</th>
                              <th className="p-3 text-left">Especificaciones / Comentarios</th>
                              <th className="p-3 text-left w-24">Cant.</th>
                              <th className="p-3 text-center w-12"></th>
                            </tr>
                          </thead>
                          <tbody>
                            {form.watch("items_requeridos")?.map((item: any, index: number) => (
                              <tr key={index} className="border-t border-border align-top">
                                <td className="p-3 text-center text-muted-foreground tabular-nums pt-4">{index + 1}</td>
                                <td className="p-3">
                                  <FormField
                                    control={form.control}
                                    name={`items_requeridos.${index}.especificaciones`}
                                    render={({ field }) => (
                                      <FormItem className="space-y-1">
                                        <FormControl>
                                          <Input placeholder="Descripción del ítem" className="h-9" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                </td>
                                <td className="p-3">
                                  <FormField
                                    control={form.control}
                                    name={`items_requeridos.${index}.cantidad`}
                                    render={({ field }) => (
                                      <FormItem className="space-y-1">
                                        <FormControl>
                                          <Input
                                            type="number"
                                            min="1"
                                            className="h-9 tabular-nums"
                                            {...field}
                                            onChange={(e) => field.onChange(Number.parseInt(e.target.value) || 1)}
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                </td>
                                <td className="p-3 pt-3.5 text-center">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Eliminar ítem"
                                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                    onClick={() => {
                                      const items = form.getValues("items_requeridos") ?? []
                                      form.setValue(
                                        "items_requeridos",
                                        items.filter((_, i) => i !== index),
                                      )
                                    }}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <FormField
                      control={form.control}
                      name="motivo_requerimiento"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Motivo de Requerimiento</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Describe el motivo del requerimiento"
                              className="min-h-[90px] resize-none"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )}
              </div>

              <FormField
                control={form.control}
                name="reason"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Razón / Descripción General</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Describe detalladamente el motivo de tu solicitud..."
                        className="min-h-[120px] resize-none"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-3 pt-4 border-t border-border">
                <div>
                  <FormLabel className="text-sm font-semibold">Documentos de Soporte</FormLabel>
                  <CardDescription className="mt-0.5">
                    Puedes adjuntar archivos (PDF, Word, imágenes). Máximo 10 MB por archivo.
                  </CardDescription>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div
                    className="border-2 border-dashed border-border rounded-xl p-6 flex flex-col items-center justify-center bg-muted/40 hover:bg-accent/50 transition-colors cursor-pointer text-center"
                    onClick={() => document.getElementById("file-upload")?.click()}
                  >
                    <div className="p-2.5 bg-card border border-border rounded-xl mb-2.5">
                      <Upload className="h-5 w-5 text-primary" />
                    </div>
                    <p className="text-sm font-medium text-foreground">Haz clic para subir archivos</p>
                    <p className="text-xs text-muted-foreground mt-0.5">PDF, DOCX, JPG, PNG (máx. 10 MB)</p>
                    <Input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif"
                      onChange={handleFileUpload}
                      className="hidden"
                      id="file-upload"
                    />
                  </div>

                  <div className="space-y-2.5">
                    {uploadedFiles.length === 0 ? (
                      <div className="min-h-[116px] h-full rounded-xl border border-dashed border-border bg-muted/20 flex items-center justify-center p-4 text-muted-foreground text-sm">
                        No hay archivos seleccionados
                      </div>
                    ) : (
                      uploadedFiles.map((file, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between gap-2 p-3 bg-card border border-border rounded-xl"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2 bg-muted rounded-lg shrink-0">
                              <FileText className="h-4 w-4 text-muted-foreground" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {(file.size / 1024 / 1024).toFixed(2)} MB
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Quitar ${file.name}`}
                            onClick={() => removeFile(index)}
                            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-5 border-t border-border">
                <Button variant="outline" asChild>
                  <Link href="/requests/new">Cancelar</Link>
                </Button>
                <Button type="submit" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    "Enviar Solicitud"
                  )}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </motion.div>
  )
}
