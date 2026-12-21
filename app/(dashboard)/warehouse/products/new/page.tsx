"use client"

import Link from "next/link"
import type React from "react"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ArrowLeft, Save, Package, FileText, Plus, DollarSign, Layers, Box, Tag, Image as ImageIcon } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { toast } from "sonner"
import ProductImageUpload from "@/components/warehouse/product-image-upload"
import { BrandCreatorDialog } from "@/components/ui/brand-creator-dialog"
import { ClarityFormHeader, ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"
import { motion } from "framer-motion"

interface Brand {
  id: string
  name: string
  color: string
  isExternal?: boolean
}

interface Category {
  id: string
  name: string
  color: string
}

interface ProductForm {
  name: string
  description: string
  code: string
  barcode: string
  modelo: string
  ficha_tecnica: string
  manual: string
  brand_id: string
  category_id: string
  unit_of_measure: string
  minimum_stock: number
  current_stock: number
  cost_price: number
  sale_price: number
  location: string
  notes: string
  is_active: boolean
  image_url: string | null
  total_height: number
  total_width: number
  depth: number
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

export default function NewProductPage() {
  const { user } = useAuth()
  const router = useRouter()
  const [brands, setBrands] = useState<Brand[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState<ProductForm>({
    name: "",
    description: "",
    code: "",
    barcode: "",
    modelo: "",
    ficha_tecnica: "",
    manual: "",
    brand_id: "",
    category_id: "",
    unit_of_measure: "unidad",
    minimum_stock: 0,
    current_stock: 0,
    cost_price: 0,
    sale_price: 0,
    location: "",
    notes: "",
    is_active: true,
    image_url: null,
    total_height: 0,
    total_width: 0,
    depth: 0,
  })

  useEffect(() => {
    if (user?.company_id) {
      fetchData()
    }
  }, [user])

  const fetchData = async () => {
    if (!user?.company_id) {
      toast.error("No se pudo identificar la empresa")
      return
    }

    try {
      setLoading(true)

      // Obtener marcas propias de la empresa
      const { data: companyBrands, error: companyBrandsError } = await supabase
        .from("brands")
        .select("id, name, color")
        .eq("company_id", user.company_id)
        .order("name")

      if (companyBrandsError) {
        console.error("Company brands error:", companyBrandsError)
        throw companyBrandsError
      }

      // Obtener marcas externas (company_id NULL)
      const { data: externalBrands, error: externalBrandsError } = await supabase
        .from("brands")
        .select("id, name, color")
        .is("company_id", null)
        .order("name")

      if (externalBrandsError) {
        console.error("External brands error:", externalBrandsError)
        throw externalBrandsError
      }

      // Combinar marcas: primero las de la empresa, luego las externas
      const allBrands = [
        ...(companyBrands || []).map((brand) => ({ ...brand, isExternal: false })),
        ...(externalBrands || []).map((brand) => ({ ...brand, isExternal: true })),
      ]

      // Obtener categorías (solo de la empresa)
      const { data: categoriesData, error: categoriesError } = await supabase
        .from("product_categories")
        .select("id, name, color")
        .eq("company_id", user.company_id)
        .order("name")

      if (categoriesError) {
        console.error("Categories error:", categoriesError)
        throw categoriesError
      }

      setBrands(allBrands as any)
      setCategories((categoriesData || []) as any)

      if (allBrands.length === 0) {
        toast.warning("No hay marcas disponibles. Puedes crear una nueva marca.")
      }

      if (categoriesData?.length === 0) {
        toast.warning("No hay categorías disponibles. Considera crear categorías para organizar mejor tus productos.")
      }
    } catch (error) {
      console.error("Error fetching data:", error)
      toast.error("No se pudieron cargar los datos necesarios")
    } finally {
      setLoading(false)
    }
  }

  const handleBrandCreated = (newBrand: Brand) => {
    setBrands((prev) => {
      if (newBrand.isExternal) {
        return [...prev, newBrand]
      } else {
        const companyBrands = prev.filter((b) => !b.isExternal)
        const externalBrands = prev.filter((b) => b.isExternal)
        return [...companyBrands, newBrand, ...externalBrands]
      }
    })

    setForm((prev) => ({ ...prev, brand_id: newBrand.id }))
    toast.success(`Marca "${newBrand.name}" creada y seleccionada`)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!user?.company_id) {
      toast.error("No se pudo identificar la empresa")
      return
    }

    if (!form.name.trim()) {
      toast.error("El nombre del producto es obligatorio")
      return
    }

    if (!form.code.trim()) {
      toast.error("El código del producto es obligatorio")
      return
    }

    if (form.cost_price > 0 && form.sale_price > 0 && form.sale_price <= form.cost_price) {
      toast.error("El precio de venta debe ser mayor al precio de costo")
      return
    }

    if (form.minimum_stock < 0) {
      toast.error("El stock mínimo no puede ser negativo")
      return
    }

    if (form.current_stock < 0) {
      toast.error("El stock actual no puede ser negativo")
      return
    }

    if (form.total_height < 0 || form.total_width < 0 || form.depth < 0) {
      toast.error("Las dimensiones no pueden ser negativas")
      return
    }

    if (form.ficha_tecnica.trim() && !isValidUrl(form.ficha_tecnica.trim())) {
      toast.error("La URL de la ficha técnica no es válida")
      return
    }

    if (form.manual.trim() && !isValidUrl(form.manual.trim())) {
      toast.error("La URL del manual no es válida")
      return
    }

    try {
      setSaving(true)

      const qrCodeHash = crypto.randomUUID().replace(/-/g, "")

      const productData = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        code: form.code.trim(),
        barcode: form.barcode.trim() || null,
        modelo: form.modelo.trim() || null,
        ficha_tecnica: form.ficha_tecnica.trim() || null,
        manual: form.manual.trim() || null,
        qr_code_hash: qrCodeHash,
        brand_id: form.brand_id || null,
        category_id: form.category_id || null,
        unit_of_measure: form.unit_of_measure,
        minimum_stock: form.minimum_stock,
        current_stock: form.current_stock,
        cost_price: form.cost_price,
        sale_price: form.sale_price,
        location: form.location.trim() || null,
        notes: form.notes.trim() || null,
        is_active: form.is_active,
        image_url: form.image_url,
        company_id: user.company_id,
        created_by: user.id,
        total_height: form.total_height || null,
        total_width: form.total_width || null,
        depth: form.depth || null,
      }

      const { data, error } = await supabase.from("products").insert(productData).select().single()

      if (error) {
        console.error("Supabase error:", error)

        if (error.code === "23505") {
          if (error.message?.includes("products_code_company_id_key")) {
            toast.error(`Ya existe un producto con el código "${form.code}" en tu empresa`)
            return
          } else if (error.message?.includes("products_barcode_company_id_key")) {
            toast.error(`Ya existe un producto con el código de barras "${form.barcode}" en tu empresa`)
            return
          } else {
            toast.error("Ya existe un producto con esos datos")
            return
          }
        }

        toast.error(`Error al crear el producto: ${error.message || "Error desconocido"}`)
        return
      }

      if (!data) {
        toast.error("No se pudo crear el producto. Inténtalo de nuevo.")
        return
      }

      if (form.current_stock > 0) {
        toast.success(
          `Producto "${form.name}" creado correctamente con stock inicial de ${form.current_stock} ${form.unit_of_measure}`,
        )
      } else {
        toast.success(`Producto "${form.name}" creado correctamente`)
      }

      router.push("/warehouse/products")
    } catch (error: any) {
      console.error("Error creating product:", error)
      toast.error("No se pudo crear el producto. Verifica que todos los campos estén correctos.")
    } finally {
      setSaving(false)
    }
  }

  const updateForm = (field: keyof ProductForm, value: any) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const isValidUrl = (string: string) => {
    try {
      new URL(string)
      return true
    } catch (_) {
      return false
    }
  }

  const validateCode = async (code: string) => {
    if (!code.trim() || !user?.company_id) return

    try {
      const { data, error } = await supabase
        .from("products")
        .select("id")
        .eq("code", code.trim())
        .eq("company_id", user.company_id)
        .single()

      if (data) {
        toast.error("Este código ya está en uso")
      }
    } catch (error) {
      // Ignorar errores de "no encontrado"
    }
  }

  const validateBarcode = async (barcode: string) => {
    if (!barcode.trim() || !user?.company_id) return

    try {
      const { data, error } = await supabase
        .from("products")
        .select("id")
        .eq("barcode", barcode.trim())
        .eq("company_id", user.company_id)
        .single()

      if (data) {
        toast.error("Este código de barras ya está en uso")
      }
    } catch (error) {
      // Ignorar errores de "no encontrado"
    }
  }

  if (loading) {
    return (
      <div className="min-w-0 space-y-5">
         <div className="flex items-center gap-4 mb-8">
            <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="space-y-2">
               <div className="h-8 w-48 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
               <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
            </div>
         </div>
      </div>
    )
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 mx-auto w-full max-w-5xl space-y-6"
    >
      <ClarityFormHeader
        backHref="/warehouse/products"
        backLabel="Volver a Productos"
        eyebrow="Almacén · Catálogo"
        title="Nuevo producto"
        description="Registra un nuevo ítem con su stock, precios, clasificación e imagen."
        actions={
          <Button onClick={handleSubmit} disabled={saving} className="rounded-xl px-5">
            <Save className="mr-1.5 h-4 w-4" />
            {saving ? "Guardando..." : "Guardar producto"}
          </Button>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-2">
        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Identificación"
            description="Nombre, código SKU, descripción técnica y ubicación física en almacén."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">Nombre del producto *</Label>
                <Input
                  id="name"
                  value={form.name}
                  onChange={(e) => updateForm("name", e.target.value)}
                  placeholder="Ej: Silla Giratoria"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="code">Código del producto *</Label>
                <Input
                  id="code"
                  value={form.code}
                  onChange={(e) => {
                    const newCode = e.target.value.toUpperCase()
                    updateForm("code", newCode)
                    setTimeout(() => validateCode(newCode), 1000)
                  }}
                  placeholder="Ej: PWC001"
                  required
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Descripción</Label>
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) => updateForm("description", e.target.value)}
                placeholder="Descripción detallada del producto..."
                rows={3}
                className="resize-none"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="modelo">Modelo</Label>
                <Input
                  id="modelo"
                  value={form.modelo}
                  onChange={(e) => updateForm("modelo", e.target.value)}
                  placeholder="Ej: PWC-2024-V1"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="location">Ubicación</Label>
                <Input
                  id="location"
                  value={form.location}
                  onChange={(e) => updateForm("location", e.target.value)}
                  placeholder="Ej: Estante A-1"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="barcode">Código de barras</Label>
                <Input
                  id="barcode"
                  value={form.barcode}
                  onChange={(e) => {
                    const newBarcode = e.target.value
                    updateForm("barcode", newBarcode)
                    setTimeout(() => validateBarcode(newBarcode), 1000)
                  }}
                  placeholder="Escanea o ingresa el código"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ficha_tecnica">Ficha técnica (URL)</Label>
                <Input
                  id="ficha_tecnica"
                  type="url"
                  value={form.ficha_tecnica}
                  onChange={(e) => updateForm("ficha_tecnica", e.target.value)}
                  placeholder="https://ejemplo.com/ficha-tecnica.pdf"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual">Manual del producto (URL)</Label>
              <Input
                id="manual"
                type="url"
                value={form.manual}
                onChange={(e) => updateForm("manual", e.target.value)}
                placeholder="https://ejemplo.com/manual-producto.pdf"
              />
            </div>
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Inventario y precios"
            description="Unidad de medida, niveles de stock y referencia de costo y venta."
          >
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="unit_of_measure">Unidad de medida</Label>
                <Select value={form.unit_of_measure} onValueChange={(value) => updateForm("unit_of_measure", value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unidad">Unidad</SelectItem>
                    <SelectItem value="kg">Kilogramo</SelectItem>
                    <SelectItem value="g">Gramo</SelectItem>
                    <SelectItem value="l">Litro</SelectItem>
                    <SelectItem value="ml">Mililitro</SelectItem>
                    <SelectItem value="caja">Caja</SelectItem>
                    <SelectItem value="paquete">Paquete</SelectItem>
                    <SelectItem value="botella">Botella</SelectItem>
                    <SelectItem value="frasco">Frasco</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="current_stock">Stock actual</Label>
                <Input
                  id="current_stock"
                  type="number"
                  min="0"
                  value={form.current_stock}
                  onChange={(e) => updateForm("current_stock", Number.parseInt(e.target.value) || 0)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="minimum_stock">Stock mínimo</Label>
                <Input
                  id="minimum_stock"
                  type="number"
                  min="0"
                  value={form.minimum_stock}
                  onChange={(e) => updateForm("minimum_stock", Number.parseInt(e.target.value) || 0)}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cost_price">Costo unitario (S/)</Label>
                <Input
                  id="cost_price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.cost_price}
                  onChange={(e) => updateForm("cost_price", Number.parseFloat(e.target.value) || 0)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sale_price">Precio de venta (S/)</Label>
                <Input
                  id="sale_price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.sale_price}
                  onChange={(e) => updateForm("sale_price", Number.parseFloat(e.target.value) || 0)}
                  className="tabular-nums"
                />
              </div>
            </div>

            {form.cost_price > 0 && form.sale_price > 0 && (
              <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
                <span className="text-muted-foreground">Margen estimado</span>
                <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {(((form.sale_price - form.cost_price) / form.cost_price) * 100).toFixed(1)}%
                </span>
              </div>
            )}
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Clasificación e imagen"
            description="Marca, categoría e imagen principal para catálogos y cotizaciones."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="brand">Marca</Label>
                <Select
                  value={form.brand_id}
                  onValueChange={(value) => updateForm("brand_id", value === "none" ? "" : value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar marca" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin marca</SelectItem>
                    {brands.filter((brand) => !brand.isExternal).length > 0 && (
                      <>
                        <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                          Marcas de la empresa
                        </div>
                        {brands
                          .filter((brand) => !brand.isExternal)
                          .map((brand) => (
                            <SelectItem key={brand.id} value={brand.id}>
                              <div className="flex items-center gap-2">
                                <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: brand.color }} />
                                {brand.name}
                              </div>
                            </SelectItem>
                          ))}
                      </>
                    )}
                    {brands.filter((brand) => brand.isExternal).length > 0 && (
                      <>
                        <div className="mt-1 border-t px-2 py-1.5 pt-2 text-xs font-semibold text-muted-foreground">
                          Marcas externas
                        </div>
                        {brands
                          .filter((brand) => brand.isExternal)
                          .map((brand) => (
                            <SelectItem key={brand.id} value={brand.id}>
                              <div className="flex items-center gap-2">
                                <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: brand.color }} />
                                {brand.name}
                                <span className="ml-auto text-xs text-muted-foreground">Externa</span>
                              </div>
                            </SelectItem>
                          ))}
                      </>
                    )}
                  </SelectContent>
                </Select>
                <BrandCreatorDialog onBrandCreated={handleBrandCreated} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="category">Categoría</Label>
                <Select
                  value={form.category_id}
                  onValueChange={(value) => updateForm("category_id", value === "none" ? "" : value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin categoría</SelectItem>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        <div className="flex items-center gap-2">
                          <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: category.color }} />
                          {category.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="pt-2">
              <ProductImageUpload
                currentImageUrl={form.image_url}
                onImageChange={(imageUrl) => updateForm("image_url", imageUrl)}
                productCode={form.code || "TEMP"}
              />
            </div>
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormSection
            title="Dimensiones y configuración"
            description="Medidas opcionales, visibilidad en catálogo y notas internas."
          >
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="total_height">Alto (cm)</Label>
                <Input
                  id="total_height"
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.total_height}
                  onChange={(e) => updateForm("total_height", Number.parseFloat(e.target.value) || 0)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="total_width">Ancho (cm)</Label>
                <Input
                  id="total_width"
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.total_width}
                  onChange={(e) => updateForm("total_width", Number.parseFloat(e.target.value) || 0)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="depth">Profundidad (cm)</Label>
                <Input
                  id="depth"
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.depth}
                  onChange={(e) => updateForm("depth", Number.parseFloat(e.target.value) || 0)}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/35 px-4 py-3.5">
              <div>
                <Label htmlFor="is_active" className="text-sm font-medium text-foreground">Producto activo</Label>
                <p className="text-xs text-muted-foreground">Mostrar en catálogos, cotizaciones y búsquedas.</p>
              </div>
              <Switch
                id="is_active"
                checked={form.is_active}
                onCheckedChange={(checked) => updateForm("is_active", checked)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Notas internas</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => updateForm("notes", e.target.value)}
                placeholder="Notas adicionales..."
                rows={3}
                className="resize-none"
              />
            </div>
          </ClarityFormSection>
        </motion.div>

        <motion.div variants={itemVariants}>
          <ClarityFormFooter>
            <Button type="button" variant="outline" asChild className="rounded-xl px-5">
              <Link href="/warehouse/products">Cancelar</Link>
            </Button>
            <Button type="submit" disabled={saving} className="rounded-xl px-6">
              <Save className="mr-1.5 h-4 w-4" />
              {saving ? "Guardando..." : "Guardar producto"}
            </Button>
          </ClarityFormFooter>
        </motion.div>
      </form>
    </motion.div>
  )
}
