"use client"

import { useRef } from "react"
import { fiscalYear } from "@/lib/fiscal-year"
import { atomicWrites, saveOrder } from "@/lib/stable-writes"
import { useFormDraft } from "@/hooks/use-form-draft"
import { computeQuotationEconomics } from "@/lib/quotation-margin"
import type { MarketPriceBenchmark } from "@/lib/commercial-intelligence"
import { readMarketPriceReference } from "@/lib/commercial-intelligence-reads"

import type React from "react"

import { useState, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DatePickerImproved } from "@/components/ui/date-picker-improved"
import { Separator } from "@/components/ui/separator"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Calculator, Plus, Trash2, Package, Users, Percent, Building2, MapPin, Calendar, FileText, Check, AlertCircle } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { EntitySelector } from "@/components/ui/entity-selector"
import { ProductSelector } from "@/components/ui/product-selector"
import { ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"
import { cn } from "@/lib/utils"

interface Product {
  id: string
  code: string
  name: string
  description: string | null
  sale_price: number
  current_stock: number
  image_url: string | null
  brands?: {
    name: string
  }
}

interface QuotationItem {
  id?: string
  product_id: string
  product_code: string
  product_name: string
  product_description: string
  product_brand: string
  quantity: number
  platform_unit_price_with_tax: number
  platform_total: number
  supplier_unit_price_with_tax: number | null
  supplier_total: number | null
  offer_unit_price_with_tax: number | null
  offer_total_with_tax: number | null
  budget_ceiling_unit_price_with_tax: number | null
  budget_ceiling_total: number | null
  reference_image_url: string | null
}

export interface QuotationDuplicateTemplate {
  sourceQuotationNumber?: string | null
  entity_id: string
  entity_name: string
  entity_ruc: string
  delivery_location: string
  observations: string
  contact_person: string
  commission_percentage: string
  commission_notes: string
  items: QuotationItem[]
}

interface MultiProductQuotationFormProps {
  onSuccess: () => void
  onCancel?: () => void
  initialTemplate?: QuotationDuplicateTemplate | null
}

// Función para generar número de cotización
const generateQuotationNumber = async (companyId: string, companyCode: string): Promise<string> => {
  const currentYear = fiscalYear()

  // Buscar el último número de cotización para esta empresa y año
  const { data: lastQuotation, error } = await supabase
    .from("quotations")
    .select("quotation_number")
    .eq("company_id", companyId)
    .like("quotation_number", `COT-${currentYear}-${companyCode}-%`)
    .order("created_at", { ascending: false })
    .limit(1)

  if (error) throw error

  let nextNumber = 1

  if (lastQuotation && lastQuotation.length > 0) {
    const lastNumber = lastQuotation[0].quotation_number
    // Extraer el número del formato COT-2026-EMP-0001
    const match = lastNumber?.match(/-(\d+)$/)
    if (match) {
      nextNumber = Number.parseInt(match[1]) + 1
    }
  }

  // Formatear con ceros a la izquierda (4 dígitos)
  const formattedNumber = nextNumber.toString().padStart(4, "0")
  return `COT-${currentYear}-${companyCode}-${formattedNumber}`
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
}

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3 }
  }
}

export default function MultiProductQuotationForm({
  onSuccess,
  onCancel,
  initialTemplate,
}: MultiProductQuotationFormProps) {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const requestId = useRef<string | null>(null)
  const appliedDraftRef = useRef(false)
  const [loading, setLoading] = useState(false)
  const [marketRef, setMarketRef] = useState<MarketPriceBenchmark | null>(null)
  const [loadingMarketRef, setLoadingMarketRef] = useState(false)

  // Form state - solo campos que existen en quotations
  const [formData, setFormData] = useState({
    entity_id: initialTemplate?.entity_id || "",
    entity_name: initialTemplate?.entity_name || "",
    entity_ruc: initialTemplate?.entity_ruc || "",
    delivery_location: initialTemplate?.delivery_location || "",
    status: "draft",
    valid_until: undefined as Date | undefined,
    observations: initialTemplate?.observations || "",
    // Campos de comisión
    contact_person: initialTemplate?.contact_person || "",
    commission_percentage: initialTemplate?.commission_percentage || "",
    commission_notes: initialTemplate?.commission_notes || "",
  })

  // Items state
  const [items, setItems] = useState<QuotationItem[]>(initialTemplate?.items || [])
  const [currentItem, setCurrentItem] = useState<Partial<QuotationItem>>({
    product_id: "",
    product_code: "",
    product_name: "",
    product_description: "",
    product_brand: "",
    quantity: 1,
    platform_unit_price_with_tax: 0,
    supplier_unit_price_with_tax: null,
    offer_unit_price_with_tax: null,
    budget_ceiling_unit_price_with_tax: null,
    budget_ceiling_total: null,
    reference_image_url: null,
  })

  // Calculated totals
  const [totals, setTotals] = useState({
    platform_total: 0,
    supplier_total: 0,
    offer_total_with_tax: 0,
    budget_ceiling_total: 0,
    total_items: 0,
    // Totales de comisión
    commission_base_amount: 0,
    commission_amount: 0,
  })

  type QuotationDraftPayload = {
    formData: Omit<typeof formData, "valid_until"> & { valid_until?: string }
    items: QuotationItem[]
  }
  const { restoredDraft, restoredAt, hasRestoredDraft, saveDraft, discardDraft, clearSavedDraft } =
    useFormDraft<QuotationDraftPayload>({
      formKey: "quotation-multi",
      userId: user?.id,
      companyId: selectedCompany?.id,
      enabled: !initialTemplate,
    })

  const economics = computeQuotationEconomics(
    items,
    Number.parseFloat(formData.commission_percentage) || 0,
  )

  useEffect(() => {
    if (!restoredDraft || appliedDraftRef.current) return
    appliedDraftRef.current = true
    const parsedValidUntil = restoredDraft.formData?.valid_until
      ? new Date(restoredDraft.formData.valid_until)
      : undefined
    setFormData((prev) => ({
      ...prev,
      ...restoredDraft.formData,
      valid_until:
        parsedValidUntil && !Number.isNaN(parsedValidUntil.getTime())
          ? parsedValidUntil
          : undefined,
    }))
    if (Array.isArray(restoredDraft.items)) {
      setItems(restoredDraft.items)
    }
  }, [restoredDraft])

  useEffect(() => {
    const hasContent =
      Boolean(formData.entity_id) ||
      Boolean(formData.delivery_location.trim()) ||
      Boolean(formData.observations.trim()) ||
      items.length > 0
    if (!hasContent) return
    const timer = setTimeout(() => {
      saveDraft({
        formData: {
          ...formData,
          valid_until: formData.valid_until?.toISOString(),
        },
        items,
      })
    }, 400)

  return () => clearTimeout(timer)
  }, [formData, items, saveDraft])

  const handleDiscardDraft = () => {
    discardDraft()
    setFormData({
      entity_id: "",
      entity_name: "",
      entity_ruc: "",
      delivery_location: "",
      status: "draft",
      valid_until: undefined,
      observations: "",
      contact_person: "",
      commission_percentage: "",
      commission_notes: "",
    })
    setItems([])
    toast.info("Borrador descartado")
  }

  // Calculate totals when items change
  useEffect(() => {
    const platformTotal = items.reduce((sum, item) => sum + item.platform_total, 0)
    const supplierTotal = items.reduce((sum, item) => sum + (item.supplier_total || 0), 0)
    const offerTotal = items.reduce((sum, item) => sum + (item.offer_total_with_tax || 0), 0)
    const budgetCeilingTotal = items.reduce((sum, item) => sum + (item.budget_ceiling_total || 0), 0)

    // Calcular comisión
    const finalTotal = offerTotal > 0 ? offerTotal : platformTotal
    const commissionBaseAmount = finalTotal / 1.18 // Quitar IGV
    const commissionPercentage = Number.parseFloat(formData.commission_percentage) || 0
    const commissionAmount = commissionBaseAmount * (commissionPercentage / 100)

    setTotals({
      platform_total: platformTotal,
      supplier_total: supplierTotal,
      offer_total_with_tax: offerTotal,
      budget_ceiling_total: budgetCeilingTotal,
      total_items: items.length,
      commission_base_amount: commissionBaseAmount,
      commission_amount: commissionAmount,
    })
  }, [items, formData.commission_percentage])

  // Calculate current item totals
  const calculateCurrentItemTotals = (item: Partial<QuotationItem>) => {
    const quantity = item.quantity || 0
    const platformPrice = item.platform_unit_price_with_tax || 0
    const supplierPrice = item.supplier_unit_price_with_tax || 0
    const offerPrice = item.offer_unit_price_with_tax || 0
    const budgetCeilingPrice = item.budget_ceiling_unit_price_with_tax || 0

    return {
      platform_total: quantity * platformPrice,
      supplier_total: supplierPrice > 0 ? quantity * supplierPrice : null,
      offer_total_with_tax: offerPrice > 0 ? quantity * offerPrice : null,
      budget_ceiling_total: budgetCeilingPrice > 0 ? quantity * budgetCeilingPrice : null,
    }
  }

  const addItem = () => {
    if (!currentItem.product_id || !currentItem.quantity || currentItem.quantity <= 0) {
      toast.error("Por favor completa todos los campos del producto")
      return
    }

    const calculatedTotals = calculateCurrentItemTotals(currentItem)

    const newItem: QuotationItem = {
      product_id: currentItem.product_id!,
      product_code: currentItem.product_code!,
      product_name: currentItem.product_name!,
      product_description: currentItem.product_description!,
      product_brand: currentItem.product_brand!,
      quantity: currentItem.quantity!,
      platform_unit_price_with_tax: currentItem.platform_unit_price_with_tax!,
      platform_total: calculatedTotals.platform_total,
      supplier_unit_price_with_tax: currentItem.supplier_unit_price_with_tax ?? null,
      supplier_total: calculatedTotals.supplier_total,
      offer_unit_price_with_tax: currentItem.offer_unit_price_with_tax ?? null,
      offer_total_with_tax: calculatedTotals.offer_total_with_tax,
      budget_ceiling_unit_price_with_tax: currentItem.budget_ceiling_unit_price_with_tax ?? null,
      budget_ceiling_total: calculatedTotals.budget_ceiling_total,
      reference_image_url: currentItem.reference_image_url ?? null,
    }

    setItems([...items, newItem])

    // Reset current item
    setCurrentItem({
      product_id: "",
      product_code: "",
      product_name: "",
      product_description: "",
      product_brand: "",
      quantity: 1,
      platform_unit_price_with_tax: 0,
      supplier_unit_price_with_tax: null,
      offer_unit_price_with_tax: null,
      budget_ceiling_unit_price_with_tax: null,
      budget_ceiling_total: null,
      reference_image_url: null,
    })

    toast.success("Producto agregado a la cotización")
  }

  const removeItem = (index: number) => {
    const newItems = items.filter((_, i) => i !== index)
    setItems(newItems)
    toast.success("Producto eliminado de la cotización")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedCompany || !user) {
      toast.error("Error: Falta información de empresa o usuario")
      return
    }

    if (items.length === 0) {
      toast.error("Debe agregar al menos un producto a la cotización")
      return
    }

    if (!formData.entity_id || !formData.delivery_location) {
      toast.error("Por favor completa todos los campos obligatorios")
      return
    }

    setLoading(true)

    try {
      // Generar número de cotización automático
      let quotationNumber = atomicWrites ? "" : await generateQuotationNumber(selectedCompany.id, selectedCompany.code || "GEN")

      // Crear cotización - SOLO con campos que existen en la tabla
      const quotationData = {
        quotation_number: quotationNumber,
        company_id: selectedCompany.id,
        company_name: selectedCompany.name,
        company_ruc: selectedCompany.ruc || "",
        entity_id: formData.entity_id,
        entity_name: formData.entity_name,
        entity_ruc: formData.entity_ruc,
        delivery_location: formData.delivery_location,
        status: formData.status,
        valid_until: formData.valid_until?.toISOString().split("T")[0] || null,
        observations: formData.observations,
        created_by: user.id,
        is_multi_product: items.length > 1,
        items_count: items.length,
        // Campos de comisión
        contact_person: formData.contact_person || null,
        commission_percentage: formData.commission_percentage
          ? Number.parseFloat(formData.commission_percentage)
          : null,
        commission_base_amount: totals.commission_base_amount,
        commission_amount: totals.commission_amount,
        commission_notes: formData.commission_notes || null,
        // Total del techo presupuestal (suma de todos los items)
        budget_ceiling_total: totals.budget_ceiling_total > 0 ? totals.budget_ceiling_total : null,
      }

      const itemsData = items.map((item) => ({
        product_id: item.product_id,
        product_code: item.product_code,
        product_name: item.product_name,
        product_description: item.product_description,
        product_brand: item.product_brand,
        quantity: item.quantity,
        platform_unit_price_with_tax: item.platform_unit_price_with_tax,
        platform_total: item.platform_total,
        supplier_unit_price_with_tax: item.supplier_unit_price_with_tax,
        supplier_total: item.supplier_total,
        offer_unit_price_with_tax: item.offer_unit_price_with_tax,
        offer_total_with_tax: item.offer_total_with_tax,
        budget_ceiling_unit_price_with_tax: item.budget_ceiling_unit_price_with_tax,
        budget_ceiling_total: item.budget_ceiling_total,
        reference_image_url: item.reference_image_url,
      }))

      if (atomicWrites) {
        requestId.current ??= crypto.randomUUID()
        const saved = await saveOrder({
          p_kind: "quotation", p_company: selectedCompany.id, p_header: quotationData, p_items: itemsData,
          p_id: requestId.current, p_edit: false, p_version: null,
        })
        quotationNumber = saved.number
      } else {
        const { data: quotation, error: quotationError } = await supabase
          .from("quotations")
          .insert([quotationData])
          .select()
          .single()

        if (quotationError) {
          console.error("Quotation creation error:", quotationError)
          throw quotationError
        }

        console.log("Quotation created successfully:", quotation.id)

        console.log("Creating quotation items:", itemsData.length)

        const { error: itemsError } = await supabase.from("quotation_items").insert(itemsData.map(item => ({ ...item, quotation_id: quotation.id })))

        if (itemsError) {
          console.error("Items creation error:", itemsError)
          throw itemsError
        }

        console.log("Quotation items created successfully")
      }

      toast.success(`Cotización multi-producto creada exitosamente con número: ${quotationNumber}`)
      clearSavedDraft()
      onSuccess()
    } catch (error: any) {
      console.error("Error creating quotation:", error)
      toast.error("Error al crear la cotización: " + error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleLookupMarketRef = async () => {
    const term = (currentItem.product_name || currentItem.product_code || "").trim()
    if (term.length < 2) {
      toast.info("Selecciona primero un producto para consultar precios de Perú Compras")
      return
    }
    setLoadingMarketRef(true)
    try {
      const bench = await readMarketPriceReference({
        searchTerm: term.split(/\s+/).slice(0, 3).join(" "),
        brand: currentItem.product_brand || undefined,
        maxDays: 180,
      })
      setMarketRef(bench)
    } catch {
      toast.error("No se pudo consultar la referencia de Perú Compras")
      setMarketRef(null)
    } finally {
      setLoadingMarketRef(false)
    }
  }

  return (
    <motion.form
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      onSubmit={handleSubmit}
      className="space-y-8 pb-8"
    >
      {initialTemplate && (
        <div
          role="status"
          className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200"
        >
          Nueva versión duplicada desde{" "}
          <strong>{initialTemplate.sourceQuotationNumber || "cotización existente"}</strong>. Se guardará como nuevo borrador con número correlativo.
        </div>
      )}
      {hasRestoredDraft && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <span>
            Borrador recuperado automáticamente
            {restoredAt ? ` (${new Date(restoredAt).toLocaleString("es-PE")})` : ""}.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDiscardDraft}
            className="h-8 rounded-lg border-amber-300 bg-white text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
          >
            Descartar borrador
          </Button>
        </div>
      )}
      {/* Información de la Empresa y Cliente */}
      <motion.div variants={itemVariants}>
        <ClarityFormSection
          variant="compact"
          title="Empresa y cliente"
          description="Datos base y serie correlativa de la cotización"
          badge={
            selectedCompany?.code ? (
              <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                COT-{new Date().getFullYear()}-{selectedCompany.code}
              </span>
            ) : undefined
          }
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1.4fr]">
            <div className="rounded-xl border border-border bg-muted/35 p-4 space-y-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Empresa</p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">{selectedCompany?.name || "---"}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">RUC</p>
                <p className="mt-0.5 font-mono text-sm text-foreground/85">{selectedCompany?.ruc || "---"}</p>
              </div>
            </div>
            <div className="space-y-3">
              <EntitySelector
                value={formData.entity_id}
                onSelect={(entity) => {
                  setFormData((prev) => ({
                    ...prev,
                    entity_id: entity.id,
                    entity_name: entity.name,
                    entity_ruc: entity.ruc,
                  }))
                }}
                label="Entidad (Cliente)"
                placeholder="Buscar o crear entidad..."
                required
              />
              {formData.entity_ruc && (
                <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  RUC: <span className="font-mono">{formData.entity_ruc}</span>
                </div>
              )}
            </div>
          </div>
        </ClarityFormSection>
      </motion.div>

      {/* Información de Comisión */}
      <motion.div variants={itemVariants}>
        <ClarityFormSection
          variant="compact"
          title="Contacto y comisión"
          description="Define el contacto comercial y el porcentaje de comisión aplicable"
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="contact_person">Contacto o vendedor</Label>
                <div className="relative">
                  <Users className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="contact_person"
                    className="pl-9"
                    value={formData.contact_person}
                    onChange={(e) => setFormData((prev) => ({ ...prev, contact_person: e.target.value }))}
                    placeholder="Ej: Juan Pérez"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="commission_percentage">Porcentaje (%)</Label>
                <div className="relative">
                  <Input
                    id="commission_percentage"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    className="pr-9 tabular-nums"
                    value={formData.commission_percentage}
                    onChange={(e) => setFormData((prev) => ({ ...prev, commission_percentage: e.target.value }))}
                    placeholder="Ej: 5.0"
                  />
                  <Percent className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-center rounded-xl border border-border bg-muted/35 p-4 space-y-3">
              <p className="text-xs font-medium text-muted-foreground">Resumen de comisión</p>
              {totals.commission_base_amount > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-border bg-card p-2.5">
                    <p className="text-[11px] text-muted-foreground">Base sin IGV</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      S/ {totals.commission_base_amount.toLocaleString("es-PE", { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-2.5">
                    <p className="text-[11px] text-muted-foreground">Tasa</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      {formData.commission_percentage || "0"}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-2.5">
                    <p className="text-[11px] text-muted-foreground">A pagar</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-[#C2410C] dark:text-[#FDBA74]">
                      S/ {totals.commission_amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Agrega productos y define un porcentaje para calcular la comisión estimada.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="commission_notes">Notas internas</Label>
            <Textarea
              id="commission_notes"
              className="min-h-[72px] resize-none"
              rows={2}
              value={formData.commission_notes}
              onChange={(e) => setFormData((prev) => ({ ...prev, commission_notes: e.target.value }))}
              placeholder="Detalles sobre el acuerdo de comisión..."
            />
          </div>
        </ClarityFormSection>
      </motion.div>

      {/* Agregar Productos */}
      <motion.div variants={itemVariants}>
        <ClarityFormSection
          variant="compact"
          title="Productos y precios"
          description="Agrega los ítems, compara referencias y ajusta el precio ofertado"
          badge={
            items.length > 0 ? (
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {items.length} {items.length === 1 ? "ítem" : "ítems"}
              </span>
            ) : undefined
          }
        >
          <div className="rounded-xl border border-border bg-muted/35 p-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-8">
                <ProductSelector
                  value={currentItem.product_id || ""}
                  onSelect={(product) => {
                    const priceWithTax = (product.sale_price ?? 0) * 1.18
                    setCurrentItem((prev) => ({
                      ...prev,
                      product_id: product.id,
                      product_code: product.code,
                      product_name: product.name,
                      product_description: product.description || product.name,
                      product_brand: product.brands?.name || "",
                      platform_unit_price_with_tax: priceWithTax,
                      reference_image_url: product.image_url || null,
                    }))
                    setMarketRef(null)
                  }}
                  label="Seleccionar producto"
                  placeholder="Buscar por nombre o código..."
                  required
                  showStock={true}
                  showPrice={true}
                />
              </div>
              <div className="md:col-span-4 space-y-1.5">
                <Label htmlFor="quantity">Cantidad</Label>
                <Input
                  id="quantity"
                  type="number"
                  min="1"
                  value={currentItem.quantity || ""}
                  onChange={(e) =>
                    setCurrentItem((prev) => ({
                      ...prev,
                      quantity: Number.parseInt(e.target.value) || 0,
                    }))
                  }
                />
              </div>
            </div>

            {currentItem.product_id && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  {!marketRef ? (
                    <span className="text-muted-foreground">
                      Consulta el rango referencial de Perú Compras (últimos 180 días) para este producto.
                    </span>
                  ) : marketRef.sampleSize === 0 ? (
                    <span className="text-muted-foreground">
                      Sin órdenes comparables en Perú Compras para los últimos 180 días.
                    </span>
                  ) : (
                    <span className="text-foreground">
                      <strong>Muestra:</strong> {marketRef.sampleSize} órd. ·{" "}
                      <strong>Mediana:</strong> S/ {marketRef.median?.toLocaleString("es-PE", { minimumFractionDigits: 2 })} ·{" "}
                      <strong>Rango:</strong> S/ {marketRef.min?.toLocaleString("es-PE", { minimumFractionDigits: 2 })} – S/ {marketRef.max?.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                      {marketRef.latestDate ? ` · Corte: ${marketRef.latestDate.slice(0, 10)}` : ""}
                      {marketRef.lowSampleWarning ? " (muestra reducida)" : ""}
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleLookupMarketRef}
                  disabled={loadingMarketRef}
                  className="h-8 rounded-lg text-xs shrink-0"
                >
                  {loadingMarketRef ? "Consultando..." : "Referencia Perú Compras"}
                </Button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Precio plataforma</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">S/</span>
                  <Input
                    type="number"
                    step="0.0001"
                    className="pl-8 tabular-nums"
                    value={currentItem.platform_unit_price_with_tax || ""}
                    onChange={(e) =>
                      setCurrentItem((prev) => ({
                        ...prev,
                        platform_unit_price_with_tax: Number.parseFloat(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Costo proveedor</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">S/</span>
                  <Input
                    type="number"
                    step="0.0001"
                    className="pl-8 tabular-nums"
                    value={currentItem.supplier_unit_price_with_tax || ""}
                    onChange={(e) =>
                      setCurrentItem((prev) => ({
                        ...prev,
                        supplier_unit_price_with_tax: e.target.value ? Number.parseFloat(e.target.value) : null,
                      }))
                    }
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground">Precio oferta</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">S/</span>
                  <Input
                    type="number"
                    step="0.0001"
                    className="pl-8 tabular-nums border-foreground/30"
                    value={currentItem.offer_unit_price_with_tax || ""}
                    onChange={(e) =>
                      setCurrentItem((prev) => ({
                        ...prev,
                        offer_unit_price_with_tax: e.target.value ? Number.parseFloat(e.target.value) : null,
                      }))
                    }
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Techo presupuestal</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">S/</span>
                  <Input
                    type="number"
                    step="0.0001"
                    className="pl-8 tabular-nums"
                    value={currentItem.budget_ceiling_unit_price_with_tax || ""}
                    onChange={(e) =>
                      setCurrentItem((prev) => ({
                        ...prev,
                        budget_ceiling_unit_price_with_tax: e.target.value ? Number.parseFloat(e.target.value) : null,
                      }))
                    }
                    placeholder="Máx."
                  />
                </div>
              </div>
            </div>

            <Button
              type="button"
              onClick={addItem}
              className="w-full rounded-xl"
              disabled={!currentItem.product_id || !currentItem.quantity}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Agregar a la lista
            </Button>
          </div>

          {/* Lista de Productos */}
          <AnimatePresence>
            {items.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-3"
              >
                <div className="overflow-hidden rounded-xl border border-border divide-y divide-border">
                  {items.map((item, index) => (
                    <div key={index} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{item.product_name}</p>
                        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                          {item.product_code} · Cant. {item.quantity} · Plat. S/ {item.platform_unit_price_with_tax.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          {item.offer_unit_price_with_tax ? ` · Oferta S/ ${item.offer_unit_price_with_tax.toLocaleString("es-PE", { minimumFractionDigits: 2 })}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span className="text-sm font-semibold tabular-nums text-foreground">
                          S/ {(item.offer_total_with_tax || item.platform_total).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeItem(index)}
                          className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Totales monocromos */}
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                    <p className="text-xs text-muted-foreground">Ítems</p>
                    <p className="mt-1 text-xl font-bold tabular-nums text-foreground">{totals.total_items}</p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                    <p className="text-xs text-muted-foreground">Total plataforma</p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                      S/ {totals.platform_total.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-3.5">
                    <p className="text-xs text-muted-foreground">Total ofertado</p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                      S/ {totals.offer_total_with_tax.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-3.5">
                    <p className="text-xs text-muted-foreground">Comisión estimada</p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      S/ {totals.commission_amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </ClarityFormSection>
      </motion.div>

      {/* Información de Entrega y Estado */}
      <motion.div variants={itemVariants}>
        <ClarityFormSection
          variant="compact"
          title="Logística y condiciones"
          description="Dirección de entrega, estado inicial, validez y notas"
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="delivery_location">Lugar de entrega *</Label>
              <Textarea
                id="delivery_location"
                className="min-h-[112px] resize-none"
                rows={4}
                value={formData.delivery_location}
                onChange={(e) => setFormData((prev) => ({ ...prev, delivery_location: e.target.value }))}
                placeholder="Dirección exacta de entrega..."
                required
              />
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Estado</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value) => setFormData((prev) => ({ ...prev, status: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Borrador</SelectItem>
                      <SelectItem value="sent">Enviada</SelectItem>
                      <SelectItem value="approved">Aprobada</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Válida hasta</Label>
                  <DatePickerImproved
                    date={formData.valid_until}
                    setDate={(date) => setFormData((prev) => ({ ...prev, valid_until: date }))}
                    placeholder="Vencimiento"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="observations">Observaciones</Label>
                <Input
                  id="observations"
                  value={formData.observations}
                  onChange={(e) => setFormData((prev) => ({ ...prev, observations: e.target.value }))}
                  placeholder="Notas adicionales..."
                />
              </div>
            </div>
          </div>
        </ClarityFormSection>
      </motion.div>

      {/* Resumen económico y alertas de margen */}
      {items.length > 0 && (
        <motion.div variants={itemVariants}>
          <ClarityFormSection
            variant="compact"
            title="Resumen económico"
            description="Estimación automática de margen bruto y contribución neta"
          >
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-sm">
              <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                <p className="text-xs text-muted-foreground">Total oferta</p>
                <p className="mt-1 font-bold tabular-nums text-foreground">
                  S/ {economics.finalTotal.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                <p className="text-xs text-muted-foreground">Costo proveedor</p>
                <p className="mt-1 font-bold tabular-nums text-foreground">
                  {economics.supplierTotal > 0
                    ? `S/ ${economics.supplierTotal.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`
                    : "Sin registrar"}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                <p className="text-xs text-muted-foreground">Margen bruto est.</p>
                <p className="mt-1 font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {economics.estimatedGrossMargin !== null && economics.estimatedMarginPct !== null
                    ? `S/ ${economics.estimatedGrossMargin.toLocaleString("es-PE", { minimumFractionDigits: 2 })} (${economics.estimatedMarginPct.toFixed(1)}%)`
                    : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                <p className="text-xs text-muted-foreground">Contribución neta</p>
                <p className={cn(
                  "mt-1 font-bold tabular-nums",
                  economics.netMarginPct !== null && economics.netMarginPct < 0
                    ? "text-red-600 dark:text-red-400"
                    : economics.netMarginPct !== null && economics.netMarginPct < 10
                      ? "text-[#C2410C] dark:text-[#FDBA74]"
                      : "text-emerald-700 dark:text-emerald-400",
                )}>
                  {economics.netContribution !== null && economics.netMarginPct !== null
                    ? `S/ ${economics.netContribution.toLocaleString("es-PE", { minimumFractionDigits: 2 })} (${economics.netMarginPct.toFixed(1)}%)`
                    : "—"}
                </p>
              </div>
            </div>
            {economics.warnings.length > 0 && (
              <div
                role="status"
                className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200 space-y-1"
              >
                {economics.warnings.map((w, idx) => (
                  <p key={idx} className="flex items-start gap-2">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}
          </ClarityFormSection>
        </motion.div>
      )}

      {/* Footer Actions */}
      <motion.div variants={itemVariants}>
        <ClarityFormFooter
          note={items.length === 0 ? "Agrega al menos un producto para crear la cotización." : `${totals.total_items} unidad(es) en la propuesta.`}
        >
          <Button type="button" variant="outline" onClick={onCancel || onSuccess} className="rounded-xl px-5">
            Cancelar
          </Button>
          <Button type="submit" disabled={loading || items.length === 0} className="rounded-xl px-6">
            {loading ? (
              <>
                <span className="animate-spin mr-2">⟳</span> Procesando...
              </>
            ) : (
              <>
                <Check className="h-4 w-4 mr-1.5" /> Crear Cotización
              </>
            )}
          </Button>
        </ClarityFormFooter>
      </motion.div>
    </motion.form>
  )
}
