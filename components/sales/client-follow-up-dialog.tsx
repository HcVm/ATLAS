"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Loader2, MessageSquare } from "lucide-react"

interface ClientFollowUp {
  id: string
  status: string
  notes: string | null
  created_at: string | null
  created_by?: string | null
}

interface ClientFollowUpDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  clientId: string
  clientName: string
  companyId: string | undefined
  onSuccess: () => void
}

const followUpSchema = z.object({
  status: z.enum(["por_contactar", "contactado", "negociando", "inactivo", "descartado"], {
    message: "Debe seleccionar un estado",
  }),
  notes: z.string().min(1, "Las notas son requeridas").max(1000, "Las notas no pueden exceder 1000 caracteres"),
})

export function ClientFollowUpDialog({
  open,
  onOpenChange,
  clientId,
  clientName,
  companyId,
  onSuccess,
}: ClientFollowUpDialogProps) {
  const [followUps, setFollowUps] = useState<ClientFollowUp[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const form = useForm<z.infer<typeof followUpSchema>>({
    resolver: zodResolver(followUpSchema),
    defaultValues: {
      status: "por_contactar",
      notes: "",
    },
  })

  useEffect(() => {
    if (open && clientId) {
      fetchFollowUpHistory()
    }
  }, [open, clientId])

  const fetchFollowUpHistory = async () => {
    setLoadingHistory(true)
    try {
      const { data, error } = await supabase
        .from("client_follow_ups")
        .select("id, status, notes, created_at, created_by")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false })

      if (error) throw error
      setFollowUps(data || [])
    } catch (error: any) {
      toast.error("Error al cargar el historial: " + error.message)
    } finally {
      setLoadingHistory(false)
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "por_contactar":
        return "Por Contactar"
      case "contactado":
        return "Contactado"
      case "negociando":
        return "Negociando"
      case "inactivo":
        return "Inactivo"
      case "descartado":
        return "Descartado"
      default:
        return "No definido"
    }
  }

  const getStatusVariant = (status: string): any => {
    switch (status) {
      case "por_contactar":
        return "secondary"
      case "contactado":
        return "default"
      case "negociando":
        return "outline"
      case "inactivo":
        return "secondary"
      case "descartado":
        return "destructive"
      default:
        return "outline"
    }
  }

  const onSubmit = async (values: z.infer<typeof followUpSchema>) => {
    if (!companyId) {
      toast.error("Empresa no identificada")
      return
    }

    try {
      const { error } = await supabase.from("client_follow_ups").insert([
        {
          client_id: clientId,
          company_id: companyId,
          status: values.status,
          notes: values.notes,
        },
      ])

      if (error) throw error
      toast.success("Seguimiento registrado exitosamente")
      form.reset()
      await fetchFollowUpHistory()
      onSuccess()
    } catch (error: any) {
      toast.error("Error al registrar seguimiento: " + error.message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-dialog max-w-3xl">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-primary shrink-0" />
            <span className="truncate">Seguimiento · {clientName}</span>
          </DialogTitle>
          <DialogDescription>
            Registra y visualiza el historial de seguimiento del cliente.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-2 flex-1 min-h-0 overflow-hidden">
          {/* Formulario de nuevo seguimiento */}
          <div className="flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-border bg-card">
            <h3 className="text-sm font-semibold text-foreground px-6 pt-5 pb-3 flex items-center gap-2 shrink-0">
              <span className="w-2 h-2 rounded-full bg-primary" />
              Nuevo Seguimiento
            </h3>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 px-6 pb-6 flex-1 min-h-0 overflow-y-auto">
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Estado *</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecciona un estado" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="por_contactar">Por Contactar</SelectItem>
                          <SelectItem value="contactado">Contactado</SelectItem>
                          <SelectItem value="negociando">Negociando</SelectItem>
                          <SelectItem value="inactivo">Inactivo</SelectItem>
                          <SelectItem value="descartado">Descartado</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notas *</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Describe el resultado del contacto, observaciones, etc..."
                          className="resize-none min-h-[140px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                      <p className="text-xs tabular-nums text-muted-foreground text-right">
                        {field.value.length}/1000
                      </p>
                    </FormItem>
                  )}
                />

                <Button type="submit" disabled={form.formState.isSubmitting} className="w-full">
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Registrar Seguimiento
                </Button>
              </form>
            </Form>
          </div>

          {/* Historial de seguimientos */}
          <div className="flex flex-col min-h-0 bg-muted/35">
            <h3 className="text-sm font-semibold text-foreground px-6 pt-5 pb-3 flex items-center gap-2 shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Historial ({followUps.length})
            </h3>
            {loadingHistory ? (
              <div className="flex items-center justify-center py-12 flex-1">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : followUps.length === 0 ? (
              <div className="text-center py-12 px-6 text-muted-foreground flex-1 flex flex-col items-center justify-center">
                <MessageSquare className="h-10 w-10 text-muted-foreground/40 mb-3" />
                <p className="text-sm font-medium text-foreground">No hay historial</p>
                <p className="text-xs mt-1 max-w-[220px]">Los seguimientos registrados aparecerán aquí.</p>
              </div>
            ) : (
              <ScrollArea className="flex-1 min-h-0">
                <div className="space-y-3 px-6 pb-6">
                  {followUps.map((followUp) => (
                    <div
                      key={followUp.id}
                      className="border border-border rounded-xl p-3.5 space-y-2.5 bg-card"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant={getStatusVariant(followUp.status)} className="capitalize">
                          {getStatusLabel(followUp.status)}
                        </Badge>
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {followUp.created_at
                            ? new Date(followUp.created_at).toLocaleDateString("es-ES", {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "-"}
                        </span>
                      </div>
                      {followUp.notes && (
                        <p className="text-sm text-foreground leading-relaxed pl-2.5 border-l-2 border-border">
                          {followUp.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
