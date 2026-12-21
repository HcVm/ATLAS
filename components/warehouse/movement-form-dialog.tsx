"use client"

import type React from "react"

import { useState, useEffect, useRef } from "react"
import { persistAttachment, type PendingAttachment } from "@/lib/attachment-retry"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import {
  AlertTriangle,
  Package,
  DollarSign,
  MapPin,
  Building,
  Info,
  X,
  Paperclip,
  Check,
  ChevronsUpDown,
  Search,
  Loader2,
  FileText,
  UploadCloud,
  ArrowRightLeft,
  Truck
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useToast } from "@/hooks/use-toast"
import { useCompany } from "@/lib/company-context"
import { cn } from "@/lib/utils"

interface Product {
  id: string
  name: string
  code: string
  current_stock: number
  minimum_stock: number
  unit_of_measure: string
  cost_price: number
  sale_price: number
}

interface Department {
  id: string
  name: string
  code: string
}

interface MovementFormDialogProps {
  open: boolean
  onClose: () => void
  onSubmit: (data: any) => Promise<{ id: string } | undefined>
  selectedProduct?: any
}

export function MovementFormDialog({ open, onClose, onSubmit, selectedProduct }: MovementFormDialogProps) {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const { toast } = useToast()
  const [products, setProducts] = useState<Product[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [entitySuggestions, setEntitySuggestions] = useState<string[]>([])
  const [selectedProductData, setSelectedProductData] = useState<Product | null>(null)
  const [showEntitySuggestions, setShowEntitySuggestions] = useState(false)
  const [attachments, setAttachments] = useState<PendingAttachment[]>([])
  const uploaded = useRef(new Set<string>())
  const [uploadingAttachments, setUploadingAttachments] = useState(false)
  const [savedMovementId, setSavedMovementId] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [productComboOpen, setProductComboOpen] = useState(false)
  const [searchingSale, setSearchingSale] = useState(false)
  const [saleNumber, setSaleNumber] = useState("")

  const [formData, setFormData] = useState({
    product_id: selectedProduct?.id || "",
    movement_type: "",
    quantity: "",
    entry_price: "",
    exit_price: "",
    purchase_order_number: "",
    destination_entity_name: "",
    destination_department_id: "",
    destination_address: "",
    supplier: "",
    reason: "",
    notes: "",
  })

  useEffect(() => {
    const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

    if (companyId && open) {
      fetchData()
    }
  }, [user, selectedCompany, open])

  useEffect(() => {
    if (selectedProduct) {
      setFormData((prev) => ({ ...prev, product_id: selectedProduct.id }))
      handleProductChange(selectedProduct.id)
    }
  }, [selectedProduct])

  const fetchData = async () => {
    try {
      const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

      if (!companyId) {
        console.log("No company ID available")
        return
      }

      console.log("Fetching products for company:", companyId)

      const { data: productsData, error: productsError } = await supabase
        .from("products")
        .select("id, name, code, current_stock, minimum_stock, unit_of_measure, cost_price, sale_price")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("name")

      if (productsError) {
        console.error("Error fetching products:", productsError)
        throw productsError
      }

      const { data: departmentsData } = await supabase.from("peru_departments").select("id, name, code").order("name")

      const { data: suggestionsData } = await supabase
        .from("inventory_movements")
        .select("destination_entity_name")
        .eq("company_id", companyId)
        .not("destination_entity_name", "is", null)
        .order("destination_entity_name")

      console.log("Products fetched:", productsData?.length || 0)
      setProducts((productsData ?? []).map(product => ({
        ...product,
        current_stock: product.current_stock ?? 0,
        minimum_stock: product.minimum_stock ?? 0,
        unit_of_measure: product.unit_of_measure ?? "",
        cost_price: product.cost_price ?? 0,
        sale_price: product.sale_price ?? 0,
      })))
      setDepartments(departmentsData || [])

      const uniqueEntities = [...new Set(suggestionsData?.map((item) => item.destination_entity_name).filter((name): name is string => !!name))]
      setEntitySuggestions(uniqueEntities || [])
    } catch (error) {
      console.error("Error fetching data:", error)
    }
  }

  const handleProductChange = (productId: string) => {
    const product = products.find((p) => p.id === productId)
    setSelectedProductData(product || null)

    if (product) {
      setFormData((prev) => ({
        ...prev,
        product_id: productId,
        entry_price: product.cost_price.toString(),
        exit_price: product.sale_price.toString(),
      }))
    }
  }

  const handleEntityNameChange = (value: string) => {
    setFormData((prev) => ({ ...prev, destination_entity_name: value }))
    setShowEntitySuggestions(
      value.length > 0 && entitySuggestions.some((s) => s.toLowerCase().includes(value.toLowerCase())),
    )
  }

  const selectEntitySuggestion = (suggestion: string) => {
    setFormData((prev) => ({ ...prev, destination_entity_name: suggestion }))
    setShowEntitySuggestions(false)
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>, attachmentType: "factura" | "adjunto") => {
    const files = Array.from(event.target.files || [])

    const validFiles = files.filter((file) => {
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: "Archivo muy grande",
          description: `El archivo "${file.name}" excede el límite de 10MB.`,
          variant: "destructive",
        })
        return false
      }
      return true
    })

    const filesWithType = validFiles.map((file) => ({ id: crypto.randomUUID(), file, type: attachmentType }))
    setAttachments((prev) => [...prev, ...filesWithType])
  }

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index))
  }

  const uploadAttachments = async (movementId: string) => {
    if (attachments.length === 0) return

    setUploadingAttachments(true)

    try {
      if (!user?.id) throw new Error("Sesión no disponible")
      for (const attachment of attachments) {
        await persistAttachment(supabase, movementId, user.id, attachment, uploaded.current)
        setAttachments(previous => previous.filter(item => item.id !== attachment.id))
      }

      toast({
        title: "Archivos subidos",
        description: `Se subieron ${attachments.length} archivo(s) correctamente.`,
      })
    } catch (error: any) {
      console.error("Error uploading attachments:", error)
      toast({
        title: "Error al subir archivos",
        description: error.message || "Error al subir algunos archivos adjuntos.",
        variant: "destructive",
      })
      throw error
    } finally {
      setUploadingAttachments(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isSubmitting) return
    if (savedMovementId) {
      setIsSubmitting(true)
      try {
        await uploadAttachments(savedMovementId)
        onClose()
      } catch {
        // uploadAttachments informa del error y conserva solo los archivos pendientes.
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

    if (!companyId) {
      toast({
        title: "Error",
        description: "No hay empresa seleccionada",
        variant: "destructive",
      })
      return
    }

    if (!selectedProductData) {
      toast({
        title: "Error",
        description: "Selecciona un producto",
        variant: "destructive",
      })
      return
    }

    const quantity = Number.parseInt(formData.quantity)
    if (!quantity || quantity <= 0) {
      toast({
        title: "Error",
        description: "La cantidad debe ser mayor a 0",
        variant: "destructive",
      })
      return
    }

    if (formData.movement_type === "salida" && quantity > selectedProductData.current_stock) {
      toast({
        title: "Stock insuficiente",
        description: `Stock disponible: ${selectedProductData.current_stock} ${selectedProductData.unit_of_measure}`,
        variant: "destructive",
      })
      return
    }

    if (formData.movement_type === "entrada") {
      if (!formData.entry_price) {
        toast({
          title: "Error",
          description: "El precio de entrada es requerido",
          variant: "destructive",
        })
        return
      }
      const entryPrice = Number.parseFloat(formData.entry_price)
      if (entryPrice <= 0) {
        toast({
          title: "Error",
          description: "El precio de entrada debe ser mayor a 0",
          variant: "destructive",
        })
        return
      }
    }

    if (formData.movement_type === "salida") {
      if (!formData.purchase_order_number) {
        toast({
          title: "Error",
          description: "El número de orden de compra es requerido para salidas",
          variant: "destructive",
        })
        return
      }
      if (!formData.destination_entity_name) {
        toast({
          title: "Error",
          description: "Especifica el nombre de la entidad destino",
          variant: "destructive",
        })
        return
      }
      if (!formData.exit_price) {
        toast({
          title: "Error",
          description: "El precio de salida es requerido",
          variant: "destructive",
        })
        return
      }
      const exitPrice = Number.parseFloat(formData.exit_price)
      if (exitPrice <= 0) {
        toast({
          title: "Error",
          description: "El precio de salida debe ser mayor a 0",
          variant: "destructive",
        })
        return
      }
    }

    const entryPrice = formData.entry_price ? Number.parseFloat(formData.entry_price) : null
    const exitPrice = formData.exit_price ? Number.parseFloat(formData.exit_price) : null
    const totalAmount =
      formData.movement_type === "entrada"
        ? entryPrice
          ? entryPrice * quantity
          : null
        : exitPrice
          ? exitPrice * quantity
          : null

    setIsSubmitting(true)

    try {
      const movementData = {
        ...formData,
        quantity,
        entry_price: entryPrice,
        exit_price: exitPrice,
        total_amount: totalAmount,
        destination_department_id: formData.destination_department_id || null,
        company_id: companyId,
      }

      const createdMovement = await onSubmit(movementData)
      if (!createdMovement?.id) throw new Error("No se pudo confirmar el movimiento")
      setSavedMovementId(createdMovement.id)

      if (attachments.length > 0 && createdMovement?.id) {
        try {
          await uploadAttachments(createdMovement.id)
        } catch {
          return
        }
      }

      setFormData({
        product_id: "",
        movement_type: "",
        quantity: "",
        entry_price: "",
        exit_price: "",
        purchase_order_number: "",
        destination_entity_name: "",
        destination_department_id: "",
        destination_address: "",
        supplier: "",
        reason: "",
        notes: "",
      })
      setSelectedProductData(null)
      setSavedMovementId(null)
      setAttachments([])

      onClose()
    } catch (error: any) {
      console.error("Error creating movement:", error)
      toast({
        title: "Error",
        description: error.message || "No se pudo crear el movimiento. Intente nuevamente.",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const getStockWarning = () => {
    if (!selectedProductData) return null

    if (selectedProductData.current_stock === 0) {
      return (
        <div className="flex items-center gap-1.5 text-destructive text-xs bg-destructive/10 border border-destructive/25 px-2 py-0.5 rounded-full">
          <AlertTriangle className="h-3 w-3" />
          Sin stock
        </div>
      )
    }

    if (selectedProductData.current_stock <= selectedProductData.minimum_stock) {
      return (
        <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 text-xs bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded-full">
          <AlertTriangle className="h-3 w-3" />
          Stock bajo
        </div>
      )
    }

    return null
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: "PEN",
    }).format(amount)
  }

  const filteredSuggestions = entitySuggestions.filter((suggestion) =>
    suggestion.toLowerCase().includes(formData.destination_entity_name.toLowerCase()),
  )

  const formatProductDisplay = (product: Product) => {
    return `${product.code} - ${product.name}`
  }

  const getSelectedProductDisplay = () => {
    if (!selectedProductData) return "Seleccionar producto"
    return formatProductDisplay(selectedProductData)
  }

  const handleSaleNumberSearch = async () => {
    if (!saleNumber.trim()) {
      toast({
        title: "Error",
        description: "Ingresa un número de venta",
        variant: "destructive",
      })
      return
    }

    try {
      setSearchingSale(true)

      const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

      if (!companyId) {
        toast({
          title: "Error",
          description: "No hay empresa seleccionada",
          variant: "destructive",
        })
        return
      }

      const { data: saleData, error: saleError } = await supabase
        .from("sales")
        .select(
          `
          id,
          sale_number,
          ocam,
          entity_name,
          entity_ruc,
          entity_executing_unit,
          final_destination
        `,
        )
        .eq("company_id", companyId)
        .eq("sale_number", saleNumber.trim())
        .single()

      if (saleError || !saleData) {
        toast({
          title: "Venta no encontrada",
          description: `No se encontró una venta con el número ${saleNumber}`,
          variant: "destructive",
        })
        return
      }

      setFormData((prev) => ({
        ...prev,
        purchase_order_number: saleData.ocam || "",
        destination_entity_name: saleData.entity_name || "",
        destination_address: saleData.final_destination || "",
      }))

      toast({
        title: "Datos cargados",
        description: `Se cargaron los datos de la venta ${saleNumber}`,
      })
    } catch (error: any) {
      console.error("Error searching sale:", error)
      toast({
        title: "Error",
        description: "Error al buscar la venta",
        variant: "destructive",
      })
    } finally {
      setSearchingSale(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="atlas-dialog max-w-4xl">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-primary shrink-0" />
            Nuevo Movimiento de Inventario
          </DialogTitle>
          <DialogDescription>
            Registra una entrada, salida o ajuste de stock junto con su documentación de respaldo.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="atlas-dialog-body space-y-6">
            {savedMovementId ? (
              <div
                role="status"
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200"
              >
                Movimiento registrado. Quedan {attachments.length} archivos pendientes de subir. Puedes reintentar la
                carga sin repetir el movimiento.
              </div>
            ) : (
              <>
                <div
                  className={cn(
                    "grid grid-cols-1 gap-6",
                    formData.movement_type === "salida" ? "lg:grid-cols-2" : "lg:grid-cols-2",
                  )}
                >
                  <div className="space-y-5">
                    {/* Sección Producto */}
                    <div className="space-y-3.5">
                      <div className="flex items-center gap-2 text-primary text-sm font-semibold pb-2 border-b border-border">
                        <Package className="h-4 w-4" />
                        Selección de Producto
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="product_id">Producto *</Label>
                        <Popover open={productComboOpen} onOpenChange={setProductComboOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={productComboOpen}
                              className="w-full justify-between"
                            >
                              <span className="truncate text-foreground">{getSelectedProductDisplay()}</span>
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[400px] max-w-[90vw] p-0 rounded-xl border-border" align="start">
                            <Command>
                              <CommandInput placeholder="Buscar producto por código o nombre..." />
                              <CommandList>
                                <CommandEmpty>No se encontraron productos.</CommandEmpty>
                                <CommandGroup>
                                  {products.map((product) => (
                                    <CommandItem
                                      key={product.id}
                                      value={`${product.code} ${product.name}`}
                                      onSelect={() => {
                                        handleProductChange(product.id)
                                        setProductComboOpen(false)
                                      }}
                                      className="cursor-pointer"
                                    >
                                      <div className="flex items-center justify-between w-full gap-2 py-1">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <Check
                                            className={cn(
                                              "h-4 w-4 text-primary shrink-0",
                                              formData.product_id === product.id ? "opacity-100" : "opacity-0",
                                            )}
                                          />
                                          <div className="flex flex-col min-w-0">
                                            <span className="font-medium text-foreground truncate">
                                              {formatProductDisplay(product)}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                              {product.unit_of_measure}
                                            </span>
                                          </div>
                                        </div>
                                        <Badge
                                          variant={product.current_stock <= product.minimum_stock ? "destructive" : "outline"}
                                          className="text-xs shrink-0 tabular-nums"
                                        >
                                          Stock: {product.current_stock}
                                        </Badge>
                                      </div>
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      </div>

                      {selectedProductData && (
                        <div className="rounded-xl border border-primary/20 bg-accent/45 p-4 space-y-3">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                            <Info className="h-3.5 w-3.5" />
                            Detalles del Producto
                          </div>
                          <div className="grid grid-cols-2 gap-3 text-sm">
                            <div>
                              <p className="text-muted-foreground text-xs">Stock actual</p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span className="font-semibold tabular-nums text-foreground text-base">
                                  {selectedProductData.current_stock}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {selectedProductData.unit_of_measure}
                                </span>
                                {getStockWarning()}
                              </div>
                            </div>
                            <div>
                              <p className="text-muted-foreground text-xs">Stock mínimo</p>
                              <p className="font-medium tabular-nums text-foreground mt-0.5">
                                {selectedProductData.minimum_stock} {selectedProductData.unit_of_measure}
                              </p>
                            </div>
                            <div className="pt-2 border-t border-border">
                              <p className="text-muted-foreground flex items-center gap-1 text-xs">
                                <DollarSign className="h-3 w-3" />
                                Costo Unitario
                              </p>
                              <p className="font-medium tabular-nums text-foreground mt-0.5">
                                {formatCurrency(selectedProductData.cost_price)}
                              </p>
                            </div>
                            <div className="pt-2 border-t border-border">
                              <p className="text-muted-foreground flex items-center gap-1 text-xs">
                                <DollarSign className="h-3 w-3" />
                                Precio Venta
                              </p>
                              <p className="font-medium tabular-nums text-foreground mt-0.5">
                                {formatCurrency(selectedProductData.sale_price)}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Sección Tipo y Cantidad */}
                    <div className="space-y-3.5 pt-1">
                      <div className="flex items-center gap-2 text-primary text-sm font-semibold pb-2 border-b border-border">
                        <ArrowRightLeft className="h-4 w-4" />
                        Detalles del Movimiento
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="movement_type">Tipo de Movimiento *</Label>
                        <Select
                          value={formData.movement_type}
                          onValueChange={(value) => setFormData((prev) => ({ ...prev, movement_type: value }))}
                          required
                        >
                          <SelectTrigger id="movement_type">
                            <SelectValue placeholder="Seleccionar tipo" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="entrada">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                                Entrada de Inventario
                              </div>
                            </SelectItem>
                            <SelectItem value="salida">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-destructive" />
                                Salida de Inventario
                              </div>
                            </SelectItem>
                            <SelectItem value="ajuste">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-blue-500" />
                                Ajuste de Inventario
                              </div>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div
                        className={cn(
                          "grid gap-4",
                          formData.movement_type === "entrada" || formData.movement_type === "salida"
                            ? "grid-cols-1 sm:grid-cols-2"
                            : "grid-cols-1",
                        )}
                      >
                        <div className="space-y-1.5">
                          <Label htmlFor="quantity">
                            {formData.movement_type === "ajuste" ? "Nuevo Stock *" : "Cantidad *"}
                          </Label>
                          <Input
                            id="quantity"
                            type="number"
                            value={formData.quantity}
                            onChange={(e) => setFormData((prev) => ({ ...prev, quantity: e.target.value }))}
                            required
                            min="1"
                            max={formData.movement_type === "salida" ? selectedProductData?.current_stock : undefined}
                          />
                        </div>
                        {formData.movement_type === "entrada" && (
                          <div className="space-y-1.5">
                            <Label htmlFor="entry_price">Precio de Entrada *</Label>
                            <Input
                              id="entry_price"
                              type="number"
                              step="0.01"
                              value={formData.entry_price}
                              onChange={(e) => setFormData((prev) => ({ ...prev, entry_price: e.target.value }))}
                              placeholder="0.00"
                              required
                            />
                            <p className="text-[11px] text-muted-foreground">Actualiza el costo del producto.</p>
                          </div>
                        )}
                        {formData.movement_type === "salida" && (
                          <div className="space-y-1.5">
                            <Label htmlFor="exit_price">Precio de Salida *</Label>
                            <Input
                              id="exit_price"
                              type="number"
                              step="0.01"
                              value={formData.exit_price}
                              onChange={(e) => setFormData((prev) => ({ ...prev, exit_price: e.target.value }))}
                              placeholder="0.00"
                              required
                            />
                            <p className="text-[11px] text-muted-foreground">Precio de venta unitario.</p>
                          </div>
                        )}
                      </div>

                      {formData.movement_type === "entrada" && (
                        <div className="space-y-1.5">
                          <Label htmlFor="supplier">Proveedor</Label>
                          <Input
                            id="supplier"
                            value={formData.supplier}
                            onChange={(e) => setFormData((prev) => ({ ...prev, supplier: e.target.value }))}
                            placeholder="Nombre del proveedor"
                          />
                        </div>
                      )}

                      {formData.movement_type === "ajuste" && (
                        <div className="space-y-1.5">
                          <Label htmlFor="reason">Motivo del Ajuste *</Label>
                          <Input
                            id="reason"
                            value={formData.reason}
                            onChange={(e) => setFormData((prev) => ({ ...prev, reason: e.target.value }))}
                            placeholder="Ej: Inventario físico, merma, etc."
                            required
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right column: salida info / documentación / notas */}
                  <div className="space-y-5">
                    {formData.movement_type === "salida" && (
                      <div className="space-y-3.5">
                        <h4 className="text-sm font-semibold flex items-center gap-2 text-primary pb-2 border-b border-border">
                          <Truck className="h-4 w-4" />
                          Información de Salida
                        </h4>

                        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                            <Search className="h-3.5 w-3.5" />
                            Autocompletar desde Venta
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Ingresa el número de venta para llenar automáticamente los datos del cliente.
                          </p>
                          <div className="flex gap-2">
                            <Input
                              placeholder="Ej: VEN-2024-001"
                              value={saleNumber}
                              onChange={(e) => setSaleNumber(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault()
                                  handleSaleNumberSearch()
                                }
                              }}
                              className="bg-background text-sm"
                            />
                            <Button
                              type="button"
                              onClick={handleSaleNumberSearch}
                              disabled={searchingSale || !saleNumber.trim()}
                              size="sm"
                              className="shrink-0"
                            >
                              {searchingSale ? <Loader2 className="h-4 w-4 animate-spin" /> : "Buscar"}
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="purchase_order_number">Número de Orden de Compra *</Label>
                          <Input
                            id="purchase_order_number"
                            value={formData.purchase_order_number}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, purchase_order_number: e.target.value }))
                            }
                            placeholder="Ej: OC-2024-001"
                            required
                          />
                        </div>

                        <div className="relative space-y-1.5">
                          <Label htmlFor="destination_entity_name">Nombre de la Entidad/Cliente *</Label>
                          <Input
                            id="destination_entity_name"
                            value={formData.destination_entity_name}
                            onChange={(e) => handleEntityNameChange(e.target.value)}
                            placeholder="Nombre del cliente o entidad"
                            required
                          />
                          {showEntitySuggestions && filteredSuggestions.length > 0 && (
                            <div className="absolute z-10 w-full mt-1 bg-popover text-popover-foreground border border-border rounded-xl shadow-lg max-h-40 overflow-y-auto">
                              {filteredSuggestions.map((suggestion, index) => (
                                <button
                                  key={index}
                                  type="button"
                                  className="w-full px-3 py-2 text-left hover:bg-muted text-sm transition-colors"
                                  onClick={() => selectEntitySuggestion(suggestion)}
                                >
                                  {suggestion}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-3 pt-1">
                          <h5 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5 text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5" />
                            Ubicación de Destino
                          </h5>
                          <div className="grid grid-cols-1 gap-3 pl-4 border-l-2 border-border">
                            <div className="space-y-1.5">
                              <Label htmlFor="destination_department_id">Departamento</Label>
                              <Select
                                value={formData.destination_department_id}
                                onValueChange={(value) =>
                                  setFormData((prev) => ({ ...prev, destination_department_id: value }))
                                }
                              >
                                <SelectTrigger id="destination_department_id">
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
                              <Label htmlFor="destination_address">Dirección Específica</Label>
                              <Input
                                id="destination_address"
                                value={formData.destination_address}
                                onChange={(e) =>
                                  setFormData((prev) => ({ ...prev, destination_address: e.target.value }))
                                }
                                placeholder="Dirección completa del destino"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Documentación */}
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-primary text-sm font-semibold pb-2 border-b border-border">
                        <Paperclip className="h-4 w-4" />
                        Documentación
                      </div>

                      {formData.movement_type === "entrada" ? (
                        <div className="space-y-3">
                          <div
                            className="border-2 border-dashed border-border rounded-xl p-5 flex flex-col items-center justify-center text-center bg-muted/40 hover:bg-muted/70 hover:border-primary/40 transition-colors cursor-pointer"
                            onClick={() => document.getElementById("invoices")?.click()}
                          >
                            <UploadCloud className="h-7 w-7 text-primary mb-2" />
                            <p className="text-sm font-medium text-foreground">Clic para subir facturas</p>
                            <p className="text-xs text-muted-foreground mt-0.5">PDF, JPG, PNG (máx. 10MB)</p>
                            <Input
                              id="invoices"
                              type="file"
                              multiple
                              onChange={(e) => handleFileSelect(e, "factura")}
                              accept=".pdf,.jpg,.jpeg,.png"
                              className="hidden"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => document.getElementById("attachments")?.click()}
                            >
                              <Paperclip className="h-4 w-4 mr-1.5" />
                              Otros adjuntos
                            </Button>
                            <Input
                              id="attachments"
                              type="file"
                              multiple
                              onChange={(e) => handleFileSelect(e, "adjunto")}
                              accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                              className="hidden"
                            />
                            <span className="text-xs text-muted-foreground">PDF, Word, Excel, Imágenes</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => document.getElementById("attachments-other")?.click()}
                          >
                            <Paperclip className="h-4 w-4 mr-1.5" />
                            Seleccionar archivos
                          </Button>
                          <Input
                            id="attachments-other"
                            type="file"
                            multiple
                            onChange={(e) => handleFileSelect(e, "adjunto")}
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                            className="hidden"
                          />
                          <span className="text-xs text-muted-foreground">Opcional</span>
                        </div>
                      )}

                      {attachments.length > 0 && (
                        <div className="space-y-2 bg-muted/40 p-3 rounded-xl border border-border">
                          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Archivos ({attachments.length})
                          </Label>
                          <div className="space-y-2 max-h-32 overflow-y-auto">
                            {attachments.map(({ file, type }, index) => (
                              <div
                                key={index}
                                className="flex items-center justify-between gap-2 p-2 bg-card rounded-lg border border-border"
                              >
                                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                  <div
                                    className={`p-1.5 rounded-md shrink-0 ${
                                      type === "factura"
                                        ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                        : "bg-blue-500/10 text-blue-700 dark:text-blue-300"
                                    }`}
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs truncate font-medium text-foreground">{file.name}</p>
                                    <div className="flex items-center gap-2 mt-0.5">
                                      <Badge variant="outline" className="text-[10px] py-0">
                                        {type === "factura" ? "Factura" : "Adjunto"}
                                      </Badge>
                                      <span className="text-[10px] text-muted-foreground tabular-nums">
                                        {(file.size / 1024 / 1024).toFixed(1)} MB
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => removeAttachment(index)}
                                  className="shrink-0 h-7 w-7 text-muted-foreground hover:text-destructive"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="notes">Notas Adicionales</Label>
                      <Textarea
                        id="notes"
                        value={formData.notes}
                        onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                        placeholder="Información adicional (opcional)"
                        rows={3}
                        className="resize-none"
                      />
                    </div>
                  </div>
                </div>

                {formData.quantity && selectedProductData && (
                  <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 text-muted-foreground">
                      <Info className="h-3.5 w-3.5 text-primary" />
                      Resumen del Movimiento
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground text-xs">Cantidad</span>
                        <p className="font-bold tabular-nums text-foreground">
                          {formData.quantity}{" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            {selectedProductData.unit_of_measure}
                          </span>
                        </p>
                      </div>
                      {formData.entry_price && formData.movement_type === "entrada" && (
                        <div>
                          <span className="text-muted-foreground text-xs">Total Entrada</span>
                          <p className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(
                              Number.parseFloat(formData.entry_price) * Number.parseInt(formData.quantity),
                            )}
                          </p>
                        </div>
                      )}
                      {formData.exit_price && formData.movement_type === "salida" && (
                        <div>
                          <span className="text-muted-foreground text-xs">Total Salida</span>
                          <p className="font-bold tabular-nums text-primary">
                            {formatCurrency(
                              Number.parseFloat(formData.exit_price) * Number.parseInt(formData.quantity),
                            )}
                          </p>
                        </div>
                      )}
                      {attachments.length > 0 && (
                        <div>
                          <span className="text-muted-foreground text-xs">Adjuntos</span>
                          <p className="font-medium tabular-nums text-foreground flex items-center gap-1">
                            <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
                            {attachments.length} archivo(s)
                          </p>
                        </div>
                      )}
                      <div>
                        <span className="text-muted-foreground text-xs">Tipo</span>
                        <div className="mt-0.5">
                          <Badge variant="outline" className="capitalize bg-card">
                            {formData.movement_type || "Sin elegir"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="atlas-dialog-footer flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting || uploadingAttachments}
            >
              {savedMovementId ? "Cerrar" : "Cancelar"}
            </Button>
            <Button type="submit" disabled={isSubmitting || uploadingAttachments}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Procesando...
                </>
              ) : uploadingAttachments ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Subiendo archivos...
                </>
              ) : (
                <>
                  <Check className="mr-2 h-4 w-4" />
                  {savedMovementId ? "Reintentar adjuntos" : "Confirmar Movimiento"}
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
