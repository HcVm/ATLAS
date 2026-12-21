"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { Building2, ArrowLeft, Loader2, Palette, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import Link from "next/link"
import { createNotification } from "@/lib/notifications"
import { ClarityFormHeader, ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"

const formSchema = z.object({
  name: z.string().min(3, {
    message: "El nombre debe tener al menos 3 caracteres.",
  }),
  description: z.string().optional(),
  color: z.string().regex(/^#[0-9A-F]{6}$/i, {
    message: "Debe ser un color hexadecimal válido (ej: #FF0000)",
  }),
})

// Colores predefinidos para departamentos
const predefinedColors = [
  { name: "Rojo", value: "#EF4444" },
  { name: "Verde", value: "#10B981" },
  { name: "Azul", value: "#3B82F6" },
  { name: "Púrpura", value: "#8B5CF6" },
  { name: "Ámbar", value: "#F59E0B" },
  { name: "Cian", value: "#06B6D4" },
  { name: "Lima", value: "#84CC16" },
  { name: "Rosa", value: "#EC4899" },
  { name: "Teal", value: "#14B8A6" },
  { name: "Naranja", value: "#F97316" },
  { name: "Violeta", value: "#A855F7" },
  { name: "Índigo", value: "#6366F1" },
]

export default function NewDepartmentPage() {
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()

  // Determinar si estamos en vista general
  const isGeneralView = !selectedCompany || selectedCompany.code === "general" || !selectedCompany.id

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      color: "#3B82F6", // Azul por defecto
    },
  })

  // Verificar permisos al cargar la página
  useEffect(() => {
    if (isGeneralView) {
      toast({
        title: "Empresa requerida",
        description: "Debes seleccionar una empresa específica para crear departamentos.",
        variant: "destructive",
      })
      router.push("/departments")
    }
  }, [isGeneralView, router, toast])

  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!user || user.role !== "admin") {
      toast({
        title: "Error",
        description: "No tienes permisos para crear departamentos.",
        variant: "destructive",
      })
      return
    }

    if (isGeneralView || !selectedCompany?.id) {
      toast({
        title: "Error",
        description: "Debes seleccionar una empresa específica para crear departamentos.",
        variant: "destructive",
      })
      return
    }

    setLoading(true)
    try {
      // Crear departamento vinculado a la empresa seleccionada
      const { data: department, error } = await supabase
        .from("departments")
        .insert({
          name: values.name,
          description: values.description || null,
          color: values.color,
          company_id: selectedCompany.id, // VINCULACIÓN AUTOMÁTICA
        })
        .select()
        .single()

      if (error) throw error

      // Crear notificación para el administrador
      await createNotification({
        userId: user.id,
        title: "Departamento creado con éxito",
        message: `Has creado el departamento "${values.name}" para ${selectedCompany.name}`,
        type: "department_created",
        relatedId: department.id,
        companyId: selectedCompany.id,
      })

      toast({
        title: "Departamento creado",
        description: `El departamento "${values.name}" se ha creado correctamente para ${selectedCompany.name}.`,
      })

      router.push("/departments")
    } catch (error: any) {
      console.error("Error creating department:", error)
      toast({
        title: "Error",
        description: error.message || "No se pudo crear el departamento.",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  // Si estamos en vista general, mostrar mensaje de error
  if (isGeneralView) {
    return (
      <div className="min-h-screen">
        <div className="max-w-4xl mx-auto p-3 sm:p-4 lg:p-6">
          <Card className="border-destructive/30 bg-destructive/10">
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <AlertCircle className="h-8 w-8 text-destructive flex-shrink-0" />
                <div>
                  <h3 className="text-lg font-semibold text-destructive">Empresa requerida</h3>
                  <p className="text-sm text-destructive/90 mt-1">
                    Para crear departamentos, debes seleccionar una empresa específica en el selector de empresas.
                  </p>
                  <Button asChild className="mt-4" variant="outline">
                    <Link href="/departments">
                      <ArrowLeft className="h-4 w-4 mr-2" />
                      Volver a Departamentos
                    </Link>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-w-0 mx-auto w-full max-w-5xl space-y-6">
      <ClarityFormHeader
        backHref="/departments"
        backLabel="Volver a Departamentos"
        eyebrow={selectedCompany?.name || "Organización"}
        title="Nuevo departamento"
        description="El departamento se vinculará automáticamente a la empresa seleccionada."
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2">
          <ClarityFormSection
            title="Datos del departamento"
            description="Nombre visible y resumen de funciones dentro de la organización."
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre *</FormLabel>
                  <FormControl>
                    <Input placeholder="Ej: Logística y Almacén" {...field} />
                  </FormControl>
                  <FormDescription>Nombre descriptivo del departamento.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripción</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Descripción detallada del departamento"
                      className="min-h-[110px] resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Información adicional sobre sus funciones (opcional).</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </ClarityFormSection>

          <ClarityFormSection
            title="Color identificador"
            description="Se utiliza como punto sutil para distinguir el área en movimientos y tableros."
          >
            <FormField
              control={form.control}
              name="color"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Color hexadecimal</FormLabel>
                  <FormControl>
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <Input
                          type="color"
                          className="h-10 w-14 shrink-0 cursor-pointer rounded-xl p-1"
                          {...field}
                        />
                        <Input placeholder="#3B82F6" className="font-mono" {...field} />
                        <div
                          className="h-10 w-10 shrink-0 rounded-xl border border-border"
                          style={{ backgroundColor: field.value }}
                        />
                      </div>

                      <div className="grid grid-cols-6 gap-2 sm:grid-cols-12">
                        {predefinedColors.map((color) => (
                          <button
                            key={color.value}
                            type="button"
                            className="h-8 w-8 rounded-lg border border-border transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-foreground/25"
                            style={{ backgroundColor: color.value }}
                            onClick={() => field.onChange(color.value)}
                            title={color.name}
                          />
                        ))}
                      </div>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </ClarityFormSection>

          <ClarityFormFooter note={`Empresa vinculada: ${selectedCompany?.name}`}>
            <Button variant="outline" asChild className="rounded-xl px-5">
              <Link href="/departments">Cancelar</Link>
            </Button>
            <Button type="submit" disabled={loading} className="rounded-xl px-6">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Crear departamento
            </Button>
          </ClarityFormFooter>
        </form>
      </Form>
    </div>
  )
}
