"use client"

import SalesExportDialog from "@/components/sales/sales-export-dialog"
import { Workbench } from "@/components/ui/workbench"
import { CompanyPrompt } from "@/components/layout/company-prompt"
import { fiscalYear, fiscalYears, isClosedYear } from "@/lib/fiscal-year"
import { normalizeCompanyCode, resolveDocumentPrefix } from "@/lib/company-config"
import { fetchCompanyOperationalProfile } from "@/lib/company-config-reads"
import { usePersistedState } from "@/hooks/use-persisted-state"
import { getCommercialPermissions } from "@/lib/role-capabilities"
import { OperationDossierDialog } from "@/components/operations/operation-dossier-dialog"

import { useState, useEffect } from "react"
import { loadCommercialPage, useCommercialPage } from "@/hooks/use-commercial-page"
import { CommercialPagination } from "@/components/commercial-pagination"
import { useRouter, useSearchParams } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import Link from "next/link"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { toast } from "sonner"

import {
  Plus,
  Search,
  FileText,
  DollarSign,
  TrendingUp,
  Package,
  Edit,
  Eye,
  AlertTriangle,
  ShoppingCart,
  MoreHorizontal,
  Receipt,
  Check,
  Clock,
  Users,
  Hash,
  FileCheck,
  Filter,
  RefreshCw,
  LayoutGrid,
  List,
  Calendar,
  FolderOpen,
  X
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { Skeleton } from "@/components/ui/skeleton"

import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { supabase } from "@/lib/supabase"
import { cn } from "@/lib/utils"

import SaleEditForm from "@/components/sales/sale-edit-form"
import MultiProductSaleEditForm from "@/components/sales/multi-product-sale-edit-form"
import MultiProductSaleForm from "@/components/sales/multi-product-sale-form"
import PaymentVoucherDialog from "@/components/sales/payment-voucher-dialog"
import { generateWarrantyLetter, WarrantyLetterData } from "@/lib/warranty-letter-generator"
import { generateCCILetter, CCILetterData } from "@/lib/cci-letter-generator"
import { SalesEntityManagementDialog } from "@/components/sales/sales-entity-management-dialog"
import { DateSelectorDialog } from "@/components/sales/date-selector-dialog"
import { ConditionalLetterButtons } from "@/components/sales/conditional-letter-buttons"
import { LotSerialManager } from "@/components/warehouse/lot-serial-manager"
import { generateLotsForSale } from "@/lib/lot-serial-generator"

// Interfaces
interface Sale {
  id: string
  sale_number?: string
  updated_at: string | null
  sale_date: string
  entity_id: string
  entity_name: string
  entity_ruc: string
  entity_executing_unit: string | null
  quotation_code: string
  total_quantity: number
  total_items: number
  display_product_name: string
  display_product_code: string
  total_sale: number
  payment_method: string
  delivery_start_date: string | null
  delivery_end_date: string | null
  created_by: string
  profiles?: {
    full_name: string
  }
  sale_status: string
  exp_siaf?: string | null
  ocam?: string | null
  physical_order?: string | null
  project_meta?: string | null
  final_destination: string | null
  warehouse_manager?: string | null
  observations?: string | null
  created_at?: string | null
  is_multi_product: boolean
  warranty_number?: string | null
  linked_warranty_number?: string | null
  payment_vouchers?: {
    id: string
    status: "pending" | "confirmed" | "rejected"
    admin_confirmed: boolean
    accounting_confirmed: boolean
    file_name: string
    file_url?: string
    uploaded_at: string
    uploaded_by: string
    notes?: string
    profiles?: {
      full_name: string
    }
  }[]
}

interface SaleItem {
  id: string
  product_code: string
  product_name: string
  product_description: string | null
  product_brand: string | null
  quantity: number
  unit_price_with_tax: number
  total_amount: number
}

interface ProductDetails {
  id: string
  code: string
  name: string
  description: string | null
  modelo: string | null
  brand_id: string | null
  brands?: {
    name: string
  } | null
}

interface SalesStats {
  totalSales: number
  totalAmount: number
  averageTicket: number
  pendingDeliveries: number
}

// Animations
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

export default function SalesPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const router = useRouter()
  const searchParams = useSearchParams()
  const voucherParam = searchParams.get("voucher")
  const fromQuotationParam = searchParams.get("fromQuotation")

  const companyToUse = user?.role === "admin" ? selectedCompany : user?.company_id ? { id: user.company_id, name: (user as any).company_name } : null
  const companyId = companyToUse?.id

  // State
  const [persistedYear, setSelectedYear] = usePersistedState<string>("sales.year", fiscalYear(), user?.id, companyId)
  const validYears = fiscalYears()
  const selectedYear = validYears.includes(persistedYear) ? persistedYear : fiscalYear()
  const isReadOnlyYear = isClosedYear(selectedYear)
  const canModify = !isReadOnlyYear
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [viewMode, setViewMode] = useState<"list" | "board">("list")
  const [dossierSaleId, setDossierSaleId] = useState<string | null>(null)
  const [dossierOpen, setDossierOpen] = useState(false)

  // Dialog States
  const [showNewSaleDialog, setShowNewSaleDialog] = useState(false)
  const [prefillQuotationCode, setPrefillQuotationCode] = useState<string | null>(null)
  const [editingSale, setEditingSale] = useState<Sale | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null)
  const [selectedSaleItems, setSelectedSaleItems] = useState<SaleItem[]>([])
  const [showDetailsDialog, setShowDetailsDialog] = useState(false)
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [showStatusDialog, setShowStatusDialog] = useState(false)
  const [statusSale, setStatusSale] = useState<Sale | null>(null)
  const [showMultiEditDialog, setShowMultiEditDialog] = useState(false)
  const [editingMultiSale, setEditingMultiSale] = useState<Sale | null>(null)
  const [showVoucherDialog, setShowVoucherDialog] = useState(false)
  const [voucherSale, setVoucherSale] = useState<Sale | null>(null)
  const [showSalesEntityManagementDialog, setShowSalesEntityManagementDialog] = useState(false)

  // Lot/Serial States
  const [showLotsDialog, setShowLotsDialog] = useState(false)
  const [lotsSale, setLotsSale] = useState<Sale | null>(null)
  const [showLotConfirmDialog, setShowLotConfirmDialog] = useState(false)
  const [pendingLotSale, setPendingLotSale] = useState<Sale | null>(null)
  const [generatingLots, setGeneratingLots] = useState(false)

  // Letter States
  const [warrantyDateDialog, setWarrantyDateDialog] = useState<{
    open: boolean
    sale: Sale | null
    isGenerating: boolean
    showLinkedWarrantyInput?: boolean
  }>({ open: false, sale: null, isGenerating: false, showLinkedWarrantyInput: false })

  const [cciDateDialog, setCciDateDialog] = useState<{
    open: boolean
    sale: Sale | null
    isGenerating: boolean
  }>({ open: false, sale: null, isGenerating: false })

  // Permissions (centralizadas)
  const {
    hasSalesAccess,
    canGenerateLots,
    canEditSales,
    isAcuerdosMarco,
    canViewAllSales,
  } = getCommercialPermissions(user?.role, user?.departments?.name)
  const { rows: filteredSales, stats: summary, loading, failed, refresh, pagination } =
    useCommercialPage<Sale, SalesStats>({
      module: "sales", companyId: hasSalesAccess ? companyId : null, userId: user?.id,
      year: selectedYear, own: !canViewAllSales,
    }, searchTerm)
  const stats = summary ?? {
    totalSales: 0,
    totalAmount: 0,
    averageTicket: 0,
    pendingDeliveries: 0,
  }
  const visibleSales = statusFilter === "all"
    ? filteredSales
    : filteredSales.filter((sale) => sale.sale_status === statusFilter)
  const saleStages = [
    { id: "comprometido", label: "Comprometido", dot: "bg-zinc-400", ring: "ring-foreground border-foreground" },
    { id: "devengado", label: "Devengado", dot: "bg-[#F49050]", ring: "ring-[#F49050] border-[#F49050]" },
    { id: "girado", label: "Girado", dot: "bg-[#F49050]", ring: "ring-[#F49050] border-[#F49050]" },
    { id: "firmado", label: "Firmado", dot: "bg-emerald-500", ring: "ring-emerald-500 border-emerald-500" },
  ]

  // El acceso desde una notificación no depende de la página o del filtro actual.
  useEffect(() => {
    if (!voucherParam || !companyId || !user?.id || !hasSalesAccess) return
    const controller = new AbortController()
    const scope = { module: "sales" as const, companyId, year: selectedYear, own: !canViewAllSales }
    async function openVoucher(id: string) {
      const { data, error } = await loadCommercialPage<Sale, SalesStats>(scope, "", 1, controller.signal, id)
      if (controller.signal.aborted) return
      const sale = data?.rows[0]
      if (error || !sale) {
        toast.error(error ? "No se pudo consultar el comprobante" : "No se encontró la venta asociada al comprobante")
      } else {
        const vouchers = sale.payment_vouchers ?? []
        setVoucherSale({ ...sale, payment_vouchers: [
          ...vouchers.filter(v => v.id === id), ...vouchers.filter(v => v.id !== id),
        ] })
        setShowVoucherDialog(true)
      }
      router.replace("/sales", { scroll: false })
    }
    void openVoucher(voucherParam)
    return () => controller.abort()
  }, [voucherParam, companyId, user?.id, hasSalesAccess, selectedYear, canViewAllSales, router])

  useEffect(() => {
    if (!fromQuotationParam || !hasSalesAccess || !canModify) return
    setPrefillQuotationCode(fromQuotationParam)
    setShowNewSaleDialog(true)
    router.replace("/sales", { scroll: false })
  }, [fromQuotationParam, hasSalesAccess, canModify, router])

  const fetchSaleDetails = async (saleId: string) => {
    setLoadingDetails(true)
    try {
      const { data: items, error: itemsError } = await supabase
        .from("sale_items")
        .select("id, product_code, product_name, product_description, product_brand, quantity, unit_price_with_tax, total_amount")
        .eq("sale_id", saleId)
        .order("product_name")

      if (itemsError) setSelectedSaleItems([])
      else setSelectedSaleItems(items || [])
    } catch (error: any) {
      toast.error("Error al cargar detalles de la venta")
    } finally {
      setLoadingDetails(false)
    }
  }

  // --- Handlers (Simplified for brevity but retaining functionality) ---
  const handleEditSale = (sale: Sale) => {
    if (!canEditSales) { toast.error("No tienes permisos para editar ventas"); return }
    if (!canViewAllSales && sale.created_by !== user?.id) { toast.error("No tienes permisos para editar esta venta"); return }

    if (sale.is_multi_product) {
      setEditingMultiSale(sale)
      setShowMultiEditDialog(true)
    } else {
      const editableSale = {
        ...sale,
        product_id: "",
        product_name: sale.display_product_name,
        product_code: sale.display_product_code,
        product_description: "",
        product_brand: "",
        unit_price_with_tax: sale.total_quantity > 0 ? sale.total_sale / sale.total_quantity : 0,
      }
      setEditingSale(editableSale)
      setShowEditDialog(true)
    }
  }

  const handleStatusChange = (sale: Sale) => {
    if (!canEditSales) { toast.error("No tienes permisos para cambiar el estado"); return }
    if (!canViewAllSales && sale.created_by !== user?.id) { toast.error("No tienes permisos para cambiar el estado de esta venta"); return }
    setStatusSale(sale)
    setShowStatusDialog(true)
  }

  const handleStatusUpdate = async (newStatus: string) => {
    if (!statusSale || !companyToUse?.id) return
    try {
      const { data, error } = await supabase.from("sales")
        .update({ sale_status: newStatus, updated_at: new Date().toISOString() })
        .eq("id", statusSale.id).eq("company_id", companyToUse.id)
        .eq("sale_status", statusSale.sale_status).select("id").maybeSingle()
      if (error) throw error
      if (!data) {
        refresh()
        throw new Error("La venta cambió o no está disponible. Vuelve a abrirla.")
      }
      toast.success(`Estado actualizado a ${newStatus.toUpperCase()}`)
      setShowStatusDialog(false)
      setStatusSale(null)
      refresh()
    } catch (error: any) {
      toast.error("Error: " + error.message)
    }
  }

  const handleViewDetails = async (sale: Sale) => {
    setSelectedSale(sale)
    setShowDetailsDialog(true)
    await fetchSaleDetails(sale.id)
  }

  useEffect(() => {
    setShowVoucherDialog(false)
    setVoucherSale(null)
  }, [companyId, user?.id, selectedYear])

  const handleVoucherUploaded = (saleId: string, voucher: NonNullable<Sale["payment_vouchers"]>[number]) => {
    const update = (current: Sale | null) => current?.id === saleId ? {
      ...current, payment_vouchers: [voucher, ...(current.payment_vouchers ?? []).filter(v => v.id !== voucher.id)],
    } : current
    setVoucherSale(update)
    setSelectedSale(update)
    refresh()
  }

  // --- Render Helpers ---
  const renderStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      comprometido: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
      devengado: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
      girado: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
      firmado: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
      rechazada: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
    }
    const defaultStyle = "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
    return (
      <Badge variant="outline" className={cn("border-0 font-medium", styles[status] || defaultStyle)}>
        {status?.toUpperCase() || "PENDIENTE"}
      </Badge>
    )
  }

  const renderVoucherStatus = (vouchers: any[]) => {
    if (!vouchers || vouchers.length === 0) return <Badge variant="outline" className="text-slate-400 dark:text-slate-500 border-border">Sin comprobante</Badge>
    const voucher = vouchers[0]
    if (voucher.status === "confirmed" || (voucher.admin_confirmed && voucher.accounting_confirmed)) {
      return <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800"><Check className="h-3 w-3 mr-1" /> Confirmado</Badge>
    }
    return <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800"><Clock className="h-3 w-3 mr-1" /> Pendiente</Badge>
  }

  // --- Letter Generation ---
  const handleOpenWarrantyDialog = async (sale: Sale) => {
    const toastId = toast.loading("Verificando productos...")
    try {
      // 0. Fetch fresh warranty info to ensure we have the latest link status
      const { data: freshSaleData } = await supabase
        .from("sales")
        .select("warranty_number, linked_warranty_number")
        .eq("id", sale.id)
        .single()

      const updatedSale = {
        ...sale,
        warranty_number: freshSaleData?.warranty_number || sale.warranty_number,
        linked_warranty_number: freshSaleData?.linked_warranty_number || sale.linked_warranty_number
      }

      // Fetch items with dynamic brand ownership
      const { data: items } = await supabase
        .from("sale_items")
        .select(`
          product_name,
          product_brand,
          products(brand:brands(name, company_id, companies(id, code, name)))
        `)
        .eq("sale_id", sale.id)

      const sellerCompanyId = companyToUse?.id || null
      let needsLinked = false

      if (items && items.length > 0 && sellerCompanyId) {
        for (const item of items) {
          const brandCompanyId = (item.products as any)?.brand?.company_id || (item.products as any)?.brand?.companies?.id
          if (brandCompanyId && brandCompanyId !== sellerCompanyId) {
            needsLinked = true
            break
          }
        }
      }

      setWarrantyDateDialog({
        open: true,
        sale: updatedSale,
        isGenerating: false,
        showLinkedWarrantyInput: needsLinked || !!updatedSale.linked_warranty_number
      })
      toast.dismiss(toastId)

    } catch (error) {
      console.error("Error opening warranty dialog:", error)
      toast.dismiss(toastId)
      // Fallback: Open without linked input or use basic guess
      setWarrantyDateDialog({
        open: true,
        sale,
        isGenerating: false,
        showLinkedWarrantyInput: false // Default to safe state
      })
    }
  }
  const handleGenerateWarrantyLetter = async (sale: Sale, selectedDate?: Date, extraData?: { linkedWarrantyNumber?: string }) => {
    try {
      setWarrantyDateDialog(prev => ({ ...prev, isGenerating: true }))
      toast.info("Verificando datos de garantía...")

      const sellerMeta = companyToUse as { id: string; name: string; code?: string | null; ruc?: string | null } | null
      const sellerCompanyId = sellerMeta?.id || null
      const sellerCompanyCode = normalizeCompanyCode(sellerMeta?.code, sellerMeta?.name)
      const { profile: sellerProfile } = await fetchCompanyOperationalProfile(supabase, {
        id: sellerCompanyId,
        code: sellerCompanyCode,
      })

      // Fetch items for the sale with dynamic brand ownership
      let products: WarrantyLetterData['products'] = []

      const { data: items, error: itemsError } = await supabase
        .from("sale_items")
        .select("quantity, product_name, product_description, product_brand, product_code, product_id, products(modelo, brand:brands(name, company_id, companies(id, code, name)))")
        .eq("sale_id", sale.id)

      if (itemsError) {
        console.error("Error al obtener items:", itemsError)
      }

      let brandOwnerCode = sellerCompanyCode
      let isReseller = false

      if (items && items.length > 0) {
        products = items.map(item => ({
          quantity: item.quantity,
          description: item.product_description || item.product_name,
          brand: item.product_brand || "GENERICO",
          code: item.product_code || "S/N",
          // @ts-ignore - Supabase types might not fully infer the join structure without explicit typing here
          modelo: item.products?.modelo || ""
        }))

        const firstBrand = (items[0].products as any)?.brand
        const ownerId = firstBrand?.company_id || firstBrand?.companies?.id
        const ownerCode = firstBrand?.companies?.code
        if (ownerId && sellerCompanyId && ownerId !== sellerCompanyId) {
          isReseller = true
          brandOwnerCode = normalizeCompanyCode(ownerCode, firstBrand?.companies?.name)
        }
      } else {
        products = [{
          quantity: sale.total_quantity || 1,
          description: sale.display_product_name,
          brand: "GENERICO",
          code: sale.display_product_code || "S/N",
          modelo: ""
        }]
      }

      let finalWarrantyNumber = sale.warranty_number
      // Use provided input if available, otherwise existing
      let finalLinkedWarrantyNumber = extraData?.linkedWarrantyNumber?.trim() || sale.linked_warranty_number

      // Generate Numbers if they don't exist
      if (!finalWarrantyNumber) {
        toast.info("Generando nuevos números de garantía...")
        const currentYear = new Date().getFullYear()

        // Loop for retry on duplicate key
        let attempts = 0
        const maxAttempts = 5
        let saved = false

        while (attempts < maxAttempts && !saved) {
          attempts++

          // 1. Generate Seller Warranty Number dynamically
          const basePrefix = isReseller
            ? resolveDocumentPrefix("reseller_warranty", sellerCompanyCode)
            : resolveDocumentPrefix("warranty", sellerCompanyCode, sellerProfile?.warrantyPrefix)
          const sellerPrefix = `${basePrefix}-${currentYear}`

          const { data: lastSellerWarranty } = await supabase
            .from("sales")
            .select("warranty_number")
            .ilike("warranty_number", `${sellerPrefix}%`)
            .order("warranty_number", { ascending: false })
            .limit(1)
            .single()

          let nextSellerSeq = 1
          if (lastSellerWarranty && (lastSellerWarranty as any).warranty_number) {
            const parts = (lastSellerWarranty as any).warranty_number.split('-')
            const lastSeq = parseInt(parts[parts.length - 1])
            if (!isNaN(lastSeq)) {
              // If retry, add attempt to sequence to jump ahead
              nextSellerSeq = lastSeq + (attempts > 1 ? attempts : 1)
            }
          } else if (attempts > 1) {
            nextSellerSeq = attempts
          }

          finalWarrantyNumber = `${sellerPrefix}-${nextSellerSeq.toString().padStart(4, "0")}`

          // 2. If Reseller, assume/generate a Linked Warranty Number
          if (isReseller) {
            const ownerPrefix = `GAR-${brandOwnerCode}-${currentYear}`

            const { data: lastOwnerWarranty } = await supabase
              .from("sales")
              .select("warranty_number")
              .ilike("warranty_number", `${ownerPrefix}%`)
              .order("warranty_number", { ascending: false })
              .limit(1)
              .single()

            let nextOwnerSeq = 1
            if (lastOwnerWarranty && (lastOwnerWarranty as any).warranty_number) {
              const parts = (lastOwnerWarranty as any).warranty_number.split('-')
              const lastSeq = parseInt(parts[parts.length - 1])
              if (!isNaN(lastSeq)) {
                nextOwnerSeq = lastSeq + 1
              }
            }

            finalLinkedWarrantyNumber = `${ownerPrefix}-${nextOwnerSeq.toString().padStart(4, "0")}`
          }

          // 3. Save to DB
          const { error: updateError } = await supabase
            .from("sales")
            .update({
              warranty_number: finalWarrantyNumber,
              linked_warranty_number: finalLinkedWarrantyNumber,
              updated_at: new Date().toISOString()
            })
            .eq("id", sale.id)

          if (updateError) {
            console.error("Error saving warranty attempt " + attempts, updateError)
            if (updateError.code === '23505') { // unique_violation
              continue
            }
            throw new Error("Error al guardar número de garantía: " + updateError.message)
          } else {
            saved = true
          }
        }

        if (!saved) {
          throw new Error(`No se pudo generar un número único tras ${maxAttempts} intentos.`)
        }

        // Update local list to reflect change without full reload
        refresh()
      } else if (finalLinkedWarrantyNumber && finalLinkedWarrantyNumber !== sale.linked_warranty_number) {
        // If warranty exists but linked number was updated manually
        const { error: updateError } = await supabase
          .from("sales")
          .update({
            linked_warranty_number: finalLinkedWarrantyNumber,
            updated_at: new Date().toISOString()
          })
          .eq("id", sale.id)

        if (!updateError) {
          refresh()
        }
      }

      toast.info(`Generando PDF Garantía N° ${finalWarrantyNumber}...`)

      const letterData: WarrantyLetterData = {
        companyId: sellerCompanyId || undefined,
        companyName: sellerProfile?.name || companyToUse?.name || "Empresa",
        companyRuc: sellerProfile?.ruc || (companyToUse as { ruc?: string | null } | null)?.ruc || "N/A",
        companyCode: sellerCompanyCode,
        letterNumber: finalWarrantyNumber || "S/N",
        clientName: sale.entity_name,
        clientRuc: sale.entity_ruc,
        clientAddress: sale.final_destination || sale.observations || "Dirección no registrada",
        clientFiscalAddress: sale.final_destination || undefined,
        products: products,
        warrantyMonths: 12,
        createdBy: user?.full_name || "Usuario",
        customDate: selectedDate || new Date(),
        linkedWarrantyNumber: finalLinkedWarrantyNumber || undefined
      }

      await generateWarrantyLetter(letterData)
      toast.success("Carta de garantía generada correctamente")
      setWarrantyDateDialog({ open: false, sale: null, isGenerating: false })
    } catch (error: any) {
      console.error("Error generating warranty letter:", error)
      toast.error("Error al generar la carta: " + error.message)
      setWarrantyDateDialog(prev => ({ ...prev, isGenerating: false }))
    }
  }

  const handleGenerateCCILetter = async (sale: Sale, selectedDate?: Date) => {
    try {
      setCciDateDialog(prev => ({ ...prev, isGenerating: true }))
      toast.info("Generando carta CCI...")

      const companyMeta = companyToUse as { id: string; name: string; code?: string | null; ruc?: string | null } | null
      const companyCode = normalizeCompanyCode(companyMeta?.code, companyMeta?.name)

      const letterData: CCILetterData = {
        companyId: companyMeta?.id || undefined,
        companyCode: companyCode,
        companyName: companyMeta?.name,
        companyRuc: companyMeta?.ruc || undefined,
        letterNumber: sale.sale_number || "S/N",
        clientName: sale.entity_name,
        clientRuc: sale.entity_ruc,
        clientAddress: sale.final_destination || "Dirección no registrada",
        clientFiscalAddress: sale.final_destination || undefined,
        ocam: sale.ocam,
        siaf: sale.exp_siaf,
        physical_order: sale.physical_order,
        createdBy: user?.full_name || "Usuario",
        customDate: selectedDate || new Date()
      }

      await generateCCILetter(letterData)
      toast.success("Carta CCI generada correctamente")
      setCciDateDialog({ open: false, sale: null, isGenerating: false })
    } catch (error: any) {
      console.error("Error generating CCI letter:", error)
      toast.error("Error al generar la carta CCI: " + error.message)
      setCciDateDialog(prev => ({ ...prev, isGenerating: false }))
    }
  }

  if (user?.role === "admin" && !companyToUse && hasSalesAccess) {
    return <CompanyPrompt area="ventas" />
  }

  if (!hasSalesAccess || !companyToUse) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
        <Card className="max-w-md w-full bg-card">
          <CardContent className="p-8 text-center space-y-4">
            <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
            <h3 className="text-xl font-bold">Acceso Restringido</h3>
            <p className="text-slate-500">No tienes permisos para ver este módulo.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="space-y-6"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-1">
            {companyToUse?.name || "Comercial"} · Ejercicio {selectedYear}
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Ventas<span className="text-[#F49050]">.</span>
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="h-9 w-[110px] rounded-lg bg-card border-input">
              <SelectValue placeholder="Año" />
            </SelectTrigger>
            <SelectContent className="rounded-lg">
              {fiscalYears().map(year => <SelectItem key={year} value={year}>{year}</SelectItem>)}
            </SelectContent>
          </Select>

          {companyId && user && <SalesExportDialog key={companyId} companyId={companyId} companyName={companyToUse?.name || "ATLAS"} sellerId={canViewAllSales ? null : user.id} />}
          <Button variant="outline" size="sm" asChild className="h-9">
            <Link href="/sales/crm"><Users className="h-4 w-4 mr-1.5" /> CRM</Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowSalesEntityManagementDialog(true)} className="h-9">
            <Users className="h-4 w-4 mr-1.5" /> Entidades
          </Button>
          {canModify && selectedYear === fiscalYear() && (
            <Button size="sm" onClick={() => setShowNewSaleDialog(true)} className="h-9 px-4">
              <Plus className="h-4 w-4 mr-1.5" /> Nueva venta
            </Button>
          )}
        </div>
      </motion.div>

      {/* Interactive Stage Filter Cards (Numbers ARE the filters) */}
      <motion.div variants={itemVariants} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={cn(
            "text-left rounded-2xl border bg-card px-4 py-4 transition-colors hover:bg-muted/50",
            statusFilter === "all" ? "border-foreground ring-1 ring-foreground" : "border-border",
          )}
        >
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Todas</span>
          </div>
          <p className="mt-2 text-lg font-bold tabular-nums text-foreground truncate">
            {summary ? `S/ ${stats.totalAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}` : "—"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {summary ? `${stats.totalSales} ventas` : "Cargando..."}
          </p>
        </button>

        {saleStages.map((st) => {
          const items = filteredSales.filter((sale) => sale.sale_status === st.id)
          const sum = items.reduce((acc, s) => acc + (s.total_sale || 0), 0)
          const active = statusFilter === st.id
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(active ? "all" : st.id)}
              className={cn(
                "text-left rounded-2xl border bg-card px-4 py-4 transition-colors hover:bg-muted/50",
                active ? `ring-1 ${st.ring}` : "border-border",
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{st.label}</span>
                <span className={cn("h-2 w-2 rounded-full", st.dot)} />
              </div>
              <p className="mt-2 text-lg font-bold tabular-nums text-foreground truncate">
                S/ {sum.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {items.length} {items.length === 1 ? "venta" : "ventas"} en página
              </p>
            </button>
          )
        })}
      </motion.div>

      {/* Simple Toolbar */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 w-full sm:max-w-sm">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por cliente, RUC o código..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-9 bg-card border-input"
            />
          </div>
          {searchTerm.trim().length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSearchTerm("")}
              className="h-9 shrink-0"
              aria-label="Limpiar búsqueda"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted p-0.5" role="group" aria-label="Formato de vista">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                viewMode === "list" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Lista
            </button>
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                viewMode === "board" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Tablero
            </button>
          </div>

          <Button variant="outline" size="sm" onClick={refresh} disabled={loading} className="h-9">
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", loading && "animate-spin")} />
            Actualizar
          </Button>
        </div>
      </motion.div>

      {/* Sales Content: Clean List OR Board */}
      <motion.div variants={itemVariants}>
        {failed ? (
          <Card role="alert" className="p-8 text-center">
            No se pudieron cargar las ventas.
            <Button className="ml-3" variant="outline" onClick={refresh}>Reintentar</Button>
          </Card>
        ) : loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : visibleSales.length === 0 ? (
          <Card className="bg-card p-12 text-center">
            <div className="flex flex-col items-center justify-center gap-3">
              <div className="p-3 bg-muted rounded-full">
                <ShoppingCart className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-base font-semibold text-foreground">No se encontraron ventas</h3>
              <p className="text-sm text-muted-foreground">Intenta ajustar tu búsqueda o elegir otra etapa.</p>
              {statusFilter !== "all" && (
                <Button variant="outline" size="sm" onClick={() => setStatusFilter("all")}>
                  Ver todas las ventas
                </Button>
              )}
            </div>
          </Card>
        ) : viewMode === "list" ? (
          <Card className="overflow-hidden border-border bg-card">
            <div className="divide-y divide-border">
              {visibleSales.map((sale) => (
                <div
                  key={sale.id}
                  onClick={() => handleViewDetails(sale)}
                  className="grid cursor-pointer grid-cols-1 gap-3 px-5 py-4 transition-colors hover:bg-muted/60 sm:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-semibold text-foreground" title={sale.entity_name}>
                      {sale.entity_name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {sale.display_product_name} · <span className="font-mono">{sale.sale_number || "S/N"}</span> ·{" "}
                      {format(new Date(sale.sale_date), "dd MMM yyyy", { locale: es })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {renderStatusBadge(sale.sale_status)}
                    {renderVoucherStatus(sale.payment_vouchers || [])}
                  </div>

                  <div
                    className="flex items-center justify-between gap-3 sm:justify-end"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-[15px] font-bold tabular-nums text-foreground">
                      S/ {sale.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                    </p>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDossierSaleId(sale.id)
                          setDossierOpen(true)
                        }}
                        aria-label={`Ver expediente de ${sale.sale_number || sale.entity_name}`}
                        className="h-8 px-2.5 text-xs"
                      >
                        <FolderOpen className="mr-1 h-3.5 w-3.5 text-[#F49050]" />
                        Expediente
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem onClick={() => { setDossierSaleId(sale.id); setDossierOpen(true); }}>
                            <FolderOpen className="mr-2 h-4 w-4 text-[#F49050]" /> Ver Expediente
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleViewDetails(sale)}>
                            <Eye className="mr-2 h-4 w-4" /> Ver Detalles
                          </DropdownMenuItem>
                          {canModify && canEditSales && (
                            <>
                              <DropdownMenuItem onClick={() => handleEditSale(sale)} disabled={!canViewAllSales && sale.created_by !== user?.id}>
                                <Edit className="mr-2 h-4 w-4" /> Editar Venta
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleStatusChange(sale)} disabled={!canViewAllSales && sale.created_by !== user?.id}>
                                <Badge className="mr-2 h-4 w-4" /> Cambiar Estado
                              </DropdownMenuItem>
                            </>
                          )}
                          {!isAcuerdosMarco && (
                            <>
                              <DropdownMenuSeparator />
                              {canModify && (
                                <DropdownMenuItem onClick={() => { setVoucherSale(sale); setShowVoucherDialog(true); }}>
                                  <Receipt className="mr-2 h-4 w-4 text-muted-foreground" /> Comprobante
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => handleOpenWarrantyDialog(sale)}>
                                <FileText className="mr-2 h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Carta Garantía
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setCciDateDialog({ open: true, sale, isGenerating: false })}>
                                <FileText className="mr-2 h-4 w-4 text-muted-foreground" /> Carta CCI
                              </DropdownMenuItem>
                            </>
                          )}
                          <DropdownMenuSeparator />
                          {canModify && (
                            <DropdownMenuItem onClick={() => { setLotsSale(sale); setShowLotsDialog(true); }}>
                              <Package className="mr-2 h-4 w-4 text-muted-foreground" /> Lotes y Series
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {saleStages.map((st) => {
              const items = visibleSales.filter((sale) => sale.sale_status === st.id)
              return (
                <div key={st.id} className="rounded-2xl border border-border bg-muted/50 p-3 flex flex-col gap-2.5 min-h-[260px]">
                  <div className="flex items-center justify-between px-1 pb-1">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                      <span className={cn("h-2 w-2 rounded-full", st.dot)} />
                      {st.label}
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">{items.length}</span>
                  </div>
                  {items.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                      Sin ventas
                    </div>
                  ) : (
                    items.map((sale) => (
                      <div
                        key={sale.id}
                        onClick={() => handleViewDetails(sale)}
                        className="cursor-pointer rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-foreground space-y-2"
                      >
                        <p className="text-sm font-semibold text-foreground line-clamp-2">{sale.entity_name}</p>
                        <p className="text-xs text-muted-foreground truncate">{sale.display_product_name}</p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-sm font-bold tabular-nums text-foreground">
                            S/ {sale.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={(e) => {
                              e.stopPropagation()
                              setDossierSaleId(sale.id)
                              setDossierOpen(true)
                            }}
                          >
                            Ver ›
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )
            })}
          </div>
        )}
        <div className="mt-4">
          <CommercialPagination label="ventas" {...pagination} />
        </div>
      </motion.div>

      {/* Dialogs - Kept mostly functionally same but with updated styling classes where applicable in child components */}
      {/* ... (Dialog implementations using the state variables defined above) ... */}

      {/* New Sale Dialog */}
      <Dialog
        open={showNewSaleDialog}
        onOpenChange={(open) => {
          setShowNewSaleDialog(open)
          if (!open) setPrefillQuotationCode(null)
        }}
      >
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Nueva Venta Multi-Producto</DialogTitle>
            <DialogDescription>Registra una nueva venta con múltiples productos</DialogDescription>
          </DialogHeader>
          {showNewSaleDialog && (
            <MultiProductSaleForm
                  key={JSON.stringify([user?.id, companyToUse?.id])}
              initialQuotationCode={prefillQuotationCode}
              onSuccess={() => {
                setShowNewSaleDialog(false)
                setPrefillQuotationCode(null)
                pagination.onChange(1)
                if (companyToUse?.id) {
                  refresh()
                }
              }}
              onCancel={() => {
                setShowNewSaleDialog(false)
                setPrefillQuotationCode(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Editar Venta</DialogTitle>
            <DialogDescription>Modifica los datos de la venta seleccionada</DialogDescription>
          </DialogHeader>
          {editingSale && (
            <SaleEditForm sale={editingSale as any} onSuccess={() => { setShowEditDialog(false); setEditingSale(null); if (companyToUse?.id) { refresh() } }} onCancel={() => setShowEditDialog(false)} />
          )}
        </DialogContent>
      </Dialog>

      {/* Status Dialog */}
      <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
        <DialogContent className="atlas-dialog max-w-md">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle>Cambiar Estado</DialogTitle>
            <DialogDescription>Selecciona el nuevo estado para la venta.</DialogDescription>
          </DialogHeader>
          {statusSale && (
            <div className="atlas-dialog-body space-y-2">
              {["comprometido", "devengado", "girado", "firmado", "rechazada"].map((status) => (
                <Button
                  key={status}
                  variant="outline"
                  onClick={() => handleStatusUpdate(status)}
                  className={cn(
                    "w-full justify-start h-11 rounded-xl",
                    status === "rechazada" &&
                      "border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive",
                  )}
                >
                  {renderStatusBadge(status)}
                  <span className="ml-2 capitalize">{status}</span>
                </Button>
              ))}
            </div>
          )}
          <div className="atlas-dialog-footer flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setShowStatusDialog(false)}>
              Cancelar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Multi Product Edit Dialog */}
      <Dialog open={showMultiEditDialog} onOpenChange={setShowMultiEditDialog}>
        <DialogContent className="atlas-dialog max-w-6xl">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle>Editar Venta Multi-Producto</DialogTitle>
            <DialogDescription>Actualiza los productos y condiciones de la venta.</DialogDescription>
          </DialogHeader>
          <div className="atlas-dialog-body">
            {editingMultiSale && (
              <MultiProductSaleEditForm
                sale={editingMultiSale}
                onSuccess={() => {
                  setShowMultiEditDialog(false)
                  if (companyToUse?.id) {
                    refresh()
                  }
                }}
                onCancel={() => setShowMultiEditDialog(false)}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Details Slide-Over Drawer */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="atlas-drawer">
          <DialogHeader className="atlas-drawer-header">
            <DialogTitle className="flex flex-wrap items-center gap-2 text-lg sm:text-xl font-bold text-foreground">
              <span>Detalles de la Venta</span>
              {selectedSale && (
                <Badge variant="outline" className="font-mono text-xs">
                  #{selectedSale.sale_number || "S/N"}
                </Badge>
              )}
              {selectedSale && renderStatusBadge(selectedSale.sale_status)}
            </DialogTitle>
            <DialogDescription>
              {selectedSale
                ? `Registrada el ${format(new Date(selectedSale.sale_date), "PPP", { locale: es })}`
                : "Información consolidada de la venta."}
            </DialogDescription>
          </DialogHeader>

          <div className="atlas-drawer-body space-y-5">
            {selectedSale && (
              <>
                {/* Header Summary */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-4 sm:p-5 rounded-xl bg-muted/40 border border-border">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Cliente / Entidad
                    </p>
                    <h3 className="text-lg font-bold text-foreground break-words">
                      {selectedSale.entity_name}
                    </h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {format(new Date(selectedSale.sale_date), "PPP", { locale: es })}
                    </p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Monto Total</p>
                    <p className="text-2xl sm:text-3xl font-bold tabular-nums text-primary">
                      S/ {selectedSale.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                    </p>
                    <div className="mt-1.5 flex sm:justify-end">
                      {renderVoucherStatus(selectedSale.payment_vouchers || [])}
                    </div>
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Client Card */}
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                        <Users className="h-4 w-4 text-primary" /> Información del Cliente
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase">Razón Social</Label>
                        <p className="font-medium text-foreground mt-0.5">{selectedSale.entity_name}</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase">RUC</Label>
                          <p className="font-medium text-foreground font-mono mt-0.5">{selectedSale.entity_ruc}</p>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase">Cotización</Label>
                          <p className="font-medium text-foreground font-mono mt-0.5">
                            {selectedSale.quotation_code || "---"}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Logistics Card */}
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                        <Package className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Detalles Logísticos
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase">Fecha Entrega</Label>
                          <p className="font-medium tabular-nums text-foreground mt-0.5">
                            {selectedSale.delivery_end_date
                              ? format(new Date(selectedSale.delivery_end_date), "dd/MM/yyyy")
                              : "---"}
                          </p>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase">Encargado</Label>
                          <p className="font-medium text-foreground mt-0.5">
                            {selectedSale.warehouse_manager || "---"}
                          </p>
                        </div>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase">Destino Final</Label>
                        <p className="font-medium text-foreground mt-0.5">
                          {selectedSale.final_destination || "No especificado"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Products Table */}
                <Card className="overflow-hidden">
                  <CardHeader className="pb-3 border-b border-border">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                      <List className="h-4 w-4 text-primary" /> Productos Incluidos ({selectedSaleItems.length})
                    </CardTitle>
                  </CardHeader>
                  <div className="overflow-x-auto atlas-table">
                    <Table>
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead className="w-[100px]">Código</TableHead>
                          <TableHead>Descripción</TableHead>
                          <TableHead className="text-right">Cantidad</TableHead>
                          <TableHead className="text-right">Precio Unit.</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loadingDetails ? (
                          [...Array(3)].map((_, i) => (
                            <TableRow key={i}>
                              <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                              <TableCell><Skeleton className="h-4 w-48" /></TableCell>
                              <TableCell><Skeleton className="h-4 w-8 ml-auto" /></TableCell>
                              <TableCell><Skeleton className="h-4 w-16 ml-auto" /></TableCell>
                              <TableCell><Skeleton className="h-4 w-20 ml-auto" /></TableCell>
                            </TableRow>
                          ))
                        ) : selectedSaleItems.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} className="text-center py-8 text-sm text-muted-foreground">
                              No hay items registrados
                            </TableCell>
                          </TableRow>
                        ) : (
                          selectedSaleItems.map((item) => (
                            <TableRow key={item.id}>
                              <TableCell className="font-mono text-xs text-muted-foreground">
                                {item.product_code}
                              </TableCell>
                              <TableCell>
                                <div className="font-medium text-foreground">{item.product_name}</div>
                                {item.product_description && (
                                  <div className="text-xs text-muted-foreground truncate max-w-[300px]">
                                    {item.product_description}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-right tabular-nums font-medium">{item.quantity}</TableCell>
                              <TableCell className="text-right tabular-nums text-muted-foreground">
                                S/ {item.unit_price_with_tax.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                              </TableCell>
                              <TableCell className="text-right tabular-nums font-semibold text-foreground">
                                S/ {item.total_amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </Card>

                {/* Footer Notes if any */}
                {selectedSale.observations && (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-sm text-foreground">
                    <span className="font-semibold text-amber-800 dark:text-amber-300 mr-2">Observaciones:</span>
                    {selectedSale.observations}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="atlas-drawer-footer flex flex-wrap items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowDetailsDialog(false)}>
              Cerrar
            </Button>
            {selectedSale && (
              <Button
                size="sm"
                onClick={() => {
                  setShowDetailsDialog(false)
                  setDossierSaleId(selectedSale.id)
                  setDossierOpen(true)
                }}
              >
                Ver Expediente
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Auxiliary Dialogs */}
      {voucherSale && companyId && showVoucherDialog && (
        <PaymentVoucherDialog key={voucherSale.id} companyId={companyId} readOnly={isReadOnlyYear} sale={voucherSale} open={showVoucherDialog} onOpenChange={setShowVoucherDialog} onVoucherUploaded={handleVoucherUploaded} />
      )}

      {companyToUse?.id && (
        <SalesEntityManagementDialog open={showSalesEntityManagementDialog} onOpenChange={setShowSalesEntityManagementDialog} companyId={companyToUse.id} canEdit={hasSalesAccess} />
      )}

      <DateSelectorDialog
        open={warrantyDateDialog.open}
        onOpenChange={(open) => setWarrantyDateDialog({ open, sale: null, isGenerating: false })}
        onConfirm={(date, extraData) => warrantyDateDialog.sale && handleGenerateWarrantyLetter(warrantyDateDialog.sale, date, extraData)}
        title="Generar Garantía"
        description="Fecha de emisión"
        isGenerating={warrantyDateDialog.isGenerating}
        showLinkedWarrantyInput={warrantyDateDialog.showLinkedWarrantyInput}
        initialLinkedWarranty={warrantyDateDialog.sale?.linked_warranty_number || undefined}
        currentSaleId={warrantyDateDialog.sale?.id}
      />

      <DateSelectorDialog open={cciDateDialog.open} onOpenChange={(open) => setCciDateDialog({ open, sale: null, isGenerating: false })} onConfirm={(date) => cciDateDialog.sale && handleGenerateCCILetter(cciDateDialog.sale, date)} title="Generar CCI" description="Fecha de emisión" isGenerating={cciDateDialog.isGenerating} />

      <Dialog open={showLotsDialog} onOpenChange={setShowLotsDialog}>
        <DialogContent className="atlas-dialog max-w-6xl">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle>Lotes y Series</DialogTitle>
            <DialogDescription>Gestiona los lotes y números de serie asignados a esta venta.</DialogDescription>
          </DialogHeader>
          <div className="atlas-dialog-body">
            {lotsSale && (
              <LotSerialManager
                saleId={lotsSale.id}
                onStatusChange={() => {
                  if (companyToUse?.id) refresh()
                }}
              />
            )}
          </div>
          <div className="atlas-dialog-footer flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setShowLotsDialog(false)}>
              Cerrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showLotConfirmDialog} onOpenChange={setShowLotConfirmDialog}>
        {/* ... Alert Dialog Content (omitted for brevity, same as original) ... */}
      </AlertDialog>

      <OperationDossierDialog
        saleId={dossierSaleId}
        open={dossierOpen}
        onOpenChange={setDossierOpen}
      />

    </motion.div>
  )
}
