"use client"

import type React from "react"
import { useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { ArrowLeft, Save, Trash2, Package, AlertTriangle, Activity, ListChecks, Boxes } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { v4 as uuidv4 } from "uuid"
import { InternalCategoryCreatorDialog } from "@/components/ui/internal-category-creator-dialog"

interface Category {
  id: string
  name: string
  color?: string
  description?: string | null
}

interface Product {
  id: string
  name: string
  description: string | null
  category_id: string | null
  unit_of_measure: string | null
  cost_price: number | null
  minimum_stock: number | null
  current_stock: number | null
  location: string | null
  notes: string | null
  is_active: boolean | null
  created_at: string | null
  updated_at: string | null
  qr_code_hash: string | null
  is_serialized: boolean | null
}

export default function EditInternalProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const { toast } = useToast()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [product, setProduct] = useState<Product | null>(null)
  const [movementCount, setMovementCount] = useState(0)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deleteError, setDeleteError] = useState<{
    type: string
    message: string
    movementCount?: number
  } | null>(null)
  const [categorySelectOpen, setCategorySelectOpen] = useState(false)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    category_id: "",
    unit_of_measure: "",
    cost_price: "",
    minimum_stock: "",
    current_stock: "",
    location: "",
    notes: "",
    is_active: true,
    qr_code_hash: "",
    is_serialized: false,
  })

  const handleCategoryCreated = (newCategory: Category) => {
    setCategories((prevCategories) => [...prevCategories, newCategory])
  }

  useEffect(() => {
    const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id
    if (companyId) {
      fetchData()
    }
  }, [user, selectedCompany, id])

  const fetchData = async () => {
    try {
      setLoading(true)
      const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

      if (!companyId) {
        toast({
          title: "Error",
          description: "No hay empresa seleccionada",
          variant: "destructive",
        })
        return
      }

      const { data: categoriesData, error: categoriesError } = await supabase
        .from("internal_product_categories")
        .select("id, name")
        .or(`company_id.eq.${companyId},company_id.is.null`)
        .order("name")

      if (categoriesError) {
        console.error("Error fetching categories:", categoriesError)
        throw categoriesError
      }

      const { data: fetchedProduct, error: productError } = await supabase
        .from("internal_products")
        .select("*")
        .eq("id", id)
        .eq("company_id", companyId!)
        .single()

      if (productError || !fetchedProduct) {
        console.error("Error fetching product:", productError)
        throw new Error("Producto no encontrado o no tienes permisos para editarlo")
      }

      const { count: movementsCount, error: movementsError } = await supabase
        .from("internal_inventory_movements")
        .select("*", { count: "exact", head: true })
        .eq("product_id", id)
        .eq("company_id", companyId!)

      if (movementsError) {
        console.error("Error counting movements:", movementsError)
      }

      setCategories(categoriesData || [])
      setProduct(fetchedProduct as Product)
      setMovementCount(movementsCount || 0)

      const qrHash = fetchedProduct.qr_code_hash || uuidv4()

      setFormData({
        name: fetchedProduct.name || "",
        description: fetchedProduct.description || "",
        category_id: fetchedProduct.category_id?.toString() || "",
        unit_of_measure: fetchedProduct.unit_of_measure || "",
        cost_price: fetchedProduct.cost_price?.toString() || "",
        minimum_stock: fetchedProduct.minimum_stock?.toString() || "",
        current_stock: fetchedProduct.current_stock?.toString() || "",
        location: fetchedProduct.location || "",
        notes: fetchedProduct.notes || "",
        is_active: fetchedProduct.is_active ?? true,
        qr_code_hash: qrHash,
        is_serialized: fetchedProduct.is_serialized ?? false,
      })

      if (!fetchedProduct.qr_code_hash && qrHash) {
        await supabase
          .from("internal_products")
          .update({ qr_code_hash: qrHash })
          .eq("id", id)
          .eq("company_id", companyId!)
      }
    } catch (error: any) {
      console.error("Error fetching data:", error)
      toast({
        title: "Error",
        description: error.message || "Error al cargar los datos",
        variant: "destructive",
      })
      router.push("/warehouse/internal/products")
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    try {
      if (!formData.name.trim()) {
        throw new Error("El nombre es requerido")
      }

      if (!formData.category_id) {
        throw new Error("La categoría es requerida")
      }

      if (!formData.unit_of_measure.trim()) {
        throw new Error("La unidad de medida es requerida")
      }

      const costPrice = formData.cost_price === "" ? null : Number.parseFloat(formData.cost_price)
      const minStock = Number.parseInt(formData.minimum_stock)
      const currStock = Number.parseInt(formData.current_stock)
      const categoryId = Number.parseInt(formData.category_id)

      if (costPrice !== null && (isNaN(costPrice) || costPrice < 0)) {
        throw new Error("El precio de costo debe ser un número válido o estar vacío.")
      }

      if (!formData.is_serialized && (isNaN(minStock) || minStock < 0)) {
        throw new Error("El stock mínimo debe ser un número válido para productos no serializados")
      }

      if (!formData.is_serialized && (isNaN(currStock) || currStock < 0)) {
        throw new Error("El stock actual debe ser un número válido para productos no serializados")
      }

      const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

      const { error } = await supabase
        .from("internal_products")
        .update({
          name: formData.name,
          description: formData.description || null,
          category_id: formData.category_id,
          unit_of_measure: formData.unit_of_measure,
          cost_price: costPrice,
          minimum_stock: formData.is_serialized ? 0 : minStock,
          current_stock: formData.is_serialized ? product?.current_stock || 0 : currStock,
          location: formData.location || null,
          notes: formData.notes || null,
          is_active: formData.is_active,
          qr_code_hash: formData.qr_code_hash || null,
          is_serialized: formData.is_serialized,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("company_id", companyId!)

      if (error) {
        console.error("Error updating product:", error)
        throw new Error(error.message || "Error al actualizar el producto")
      }

      toast({
        title: "Producto actualizado",
        description: "El producto se ha actualizado correctamente",
      })

      router.push("/warehouse/internal/products")
    } catch (error: any) {
      console.error("Error updating product:", error)
      toast({
        title: "Error",
        description: error.message || "Error al actualizar el producto",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (cascade = false) => {
    setDeleting(true)
    setDeleteError(null)

    try {
      const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id
      if (!companyId || !product) {
        throw new Error("No se pudo determinar la empresa o el producto a eliminar.")
      }

      const { count: movementsCount, error: movementsCountError } = await supabase
        .from("internal_inventory_movements")
        .select("*", { count: "exact", head: true })
        .eq("product_id", product.id)
        .eq("company_id", companyId!)

      if (movementsCountError) {
        console.error("Error counting movements for delete:", movementsCountError)
        throw new Error("Error al verificar movimientos asociados.")
      }

      if (movementsCount && movementsCount > 0 && !cascade) {
        setDeleteError({
          type: "PRODUCT_HAS_MOVEMENTS",
          message: `Este producto tiene ${movementsCount} movimiento(s) asociado(s). No se puede eliminar directamente.`,
          movementCount: movementsCount,
        })
        setDeleting(false)
        return
      }

      if (product.is_serialized) {
        const { error: deleteSerialsError } = await supabase
          .from("internal_product_serials")
          .delete()
          .eq("product_id", product.id)
          .eq("company_id", companyId!)

        if (deleteSerialsError) {
          console.error("Error deleting associated serials:", deleteSerialsError)
          throw new Error("Error al eliminar los números de serie asociados.")
        }
      }

      const { error: deleteProductError } = await supabase
        .from("internal_products")
        .delete()
        .eq("id", id)
        .eq("company_id", companyId!)

      if (deleteProductError) throw deleteProductError

      toast({
        title: "Producto eliminado",
        description: "El producto y sus movimientos/seriales asociados han sido eliminados.",
      })

      setShowDeleteDialog(false)
      router.push("/warehouse/internal/products")
    } catch (error: any) {
      console.error("Error deleting product:", error)
      toast({
        title: "Error",
        description: error.message || "Error al eliminar el producto",
        variant: "destructive",
      })
    } finally {
      setDeleting(false)
    }
  }

  const getStockStatus = () => {
    if (!product) return null

    if (product.current_stock === 0) {
      return <Badge variant="destructive">Sin stock</Badge>
    }

    if ((product.current_stock ?? 0) <= (product.minimum_stock ?? 0)) {
      return <Badge variant="secondary">Stock bajo</Badge>
    }

    return <Badge variant="default">Stock normal</Badge>
  }

  const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

  if (loading) {
    return (
      <div className="min-w-0 max-w-6xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-9 w-9 bg-muted animate-pulse rounded-xl" />
          <div className="space-y-2">
            <div className="h-7 w-56 bg-muted animate-pulse rounded-lg" />
            <div className="h-4 w-36 bg-muted animate-pulse rounded-lg" />
          </div>
        </div>
        <div className="atlas-editor">
          <div className="space-y-6">
            <div className="h-80 bg-muted animate-pulse rounded-2xl" />
            <div className="h-44 bg-muted animate-pulse rounded-2xl" />
          </div>
          <div className="space-y-5">
            <div className="h-44 bg-muted animate-pulse rounded-2xl" />
            <div className="h-44 bg-muted animate-pulse rounded-2xl" />
          </div>
        </div>
      </div>
    )
  }

  if (!product) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <h1 className="atlas-heading">Producto no encontrado</h1>
          <CardDescription>No se pudo cargar el producto interno solicitado.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button onClick={() => router.push("/warehouse/internal/products")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver a productos
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="min-w-0 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/warehouse/internal/products")}
            className="text-muted-foreground hover:text-foreground -ml-2"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a productos
          </Button>
          <div>
            <h1 className="atlas-heading text-foreground">Editar Producto Interno</h1>
            <p className="text-muted-foreground mt-1">{product.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {getStockStatus()}
          <Badge variant={formData.is_active ? "outline" : "secondary"}>
            {formData.is_active ? "Activo" : "Inactivo"}
          </Badge>
        </div>
      </div>

      {/* Edit Form */}
      <form onSubmit={handleSubmit} className="atlas-editor">
        <div className="space-y-6 min-w-0">
          <Card>
            <CardHeader>
              <CardTitle>Información Básica</CardTitle>
              <CardDescription>Datos principales del producto</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="name">Nombre del Producto *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Nombre del producto"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="category_id">Categoría *</Label>
                  <Select
                    value={formData.category_id}
                    onValueChange={(value) => setFormData((prev) => ({ ...prev, category_id: value }))}
                    open={categorySelectOpen}
                    onOpenChange={setCategorySelectOpen}
                    required
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar categoría" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id.toString()}>
                          {category.name}
                        </SelectItem>
                      ))}
                      {companyId && (
                        <div className="p-1">
                          <InternalCategoryCreatorDialog
                            companyId={companyId}
                            onCategoryCreated={handleCategoryCreated}
                          />
                        </div>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="unit_of_measure">Unidad de Medida *</Label>
                  <Select
                    value={formData.unit_of_measure}
                    onValueChange={(value) => setFormData((prev) => ({ ...prev, unit_of_measure: value }))}
                    required
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar unidad" />
                    </SelectTrigger>
                    <SelectContent>
                      {["unidad", "caja", "litro", "kilogramo", "metro", "galon", "paquete"].map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {unit.charAt(0).toUpperCase() + unit.slice(1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="location">Ubicación</Label>
                  <Input
                    id="location"
                    value={formData.location}
                    onChange={(e) => setFormData((prev) => ({ ...prev, location: e.target.value }))}
                    placeholder="Ubicación en almacén"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Descripción</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Descripción del producto"
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Precios y Stock</CardTitle>
              <CardDescription>Información financiera y de inventario</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cost_price">Precio de Costo</Label>
                  <Input
                    id="cost_price"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.cost_price}
                    onChange={(e) => setFormData((prev) => ({ ...prev, cost_price: e.target.value }))}
                    placeholder="0.00"
                    className="font-mono tabular-nums"
                  />
                </div>

                {!formData.is_serialized && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="minimum_stock">Stock Mínimo *</Label>
                      <Input
                        id="minimum_stock"
                        type="number"
                        min="0"
                        value={formData.minimum_stock}
                        onChange={(e) => setFormData((prev) => ({ ...prev, minimum_stock: e.target.value }))}
                        placeholder="0"
                        required
                        className="tabular-nums"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="current_stock">Stock Actual *</Label>
                      <Input
                        id="current_stock"
                        type="number"
                        min="0"
                        value={formData.current_stock}
                        onChange={(e) => setFormData((prev) => ({ ...prev, current_stock: e.target.value }))}
                        placeholder="0"
                        required
                        className="tabular-nums"
                      />
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => router.push("/warehouse/internal/products")}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4 mr-2" />
              {saving ? "Guardando..." : "Guardar Cambios"}
            </Button>
          </div>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-primary" />
                Resumen del Producto
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
                <div className="p-2 rounded-lg bg-accent text-primary shrink-0">
                  {formData.is_serialized ? <ListChecks className="h-4 w-4" /> : <Boxes className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {formData.is_serialized ? "Activo Fijo (Serializado)" : "Consumible (A granel)"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    El modo de serialización no se puede modificar después de la creación.
                  </p>
                </div>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Fecha de creación</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    {product.created_at ? new Date(product.created_at).toLocaleDateString("es-PE") : "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Movimientos</dt>
                  <dd className="inline-flex items-center gap-1 font-medium text-foreground tabular-nums">
                    <Activity className="h-3.5 w-3.5 text-primary" />
                    {movementCount}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Estado y Zona de Peligro</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3.5">
                <div className="space-y-0.5">
                  <Label htmlFor="is_active" className="text-sm font-semibold">Producto activo</Label>
                  <p className="text-xs text-muted-foreground">Disponible para movimientos e inventario.</p>
                </div>
                <Switch
                  id="is_active"
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData((prev) => ({ ...prev, is_active: checked }))}
                />
              </div>

              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-destructive">Zona de peligro</p>
                <p className="text-xs text-muted-foreground">
                  Eliminar este producto retirará su ficha y, si se confirma en cascada, sus registros vinculados.
                </p>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={() => setShowDeleteDialog(true)}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Eliminar producto
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>
      </form>

      {/* Delete Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Confirmar Eliminación
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              {deleteError?.type === "PRODUCT_HAS_MOVEMENTS" ? (
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p className="text-destructive font-medium">{deleteError.message}</p>
                  <div className="bg-muted p-3 rounded-lg border border-border">
                    <p className="text-foreground font-semibold">Opciones disponibles:</p>
                    <ul className="mt-1.5 space-y-1">
                      <li>• <strong>Cancelar:</strong> No eliminar nada</li>
                      <li>
                        • <strong>Eliminar todo:</strong> Eliminar el producto y sus {deleteError.movementCount}{" "}
                        movimiento(s)
                      </li>
                    </ul>
                  </div>
                  <p className="flex items-start gap-2 text-xs text-destructive">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Esta acción no se puede deshacer. Se eliminarán todos los archivos adjuntos y registros de
                      movimientos.
                    </span>
                  </p>
                </div>
              ) : (
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p>¿Estás seguro de que deseas eliminar el producto &quot;{product?.name}&quot;?</p>
                  {product?.is_serialized && (
                    <p className="text-destructive font-medium">
                      Esto eliminará también todas las unidades serializadas asociadas a este producto.
                    </p>
                  )}
                  {movementCount > 0 && (
                    <p>Este producto tiene {movementCount} movimiento(s) asociado(s).</p>
                  )}
                  <p className="text-destructive">Esta acción no se puede deshacer.</p>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setDeleteError(null)
                setShowDeleteDialog(false)
              }}
            >
              Cancelar
            </AlertDialogCancel>
            {deleteError?.type === "PRODUCT_HAS_MOVEMENTS" ? (
              <AlertDialogAction
                onClick={() => handleDelete(true)}
                disabled={deleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? "Eliminando..." : "Eliminar Todo"}
              </AlertDialogAction>
            ) : (
              <AlertDialogAction
                onClick={() => handleDelete(false)}
                disabled={deleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? "Eliminando..." : "Eliminar"}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
