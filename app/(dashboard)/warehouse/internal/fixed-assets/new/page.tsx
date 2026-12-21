"use client"

import type React from "react"
import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { supabase } from "@/lib/supabase"
import { ChevronLeft, Save, Building2, Info, Package, AlertCircle, Loader2 } from "lucide-react"
import Link from "next/link"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { InternalCategoryCreatorDialog } from "@/components/ui/internal-category-creator-dialog"
import { ProductSimilarityDialog } from "@/components/product-similarity-dialog"
import { ClarityFormHeader, ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"

interface FixedAssetAccount {
  id: string
  code: string
  name: string
  depreciation_rate: number
  useful_life_years: number
}

interface Department {
  id: string
  name: string
}

interface Category {
  id: string
  name: string
  color: string | null
}

const containerVariants: any = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
}

const itemVariants: any = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 100,
    },
  },
}

export default function NewFixedAssetPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [accounts, setAccounts] = useState<FixedAssetAccount[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState<FixedAssetAccount | null>(null)
  const [categorySelectOpen, setCategorySelectOpen] = useState(false)

  const [similarProducts, setSimilarProducts] = useState<any[]>([])
  const [showSimilarityDialog, setShowSimilarityDialog] = useState(false)
  const [selectedExistingProductId, setSelectedExistingProductId] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    account_id: "",
    acquisition_date: new Date().toISOString().split("T")[0],
    invoice_number: "",
    supplier_ruc: "",
    supplier_name: "",
    initial_balance: "",
    purchases: "",
    acquisition_cost: "",
    salvage_value: "0",
    depreciation_rate: "",
    current_location: "",
    assigned_department_id: "",
    quantity: "1",
    create_inventory_product: true,
    category_id: "",
    unit_of_measure: "unidad",
  })

  const companyId = useMemo(() => {
    return user?.role === "admin" ? selectedCompany?.id : user?.company_id
  }, [user, selectedCompany])

  useEffect(() => {
    if (companyId) {
      fetchData()
    }
  }, [companyId])

  const fetchData = async () => {
    try {
      setLoading(true)

      // Fetch accounts
      const accountsResponse = await fetch(`/api/fixed-assets/accounts?companyId=${companyId}`)
      if (accountsResponse.ok) {
        const accountsData = await accountsResponse.json()
        setAccounts(accountsData)
      }

      // Fetch departments
      const { data: deptData, error: deptError } = await supabase
        .from("departments")
        .select("id, name")
        .eq("company_id", companyId!)
        .order("name")

      if (!deptError) {
        setDepartments(deptData || [])
      }

      const { data: catData, error: catError } = await supabase
        .from("internal_product_categories")
        .select("id, name, color")
        .or(`company_id.eq.${companyId!},company_id.is.null`)
        .order("name")

      if (!catError) {
        setCategories(catData || [])
      }
    } catch (error) {
      console.error("Error fetching data:", error)
      toast.error("Error al cargar los datos")
    } finally {
      setLoading(false)
    }
  }

  const handleAccountChange = (accountId: string) => {
    const account = accounts.find((a) => a.id === accountId)
    setSelectedAccount(account || null)
    setFormData((prev) => ({
      ...prev,
      account_id: accountId,
      depreciation_rate: account?.depreciation_rate?.toString() || "",
    }))
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target
    setFormData((prev) => ({ ...prev, [id]: value }))
  }

  const handleSelectChange = (id: string, value: string) => {
    setFormData((prev) => ({ ...prev, [id]: value }))
  }

  const handleCategoryCreated = (newCategory: Category) => {
    setCategories((prev) => [...prev, newCategory].sort((a, b) => a.name.localeCompare(b.name)))
    setFormData((prev) => ({ ...prev, category_id: newCategory.id }))
    setCategorySelectOpen(false)
  }

  // Calcular el costo total de adquisición
  const totalCost = useMemo(() => {
    const initial = Number.parseFloat(formData.initial_balance) || 0
    const purchases = Number.parseFloat(formData.purchases) || 0
    const direct = Number.parseFloat(formData.acquisition_cost) || 0
    return initial + purchases + direct
  }, [formData.initial_balance, formData.purchases, formData.acquisition_cost])

  const unitCost = useMemo(() => {
    const qty = Number.parseInt(formData.quantity) || 1
    return totalCost / qty
  }, [totalCost, formData.quantity])

  // Calcular depreciación mensual estimada
  const estimatedMonthlyDep = useMemo(() => {
    const rate = Number.parseFloat(formData.depreciation_rate) || 0
    const salvage = Number.parseFloat(formData.salvage_value) || 0
    const depreciableBase = totalCost - salvage
    const annual = depreciableBase * (rate / 100)
    return annual / 12
  }, [totalCost, formData.depreciation_rate, formData.salvage_value])

  const checkSimilarProducts = async () => {
    if (!formData.name.trim() || !formData.category_id || !companyId) {
      return false
    }

    try {
      const response = await fetch("/api/internal-products/find-similar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          category_id: formData.category_id,
          company_id: companyId,
        }),
      })

      if (!response.ok) {
        console.error("Error checking similar products")
        return false
      }

      const data = await response.json()

      if (data.similar_products && data.similar_products.length > 0) {
        setSimilarProducts(data.similar_products)
        setShowSimilarityDialog(true)
        return true
      }

      return false
    } catch (error) {
      console.error("Error checking similar products:", error)
      return false
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!companyId) {
      toast.error("No hay empresa seleccionada")
      return
    }

    if (!formData.name.trim() || !formData.account_id || !formData.acquisition_date) {
      toast.error("Por favor, completa todos los campos requeridos")
      return
    }

    if (formData.create_inventory_product && !formData.category_id) {
      toast.error("Selecciona una categoría de producto para el inventario")
      return
    }

    const quantity = Number.parseInt(formData.quantity) || 1
    if (quantity < 1) {
      toast.error("La cantidad debe ser al menos 1")
      return
    }

    if (formData.create_inventory_product && !selectedExistingProductId) {
      const foundSimilar = await checkSimilarProducts()
      if (foundSimilar) {
        // Dialog will handle the rest
        return
      }
    }

    // Proceed with creation
    await createFixedAsset()
  }

  const createFixedAsset = async () => {
    setIsSubmitting(true)

    try {
      const response = await fetch("/api/fixed-assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          company_id: companyId,
          quantity: Number.parseInt(formData.quantity) || 1,
          use_existing_product_id: selectedExistingProductId,
          master_product_name: formData.name, // Use asset name as master product name
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Error al crear el activo fijo")
      }

      if (result.product_updated) {
        toast.success(
          `Activo fijo creado exitosamente. Stock agregado al producto existente. Costo promedio actualizado de S/ ${result.old_cost.toFixed(2)} a S/ ${result.new_cost.toFixed(2)}.`,
          { duration: 6000 },
        )
      } else if (result.serials && result.serials.length > 0) {
        toast.success(
          `Activo fijo creado exitosamente. Se generaron ${result.serials.length} unidades en el inventario interno.`,
          { duration: 5000 },
        )
      } else {
        toast.success("Activo fijo creado exitosamente")
      }

      router.push("/warehouse/internal/fixed-assets")
    } catch (error: any) {
      console.error("Error creating fixed asset:", error)
      toast.error(error.message || "No se pudo crear el activo fijo")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCreateNewProduct = () => {
    setShowSimilarityDialog(false)
    setSelectedExistingProductId(null)
    createFixedAsset()
  }

  const handleUseExistingProduct = (productId: string) => {
    setShowSimilarityDialog(false)
    setSelectedExistingProductId(productId)
    setTimeout(() => {
      createFixedAsset()
    }, 100)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="min-w-0 space-y-6 w-full"
    >
      <motion.div variants={itemVariants}>
        <ClarityFormHeader
          backHref="/warehouse/internal/fixed-assets"
          backLabel="Volver a Activos Fijos"
          eyebrow="Almacén Interno · Patrimonio"
          title="Nuevo activo fijo"
          description="Registra el bien, sus valores contables y la integración con inventario interno."
        />
      </motion.div>

      <ProductSimilarityDialog
        open={showSimilarityDialog}
        onOpenChange={setShowSimilarityDialog}
        similarProducts={similarProducts}
        newProductName={formData.name}
        newProductPrice={unitCost}
        onCreateNew={handleCreateNewProduct}
        onUseExisting={handleUseExistingProduct}
      />

      <form onSubmit={handleSubmit} className="space-y-8">
        <ClarityFormSection
          variant="split"
          title="Información del activo"
          description="Identificación, cuenta contable, ubicación física y datos de la factura del proveedor."
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="name">Nombre del activo *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Ej: Laptop HP ProBook 450 G9"
                required
              />
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="account_id">Cuenta contable *</Label>
              <Select value={formData.account_id} onValueChange={handleAccountChange} required>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar cuenta" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.code} - {account.name} ({account.depreciation_rate}%)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="description">Descripción</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Descripción detallada del activo"
                rows={3}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="current_location">Ubicación</Label>
              <Input
                id="current_location"
                value={formData.current_location}
                onChange={handleChange}
                placeholder="Ej: Oficina Principal, Piso 2"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="assigned_department_id">Departamento asignado</Label>
              <Select
                value={formData.assigned_department_id}
                onValueChange={(value) => handleSelectChange("assigned_department_id", value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar departamento" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.id}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acquisition_date">Fecha de adquisición *</Label>
              <Input
                id="acquisition_date"
                type="date"
                value={formData.acquisition_date}
                onChange={handleChange}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invoice_number">Número de factura</Label>
              <Input
                id="invoice_number"
                value={formData.invoice_number}
                onChange={handleChange}
                placeholder="Ej: F001-0944"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="supplier_ruc">RUC proveedor</Label>
              <Input
                id="supplier_ruc"
                value={formData.supplier_ruc}
                onChange={handleChange}
                placeholder="Ej: 20123456789"
                maxLength={11}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="supplier_name">Nombre proveedor</Label>
              <Input
                id="supplier_name"
                value={formData.supplier_name}
                onChange={handleChange}
                placeholder="Ej: Tech Solutions S.A.C."
              />
            </div>
          </div>
        </ClarityFormSection>

        <ClarityFormSection
          variant="split"
          title="Valores contables y resumen"
          description="El costo total y la depreciación mensual estimada se calculan automáticamente según tus importes."
        >
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="initial_balance">Saldos iniciales (S/)</Label>
                <Input
                  id="initial_balance"
                  type="number"
                  step="0.01"
                  value={formData.initial_balance}
                  onChange={handleChange}
                  placeholder="0.00"
                  min="0"
                />
                <p className="text-xs text-muted-foreground">Valor de activos existentes</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="purchases">Compras del período (S/)</Label>
                <Input
                  id="purchases"
                  type="number"
                  step="0.01"
                  value={formData.purchases}
                  onChange={handleChange}
                  placeholder="0.00"
                  min="0"
                />
                <p className="text-xs text-muted-foreground">Adquisiciones nuevas</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acquisition_cost">Costo directo (S/)</Label>
                <Input
                  id="acquisition_cost"
                  type="number"
                  step="0.01"
                  value={formData.acquisition_cost}
                  onChange={handleChange}
                  placeholder="0.00"
                  min="0"
                />
                <p className="text-xs text-muted-foreground">Otros costos directos</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="salvage_value">Valor residual (S/)</Label>
                <Input
                  id="salvage_value"
                  type="number"
                  step="0.01"
                  value={formData.salvage_value}
                  onChange={handleChange}
                  placeholder="0.00"
                  min="0"
                />
                <p className="text-xs text-muted-foreground">Valor al final de vida útil</p>
              </div>
            </div>

            {selectedAccount && (
              <Alert className="bg-muted/40 border-border">
                <Info className="h-4 w-4 text-[#F49050]" />
                <AlertDescription className="text-foreground">
                  <span className="font-mono font-semibold">{selectedAccount.code}</span> · Tasa:{" "}
                  <span className="tabular-nums font-medium">{selectedAccount.depreciation_rate}%</span> anual · Vida útil:{" "}
                  <span className="tabular-nums font-medium">{selectedAccount.useful_life_years} años</span>
                </AlertDescription>
              </Alert>
            )}

            <div className="rounded-xl border border-border bg-muted/25 divide-y divide-border text-sm">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-muted-foreground">Costo total</span>
                <span className="font-semibold tabular-nums text-foreground">
                  S/ {totalCost.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-muted-foreground">Costo unitario</span>
                <span className="font-semibold tabular-nums text-foreground">
                  S/ {unitCost.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-muted-foreground">Cantidad</span>
                <span className="font-semibold tabular-nums text-foreground">{formData.quantity} unidad(es)</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-muted-foreground">Valor residual</span>
                <span className="font-semibold tabular-nums text-foreground">
                  S/{" "}
                  {(Number.parseFloat(formData.salvage_value) || 0).toLocaleString("es-PE", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-muted-foreground">Base depreciable</span>
                <span className="font-semibold tabular-nums text-foreground">
                  S/{" "}
                  {(totalCost - (Number.parseFloat(formData.salvage_value) || 0)).toLocaleString("es-PE", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-muted-foreground">Tasa anual</span>
                <span className="font-semibold tabular-nums text-foreground">{formData.depreciation_rate || 0}%</span>
              </div>
              <div className="flex justify-between items-center px-4 py-3 bg-card rounded-b-xl">
                <span className="font-medium text-foreground flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#F49050]" />
                  Depreciación mensual est.
                </span>
                <span className="font-bold tabular-nums text-foreground">
                  S/ {estimatedMonthlyDep.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        </ClarityFormSection>

        <ClarityFormSection
          variant="split"
          title="Integración con inventario interno"
          description="Registra automáticamente el activo en el inventario interno con números de serie únicos."
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/25 p-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground">
                  <Package className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="create_inventory_product" className="text-sm font-medium text-foreground cursor-pointer">
                    Crear en inventario interno
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Genera series correlativas y vincula el activo al catálogo interno.
                  </p>
                </div>
              </div>
              <Switch
                id="create_inventory_product"
                checked={formData.create_inventory_product}
                onCheckedChange={(checked) =>
                  setFormData((prev) => ({ ...prev, create_inventory_product: checked }))
                }
              />
            </div>

            {formData.create_inventory_product && (
              <div className="space-y-4">
                <Alert className="bg-muted/35 border-border">
                  <AlertCircle className="h-4 w-4 text-[#F49050]" />
                  <AlertTitle className="font-medium text-foreground">Detección inteligente de duplicados</AlertTitle>
                  <AlertDescription className="text-muted-foreground">
                    El sistema verificará si existe un producto similar antes de crear uno nuevo. Podrás elegir agregar
                    stock al producto existente o crear uno independiente.
                  </AlertDescription>
                </Alert>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="quantity">Unidades *</Label>
                    <Input
                      id="quantity"
                      type="number"
                      min="1"
                      value={formData.quantity}
                      onChange={handleChange}
                      placeholder="1"
                      required={formData.create_inventory_product}
                    />
                    <p className="text-xs text-muted-foreground">Según factura</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="category_id">Categoría *</Label>
                    <Select
                      value={formData.category_id}
                      onValueChange={(value) => handleSelectChange("category_id", value)}
                      open={categorySelectOpen}
                      onOpenChange={setCategorySelectOpen}
                      required={formData.create_inventory_product}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar categoría" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            <div className="flex items-center gap-2">
                              <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: category.color || "#71717A" }} />
                              {category.name}
                            </div>
                          </SelectItem>
                        ))}
                        {companyId && (
                          <div className="p-1">
                            <InternalCategoryCreatorDialog
                              companyId={companyId}
                              onCategoryCreated={handleCategoryCreated}
                              trigger={
                                <Button variant="ghost" size="sm" className="w-full justify-start">
                                  + Crear Nueva Categoría
                                </Button>
                              }
                            />
                          </div>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="unit_of_measure">Unidad de medida</Label>
                    <Input
                      id="unit_of_measure"
                      value={formData.unit_of_measure}
                      onChange={handleChange}
                      placeholder="unidad"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Formato de series generadas</p>
                  <code className="text-xs bg-background px-2.5 py-1.5 rounded-md border border-border font-mono text-foreground block w-fit">
                    [CÓDIGO_PRODUCTO]-AF[AÑO][CORR_ACTIVO]-S[CORR_SERIE]
                  </code>
                  <p className="text-xs text-muted-foreground font-mono">Ejemplo: ARMTEC2025001-AF20250001-S0001</p>
                </div>
              </div>
            )}
          </div>
        </ClarityFormSection>

        <ClarityFormSection
          variant="split"
          title="Configuración de depreciación"
          description="La tasa se establece automáticamente según la cuenta contable seleccionada."
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="depreciation_rate">Tasa de depreciación anual (%)</Label>
              <Input
                id="depreciation_rate"
                type="number"
                step="0.01"
                value={formData.depreciation_rate}
                onChange={handleChange}
                placeholder="10.00"
                min="0"
                max="100"
              />
              <p className="text-xs text-muted-foreground">
                Según normativa peruana de la Ley del Impuesto a la Renta
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-2">
              <h4 className="font-medium text-foreground text-xs uppercase tracking-wider">Tasas referenciales (Perú)</h4>
              <ul className="text-xs text-muted-foreground space-y-1 tabular-nums">
                <li>Edificios: 5% anual (desde 01-01-2010)</li>
                <li>Vehículos de transporte: 20%</li>
                <li>Maquinaria y equipo: 10%</li>
                <li>Equipos de cómputo: 25%</li>
                <li>Muebles y enseres: 10%</li>
                <li>Otros bienes: 10%</li>
              </ul>
            </div>
          </div>
        </ClarityFormSection>

        <ClarityFormFooter>
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting} className="min-w-[160px]">
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creando...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Crear activo fijo
              </>
            )}
          </Button>
        </ClarityFormFooter>
      </form>
    </motion.div>
  )
}
