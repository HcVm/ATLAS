"use client"

import type React from "react"

import { useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ArrowLeft, Save, Loader2, RefreshCw } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { useToast } from "@/hooks/use-toast"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Slider } from "@/components/ui/slider"

interface Department {
  id: string
  name: string
  description?: string
  color: string
  created_at: string
  updated_at: string
}

// Función para convertir RGB a Hexadecimal
const rgbToHex = (r: number, g: number, b: number): string => {
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)
}

// Función para convertir Hexadecimal a RGB
const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  return result
    ? {
        r: Number.parseInt(result[1], 16),
        g: Number.parseInt(result[2], 16),
        b: Number.parseInt(result[3], 16),
      }
    : null
}

// Función para determinar si un color es oscuro (para elegir texto blanco o negro)
const isColorDark = (hex: string): boolean => {
  const rgb = hexToRgb(hex)
  if (!rgb) return true
  const { r, g, b } = rgb
  // Fórmula para calcular la luminosidad percibida
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance < 0.5
}

export default function EditDepartmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const { user: currentUser } = useAuth()
  const { toast } = useToast()
  const [department, setDepartment] = useState<Department | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState("basic")

  // Estado para el color
  const [colorHex, setColorHex] = useState("#3B82F6") // Azul por defecto
  const [colorRgb, setColorRgb] = useState({ r: 59, g: 130, b: 246 })

  const [formData, setFormData] = useState({
    name: "",
    description: "",
  })

  // Función para verificar si el usuario es administrador
  const isAdmin = (user: any): boolean => {
    return user?.role === "admin" || user?.role === "supervisor"
  }

  useEffect(() => {
    if (currentUser) {
      if (isAdmin(currentUser)) {
        fetchDepartment()
      } else {
        toast({
          title: "Acceso denegado",
          description: "No tienes permisos para acceder a esta página.",
          variant: "destructive",
        })
        router.push("/departments")
      }
    }
  }, [currentUser, id])

  // Actualizar RGB cuando cambia el hex
  useEffect(() => {
    const rgb = hexToRgb(colorHex)
    if (rgb) {
      setColorRgb(rgb)
    }
  }, [colorHex])

  // Actualizar Hex cuando cambia RGB
  useEffect(() => {
    const hex = rgbToHex(colorRgb.r, colorRgb.g, colorRgb.b)
    setColorHex(hex)
  }, [colorRgb])

  const fetchDepartment = async () => {
    try {
      console.log(`Fetching department: ${id}`)

      const response = await fetch(`/api/departments/${id}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      })

      console.log(`Response status: ${response.status}`)

      if (!response.ok) {
        if (response.status === 404) {
          toast({
            title: "Departamento no encontrado",
            description: "El departamento que intentas editar no existe.",
            variant: "destructive",
          })
          router.push("/departments")
          return
        }

        const errorData = await response.json()
        console.error("Error response:", errorData)
        throw new Error(errorData.error || "Error al cargar el departamento")
      }

      const data = await response.json()
      console.log("Department data received:", data)

      setDepartment(data)
      setFormData({
        name: data.name || "",
        description: data.description || "",
      })

      // Si el color está en formato hexadecimal, usarlo directamente
      if (data.color && data.color.startsWith("#")) {
        setColorHex(data.color)
      }
      // Si el color está en formato clase Tailwind, convertirlo a hex
      else if (data.color && data.color.startsWith("bg-")) {
        // Colores predefinidos para conversión
        const colorMap: Record<string, string> = {
          "bg-red-500": "#EF4444",
          "bg-blue-500": "#3B82F6",
          "bg-green-500": "#10B981",
          "bg-yellow-500": "#F59E0B",
          "bg-purple-500": "#8B5CF6",
          "bg-pink-500": "#EC4899",
          "bg-indigo-500": "#6366F1",
          "bg-gray-500": "#6B7280",
          "bg-orange-500": "#F97316",
          "bg-teal-500": "#14B8A6",
        }
        setColorHex(colorMap[data.color] || "#3B82F6")
      } else {
        // Color por defecto si no hay coincidencia
        setColorHex("#3B82F6")
      }
    } catch (error: any) {
      console.error("Error fetching department:", error)
      toast({
        title: "Error",
        description: error.message || "No se pudo cargar el departamento",
        variant: "destructive",
      })
      router.push("/departments")
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.name.trim()) {
      toast({
        title: "Error de validación",
        description: "El nombre del departamento es requerido.",
        variant: "destructive",
      })
      return
    }

    setSaving(true)

    try {
      console.log(`Updating department: ${id}`)

      // Usar el color hexadecimal para guardar en la base de datos
      const updateData = {
        name: formData.name.trim(),
        description: formData.description?.trim() || null,
        color: colorHex, // Guardar el color en formato hexadecimal
      }

      console.log("Form data:", updateData)

      const response = await fetch(`/api/departments/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updateData),
      })

      console.log(`Update response status: ${response.status}`)

      if (!response.ok) {
        const errorData = await response.json()
        console.error("Update error response:", errorData)
        throw new Error(errorData.error || "Error al actualizar departamento")
      }

      const result = await response.json()
      console.log("Update result:", result)

      toast({
        title: "Departamento actualizado",
        description: "El departamento se ha actualizado correctamente",
      })

      // Esperar un poco antes de redirigir para que el usuario vea el mensaje
      setTimeout(() => {
        router.push("/departments")
      }, 1500)
    } catch (error: any) {
      console.error("Error updating department:", error)
      toast({
        title: "Error",
        description: error.message || "No se pudo actualizar el departamento",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  const handleRandomColor = () => {
    const r = Math.floor(Math.random() * 256)
    const g = Math.floor(Math.random() * 256)
    const b = Math.floor(Math.random() * 256)
    setColorRgb({ r, g, b })
  }

  if (!currentUser) {
    return (
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando...</p>
        </CardContent>
      </Card>
    )
  }

  if (!isAdmin(currentUser)) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <h1 className="atlas-heading">Acceso Denegado</h1>
          <CardDescription>No tienes permisos para acceder a esta página.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4 text-center">
          <p className="text-sm text-muted-foreground">Tu rol actual: {currentUser.role}</p>
          <Button variant="outline" onClick={() => router.push("/departments")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Departamentos
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (loading) {
    return (
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando departamento...</p>
        </CardContent>
      </Card>
    )
  }

  if (!department) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <h1 className="atlas-heading">Departamento no encontrado</h1>
          <CardDescription>El departamento que buscas no existe.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button onClick={() => router.push("/departments")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Departamentos
          </Button>
        </CardContent>
      </Card>
    )
  }

  const textColor = isColorDark(colorHex) ? "text-white" : "text-slate-900"

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => router.push("/departments")}
            className="text-muted-foreground hover:text-foreground -ml-2"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Departamentos
          </Button>
          <div>
            <h1 className="atlas-heading text-foreground">Editar Departamento<span className="text-coral" aria-hidden="true">.</span></h1>
            <p className="text-muted-foreground">
              Modifica la información e identidad visual de <span className="font-semibold text-foreground">{department.name}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/departments")}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Guardar Cambios
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="atlas-editor">
        <Card>
          <CardHeader>
            <CardTitle>Información del Departamento</CardTitle>
            <CardDescription>Actualiza los detalles y la apariencia visual</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
              <TabsList>
                <TabsTrigger value="basic">Información Básica</TabsTrigger>
                <TabsTrigger value="color">Color del Departamento</TabsTrigger>
              </TabsList>

              <TabsContent value="basic" className="mt-0 space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="name">Nombre del Departamento *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    disabled={saving}
                    required
                    placeholder="Ej. Recursos Humanos"
                    className="h-11"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Descripción</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    disabled={saving}
                    rows={5}
                    placeholder="Descripción breve de las funciones de este departamento..."
                    className="resize-none"
                  />
                </div>
              </TabsContent>

              <TabsContent value="color" className="mt-0 space-y-6">
                <div className="space-y-2.5">
                  <Label htmlFor="colorHex">Selector de Color</Label>
                  <div className="flex items-center gap-3">
                    <div className="relative flex-1 min-w-0">
                      <div
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border border-border shadow-sm"
                        style={{ backgroundColor: colorHex }}
                      />
                      <Input
                        id="colorHex"
                        type="text"
                        value={colorHex}
                        onChange={(e) => setColorHex(e.target.value)}
                        className="pl-10 font-mono h-11 uppercase"
                        maxLength={7}
                      />
                    </div>
                    <div className="relative w-12 h-11 shrink-0 overflow-hidden rounded-lg border border-border cursor-pointer">
                      <input
                        type="color"
                        value={colorHex}
                        onChange={(e) => setColorHex(e.target.value)}
                        aria-label="Selector de color visual"
                        className="absolute -top-2 -left-2 w-16 h-16 p-0 border-0 cursor-pointer"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handleRandomColor}
                      title="Generar color aleatorio"
                      aria-label="Generar color aleatorio"
                      className="h-11 w-11 shrink-0"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="min-w-0 space-y-5 rounded-xl border border-border bg-muted/50 p-5">
                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="red" className="text-muted-foreground">Rojo (R)</Label>
                      <span className="text-xs font-mono bg-card px-2 py-0.5 rounded-md border border-border text-foreground tabular-nums">
                        {colorRgb.r}
                      </span>
                    </div>
                    <Slider
                      id="red"
                      min={0}
                      max={255}
                      step={1}
                      value={[colorRgb.r]}
                      onValueChange={(value) => setColorRgb({ ...colorRgb, r: value[0] })}
                      className="[&_[role=slider]]:bg-red-500 [&_[role=slider]]:border-red-600 [&_[role=slider]]:h-5 [&_[role=slider]]:w-5"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="green" className="text-muted-foreground">Verde (G)</Label>
                      <span className="text-xs font-mono bg-card px-2 py-0.5 rounded-md border border-border text-foreground tabular-nums">
                        {colorRgb.g}
                      </span>
                    </div>
                    <Slider
                      id="green"
                      min={0}
                      max={255}
                      step={1}
                      value={[colorRgb.g]}
                      onValueChange={(value) => setColorRgb({ ...colorRgb, g: value[0] })}
                      className="[&_[role=slider]]:bg-emerald-500 [&_[role=slider]]:border-emerald-600 [&_[role=slider]]:h-5 [&_[role=slider]]:w-5"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="blue" className="text-muted-foreground">Azul (B)</Label>
                      <span className="text-xs font-mono bg-card px-2 py-0.5 rounded-md border border-border text-foreground tabular-nums">
                        {colorRgb.b}
                      </span>
                    </div>
                    <Slider
                      id="blue"
                      min={0}
                      max={255}
                      step={1}
                      value={[colorRgb.b]}
                      onValueChange={(value) => setColorRgb({ ...colorRgb, b: value[0] })}
                      className="[&_[role=slider]]:bg-blue-500 [&_[role=slider]]:border-blue-600 [&_[role=slider]]:h-5 [&_[role=slider]]:w-5"
                    />
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card className="lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle className="text-base">Vista Previa y Metadatos</CardTitle>
            <CardDescription>Así se verá el departamento en etiquetas y tableros</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 pt-5">
            <div
              className={`h-28 rounded-xl flex flex-col items-center justify-center px-4 text-center border border-black/10 transition-colors duration-200 ${textColor}`}
              style={{ backgroundColor: colorHex }}
            >
              <span className="text-lg font-bold tracking-tight line-clamp-2">
                {formData.name || "Nombre del Departamento"}
              </span>
              <span className="text-xs opacity-80 mt-1 font-mono uppercase">{colorHex}</span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 p-3">
              <span className="text-xs font-medium text-muted-foreground">Insignia</span>
              <span
                className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold border border-black/10 ${textColor}`}
                style={{ backgroundColor: colorHex }}
              >
                {formData.name || "Departamento"}
              </span>
            </div>

            {formData.description && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Resumen</p>
                <p className="text-sm text-foreground/90 leading-relaxed">{formData.description}</p>
              </div>
            )}

            <dl className="space-y-2.5 border-t border-border pt-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Creado</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {department.created_at ? new Date(department.created_at).toLocaleDateString("es-PE") : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Última edición</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {department.updated_at ? new Date(department.updated_at).toLocaleDateString("es-PE") : "—"}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </form>
  )
}
