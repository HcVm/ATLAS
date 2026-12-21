"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth-context"
import { supabase } from "@/lib/supabase"
import { ChevronLeft, Save, Package, ListChecks, Boxes, AlertCircle, Barcode, Box } from "lucide-react"
import Link from "next/link"
import { useCompany } from "@/lib/company-context"
import { InternalCategoryCreatorDialog } from "@/components/ui/internal-category-creator-dialog"
import { ClarityFormHeader, ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"
import { motion } from "framer-motion"

interface Category {
  id: string
  name: string
  color: string
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { 
    opacity: 1, 
    y: 0,
    transition: { duration: 0.4 }
  }
}

export default function NewInternalProductPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany, allCompanies } = useCompany() // added allCompanies from context
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [generatedCodeDisplay, setGeneratedCodeDisplay] = useState<string>(
    "Formato: EMPRESA-CATEGORÍA-AÑO-CORRELATIVO (ej: EMP-TEC-2026-001)",
  )
  const [categorySelectOpen, setCategorySelectOpen] = useState(false)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    category_id: "",
    unit_of_measure: "unidad",
    minimum_stock: "0",
    cost_price: "",
    location: "",
    is_serialized: true,
  })

  useEffect(() => {
    const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

    if (companyId) {
      const activeCompany = allCompanies.find((c) => c.id === companyId)
      if (activeCompany?.code && !formData.location) {
        setFormData((prev) => ({
          ...prev,
          location: `Almacén Interno ${activeCompany.code.toUpperCase()}`,
        }))
      }

      fetchCategories(companyId)
      setGeneratedCodeDisplay("Generando...")
    } else {
      setGeneratedCodeDisplay("Selecciona una empresa para generar el código.")
      setLoading(false)
    }
  }, [user, selectedCompany, allCompanies])

  const fetchCategories = async (companyId: string) => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from("internal_product_categories")
        .select("id, name, color")
        .or(`company_id.eq.${companyId},company_id.is.null`)
        .order("name")
      if (error) throw error
      setCategories((data || []).map((c) => ({ ...c, color: c.color || "#3b82f6" })))
    } catch (error) {
      console.error("Error fetching categories:", error)
      toast.error("Error al cargar categorías")
    } finally {
      setLoading(false)
    }
  }

  const handleCategoryCreated = (newCategory: Category) => {
    setCategories((prev) => [...prev, newCategory].sort((a, b) => a.name.localeCompare(b.name)))
    setFormData((prev) => ({ ...prev, category_id: newCategory.id }))
    setCategorySelectOpen(false)
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target
    setFormData((prev) => ({ ...prev, [id]: value }))
  }

  const handleSelectChange = (id: string, value: string) => {
    setFormData((prev) => ({ ...prev, [id]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

    if (!companyId) {
      toast.error("No hay empresa seleccionada. Por favor, selecciona una empresa.")
      setIsSubmitting(false)
      return
    }

    if (!user?.id) {
      toast.error("Usuario no autenticado.")
      setIsSubmitting(false)
      return
    }

    if (!formData.name.trim() || !formData.category_id || !formData.unit_of_measure.trim()) {
      toast.error("Por favor, completa todos los campos requeridos.")
      setIsSubmitting(false)
      return
    }

    const parsedCostPrice = Number.parseFloat(formData.cost_price)
    const parsedMinimumStock = Number.parseInt(formData.minimum_stock)

    if (isNaN(parsedCostPrice) || parsedCostPrice < 0) {
      toast.error("El precio de costo debe ser un número válido y no negativo.")
      setIsSubmitting(false)
      return
    }

    if (isNaN(parsedMinimumStock) || parsedMinimumStock < 0) {
      toast.error("El stock mínimo debe ser un número válido y no negativo.")
      setIsSubmitting(false)
      return
    }

    try {
      const payload: any = {
        name: formData.name,
        description: formData.description,
        category_id: formData.category_id,
        unit_of_measure: formData.unit_of_measure,
        cost_price: parsedCostPrice,
        location: formData.location,
        is_serialized: formData.is_serialized, // Explicitly include this
        minimum_stock: parsedMinimumStock,
        current_stock: 0,
        company_id: companyId,
        created_by: user.id,
      }

      console.log("[v0] Creating product with payload:", payload)

      const response = await fetch("/api/internal-products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || "Error al crear el producto.")
      }

      toast.success(
        "Producto interno creado exitosamente. Ahora puedes generar un movimiento de entrada para agregar stock.",
      )
      router.push("/warehouse/internal/products")
    } catch (error: any) {
      console.error("Error creating product:", error)
      toast.error(error.message || "No se pudo crear el producto. Intente nuevamente.")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Package className="h-8 w-8 animate-spin" />
      </div>
    )
  }

  const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 mx-auto w-full max-w-5xl space-y-6"
    >
      <ClarityFormHeader
        backHref="/warehouse/internal/products"
        backLabel="Volver a Productos Internos"
        eyebrow="Almacén Interno"
        title="Nuevo producto interno"
        description="El stock inicial se agregará mediante movimientos de entrada."
      />

      <form onSubmit={handleSubmit} className="space-y-2">
        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Información principal"
            description="Nombre, categoría, descripción técnica y ubicación predeterminada."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">Nombre del producto *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Ej: Laptop HP ProBook 450 G9"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="category_id">Categoría *</Label>
                <Select
                  value={formData.category_id}
                  onValueChange={(value) => handleSelectChange("category_id", value)}
                  open={categorySelectOpen}
                  onOpenChange={setCategorySelectOpen}
                  required
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        <div className="flex items-center gap-2">
                          <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: category.color }} />
                          {category.name}
                        </div>
                      </SelectItem>
                    ))}
                    {companyId && (
                      <div className="mt-1 border-t border-border p-1 pt-1">
                        <InternalCategoryCreatorDialog
                          companyId={companyId}
                          onCategoryCreated={handleCategoryCreated}
                        />
                      </div>
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Descripción</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Descripción detallada, especificaciones técnicas, etc."
                rows={4}
                className="min-h-[100px] resize-y"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="code">Código del producto</Label>
                <div className="relative">
                  <Barcode className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="code" value={generatedCodeDisplay} readOnly disabled className="pl-9 font-mono" />
                </div>
                <p className="text-xs text-muted-foreground">Se genera automáticamente al guardar.</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="location">Ubicación predeterminada</Label>
                <Input
                  id="location"
                  value={formData.location}
                  onChange={handleChange}
                  placeholder="Ej: Almacén Principal, Estante A1"
                />
              </div>
            </div>
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Tipo e inventario"
            description="Elige si se rastrea por número de serie único o por cantidad a granel."
          >
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                className={`flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-colors ${
                  formData.is_serialized
                    ? "border-foreground bg-muted/50 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:border-foreground/40"
                }`}
                onClick={() => setFormData((prev) => ({ ...prev, is_serialized: true }))}
              >
                <ListChecks className="h-5 w-5" />
                <div>
                  <div className="text-sm font-semibold">Activo fijo</div>
                  <div className="text-[11px] text-muted-foreground">Serializado</div>
                </div>
              </button>

              <button
                type="button"
                className={`flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-colors ${
                  !formData.is_serialized
                    ? "border-foreground bg-muted/50 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:border-foreground/40"
                }`}
                onClick={() => setFormData((prev) => ({ ...prev, is_serialized: false }))}
              >
                <Boxes className="h-5 w-5" />
                <div>
                  <div className="text-sm font-semibold">Consumible</div>
                  <div className="text-[11px] text-muted-foreground">A granel</div>
                </div>
              </button>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/35 p-3 text-xs text-muted-foreground">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                {formData.is_serialized
                  ? "Genera números de serie únicos para cada unidad. Ideal para equipos, herramientas y activos fijos."
                  : "Control por cantidad total sin números de serie. Ideal para materiales, repuestos pequeños y consumibles."}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="unit_of_measure">Unidad de medida *</Label>
                <Select
                  value={formData.unit_of_measure}
                  onValueChange={(value) => handleSelectChange("unit_of_measure", value)}
                  required
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona una unidad" />
                  </SelectTrigger>
                  <SelectContent>
                    {["unidad", "caja", "litro", "kilogramo", "metro", "galon", "paquete", "juego", "par"].map((unit) => (
                      <SelectItem key={unit} value={unit}>
                        {unit.charAt(0).toUpperCase() + unit.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cost_price">Costo (S/)</Label>
                <Input
                  id="cost_price"
                  type="number"
                  step="0.01"
                  value={formData.cost_price}
                  onChange={handleChange}
                  placeholder="0.00"
                  min="0"
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="minimum_stock">Stock mín.</Label>
                <Input
                  id="minimum_stock"
                  type="number"
                  value={formData.minimum_stock}
                  onChange={handleChange}
                  placeholder="0"
                  min="0"
                  className="tabular-nums"
                />
              </div>
            </div>
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormFooter>
            <Button type="button" variant="outline" asChild className="rounded-xl px-5">
              <Link href="/warehouse/internal/products">Cancelar</Link>
            </Button>
            <Button type="submit" disabled={isSubmitting} className="min-w-[160px] rounded-xl px-6">
              {isSubmitting ? "Guardando..." : (
                <>
                  <Save className="mr-1.5 h-4 w-4" />
                  Crear producto
                </>
              )}
            </Button>
          </ClarityFormFooter>
        </motion.div>
      </form>
    </motion.div>
  )
}
