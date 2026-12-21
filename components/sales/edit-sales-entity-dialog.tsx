"use client"

import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface SalesEntity {
  id: string
  name: string
  ruc: string
  executing_unit: string | null
  fiscal_address: string | null
  email: string | null
  contact_person: string | null
  client_type: "private" | "government" | null
}

interface EditSalesEntityDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  entity: SalesEntity
  onSuccess: () => void
}

const formSchema = z.object({
  name: z.string().min(1, "El nombre es requerido"),
  ruc: z.string().min(1, "El RUC es requerido").max(11, "El RUC no puede tener más de 11 caracteres"),
  executing_unit: z.string().nullable(),
  fiscal_address: z.string().nullable(),
  email: z.string().email("Formato de email inválido").nullable().or(z.literal("")),
  contact_person: z.string().nullable(),
  client_type: z.enum(["private", "government"], {
    message: "Debe seleccionar un tipo de cliente",
  }),
})

export function EditSalesEntityDialog({ open, onOpenChange, entity, onSuccess }: EditSalesEntityDialogProps) {
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: entity.name,
      ruc: entity.ruc,
      executing_unit: entity.executing_unit,
      fiscal_address: entity.fiscal_address,
      email: entity.email,
      contact_person: entity.contact_person,
      client_type: entity.client_type || "private",
    },
  })

  useEffect(() => {
    if (entity) {
      form.reset({
        name: entity.name,
        ruc: entity.ruc,
        executing_unit: entity.executing_unit,
        fiscal_address: entity.fiscal_address,
        email: entity.email,
        contact_person: entity.contact_person,
        client_type: entity.client_type || "private",
      })
    }
  }, [entity, form])

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    try {
      const { error } = await supabase
        .from("sales_entities")
        .update({
          name: values.name,
          ruc: values.ruc,
          executing_unit: values.executing_unit,
          fiscal_address: values.fiscal_address,
          email: values.email || null,
          contact_person: values.contact_person,
          client_type: values.client_type,
          updated_at: new Date().toISOString(),
        })
        .eq("id", entity.id)

      if (error) throw error

      toast.success("Entidad de venta actualizada exitosamente.")
      onSuccess()
      onOpenChange(false)
    } catch (error: any) {
      console.error("Error updating sales entity:", error)
      toast.error("Error al actualizar la entidad de venta: " + error.message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-dialog sm:max-w-xl">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle>Editar Entidad de Venta</DialogTitle>
          <DialogDescription>Modifica los datos de la entidad de venta seleccionada.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0">
            <div className="atlas-dialog-body space-y-5">
              {/* Identificación */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Identificación
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>Razón Social</FormLabel>
                        <FormControl>
                          <Input placeholder="Nombre de la entidad" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="ruc"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>RUC</FormLabel>
                        <FormControl>
                          <Input placeholder="RUC de la entidad" className="font-mono" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="client_type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tipo de Cliente</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecciona el tipo de cliente" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="private">Privado</SelectItem>
                            <SelectItem value="government">Público (Gubernamental)</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="executing_unit"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>Unidad Ejecutora (Opcional)</FormLabel>
                        <FormControl>
                          <Input placeholder="Unidad Ejecutora" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Contacto y Ubicación */}
              <div className="space-y-3 pt-2 border-t border-border">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Contacto y Ubicación
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="contact_person"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Persona de Contacto (Opcional)</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Nombre de la persona de contacto"
                            {...field}
                            value={field.value || ""}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Correo Electrónico (Opcional)</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="correo@ejemplo.com" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="fiscal_address"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>Dirección Fiscal (Opcional)</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Dirección fiscal de la entidad"
                            rows={2}
                            {...field}
                            value={field.value || ""}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="atlas-dialog-footer flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:space-x-0">
              <Button variant="outline" onClick={() => onOpenChange(false)} type="button">
                Cancelar
              </Button>
              <Button type="submit">Guardar Cambios</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
