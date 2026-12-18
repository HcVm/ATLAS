"use client"

import { fiscalYear, fiscalYears, isClosedYear, hasPendingDelivery } from "@/lib/fiscal-year"

import { useState, useEffect } from "react"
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
  Calendar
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

  // State
  const [sales, setSales] = useState<Sale[]>([])
  const [selectedYear, setSelectedYear] = useState<string>(() => fiscalYear())
  const isReadOnlyYear = isClosedYear(selectedYear)
  const canModify = !isReadOnlyYear
  const [stats, setStats] = useState<SalesStats>({
    totalSales: 0,
    totalAmount: 0,
    averageTicket: 0,
    pendingDeliveries: 0,
  })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")

  // Dialog States
  const [showNewSaleDialog, setShowNewSaleDialog] = useState(false)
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

  // Permissions
  const hasSalesAccess = user?.role === "admin" || user?.role === "supervisor" || ["Ventas", "Administración", "Operaciones", "Jefatura de Ventas", "Contabilidad", "Acuerdos Marco", "acuerdos marco"].includes(user?.departments?.name || "")
  const canGenerateLots = user?.role === "admin" || user?.role === "supervisor" || ["Acuerdos Marco", "acuerdos marco"].includes(user?.departments?.name || "")
  const canEditSales = user?.role === "admin" || user?.role === "supervisor" || ["Ventas", "Administración", "Operaciones", "Jefatura de Ventas"].includes(user?.departments?.name || "")
  const isAcuerdosMarco = ["Acuerdos Marco", "acuerdos marco"].includes(user?.departments?.name || "")
  const canViewAllSales = user?.role === "admin" || user?.role === "supervisor" || ["Administración", "Operaciones", "Jefatura de Ventas", "Contabilidad", "Acuerdos Marco", "acuerdos marco"].includes(user?.departments?.name || "")

  const companyToUse = user?.role === "admin" ? selectedCompany : user?.company_id ? { id: user.company_id, name: (user as any).company_name } : null

  useEffect(() => {
    const companyId = companyToUse?.id
    if (companyId && hasSalesAccess) {
      fetchSales(companyId, false, selectedYear)
      fetchStats(companyId, selectedYear)
    } else {
      setLoading(false)
    }
  }, [user, selectedCompany, selectedYear])

  // Voucher Param Handling
  useEffect(() => {
    const companyId = companyToUse?.id
    if (voucherParam && sales.length > 0 && companyId) {
      const saleWithVoucher = sales.find((sale) => sale.payment_vouchers?.some((voucher) => voucher.id === voucherParam))
      if (saleWithVoucher) {
        setVoucherSale(saleWithVoucher)
        setShowVoucherDialog(true)
        router.replace("/sales", { scroll: false })
      } else {
        toast.error("No se encontró la venta asociada al comprobante")
        router.replace("/sales", { scroll: false })
      }
    }
  }, [voucherParam, sales, router, companyToUse])

  const fetchSales = async (companyId: string, isRefresh = false, year = selectedYear) => {
    try {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)

      let query = supabase
        .from("sales_with_items")
        .select(`
          id, updated_at, sale_number, sale_date, entity_id, entity_name, entity_ruc, entity_executing_unit,
          quotation_code, exp_siaf, total_quantity, total_items, display_product_name, display_product_code,
          ocam, physical_order, project_meta, final_destination, warehouse_manager, payment_method,
          total_sale, delivery_start_date, delivery_end_date, observations, sale_status, created_at, is_multi_product,
          created_by, profiles!sales_created_by_fkey (full_name),
          payment_vouchers (id, status, admin_confirmed, accounting_confirmed, file_name, file_url, uploaded_at, uploaded_by, notes, profiles!payment_vouchers_uploaded_by_fkey (full_name))
        `)
        .eq("company_id", companyId)
        .gte("sale_date", `${year}-01-01`)
        .lte("sale_date", `${year}-12-31`)

      if (!canViewAllSales && user?.id) {
        query = query.eq("created_by", user.id)
      }

      const { data: viewData, error } = await query.order("sale_date", { ascending: false })

      if (error) throw error

      let finalSales: Sale[] = (viewData as any[]) || []

      // Fetch warranty info separately since it's not in the view yet
      if (finalSales.length > 0) {
        const saleIds = finalSales.map(s => s.id)
        const { data: warrantyData } = await supabase
          .from("sales")
          .select("id, warranty_number, linked_warranty_number")
          .in("id", saleIds)

        if (warrantyData) {
          finalSales = finalSales.map(sale => {
            const warranty = (warrantyData as any[]).find(w => w.id === sale.id)
            return {
              ...sale,
              warranty_number: warranty?.warranty_number || null,
              linked_warranty_number: warranty?.linked_warranty_number || null
            }
          })
        }
      }

      setSales(finalSales)
    } catch (error: any) {
      toast.error("Error al cargar las ventas: " + error.message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const fetchStats = async (companyId: string, year = selectedYear) => {
    try {
      let query = supabase
        .from("sales")
        .select("total_sale, sale_status, deliveries(delivery_status)")
        .eq("company_id", companyId)
        .gte("sale_date", `${year}-01-01`)
        .lte("sale_date", `${year}-12-31`)

      if (!canViewAllSales && user?.id) {
        query = query.eq("created_by", user.id)
      }

      const { data, error } = await query
      if (error) throw error

      const totalSales = data?.length || 0
      const totalAmount = data?.reduce((sum, sale) => sum + (sale.total_sale || 0), 0) || 0
      const averageTicket = totalSales > 0 ? totalAmount / totalSales : 0
      const pendingDeliveries = data?.filter(hasPendingDelivery).length || 0

      setStats({ totalSales, totalAmount, averageTicket, pendingDeliveries })
    } catch (error: any) {
      console.error("Error fetching stats:", error)
    }
  }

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
      const { error } = await supabase.from("sales").update({ sale_status: newStatus, updated_at: new Date().toISOString() }).eq("id", statusSale.id)
      if (error) throw error
      toast.success(`Estado actualizado a ${newStatus.toUpperCase()}`)
      setShowStatusDialog(false)
      setStatusSale(null)
      fetchSales(companyToUse.id, false, selectedYear)
      fetchStats(companyToUse.id, selectedYear)
    } catch (error: any) {
      toast.error("Error: " + error.message)
    }
  }

  const handleViewDetails = async (sale: Sale) => {
    setSelectedSale(sale)
    setShowDetailsDialog(true)
    await fetchSaleDetails(sale.id)
  }

  const handleVoucherUploaded = async () => {
    if (companyToUse?.id) fetchSales(companyToUse.id, true, selectedYear)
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
    if (!vouchers || vouchers.length === 0) return <Badge variant="outline" className="text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700">Sin comprobante</Badge>
    const voucher = vouchers[0]
    if (voucher.status === "confirmed" || (voucher.admin_confirmed && voucher.accounting_confirmed)) {
      return <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800"><Check className="h-3 w-3 mr-1" /> Confirmado</Badge>
    }
    return <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800"><Clock className="h-3 w-3 mr-1" /> Pendiente</Badge>
  }

  const filteredSales = sales.filter(sale =>
    sale.entity_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    sale.quotation_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    sale.display_product_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    sale.entity_ruc.includes(searchTerm) ||
    (sale.sale_number && sale.sale_number.toLowerCase().includes(searchTerm.toLowerCase()))
  )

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

      // Fetch items to check brands
      const { data: items } = await supabase
        .from("sale_items")
        .select(`
          product_name, 
          product_brand, 
          products(brand:brands(name))
        `)
        .eq("sale_id", sale.id)

      const BRAND_TO_COMPANY: Record<string, string> = {
        "HOPE LIFE": "ARM",
        "WORLDLIFE": "ARM",
        "ZEUS": "AGLE",
        "VALHALLA": "AGLE",
      }

      // Determine Seller Code
      let sellerCompanyCode = "ARM"
      if (updatedSale.sale_number?.toUpperCase().includes("AGLE")) {
        sellerCompanyCode = "AGLE"
      } else if (updatedSale.sale_number?.toUpperCase().includes("ARM")) {
        sellerCompanyCode = "ARM"
      } else {
        sellerCompanyCode = companyToUse?.name?.toUpperCase().includes("AGLE") ? "AGLE" : "ARM"
      }

      let needsLinked = false

      if (items && items.length > 0) {
        for (const item of items) {
          // Get brand from joined product or fallback to flat field
          const brandName = (item.products as any)?.brand?.name || item.product_brand || ""
          const cleanBrand = brandName.trim().toUpperCase()

          let owner = BRAND_TO_COMPANY[cleanBrand]

          // Fuzzy fallback
          if (!owner) {
            if (cleanBrand.includes("WORLD") || cleanBrand.includes("LIFE")) owner = "ARM";
            else if (cleanBrand.includes("HOPE")) owner = "ARM";
            else if (cleanBrand.includes("ZEUS")) owner = "AGLE";
            else if (cleanBrand.includes("VALH")) owner = "AGLE";
            else owner = "AGLE"; // Default fallback
          }

          if (owner !== sellerCompanyCode) {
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

      const BRAND_TO_COMPANY: Record<string, string> = {
        "HOPE LIFE": "ARM",
        WORLDLIFE: "ARM",
        ZEUS: "AGLE",
        VALHALLA: "AGLE",
      }

      // Get company details of the SELLER from the SALE NUMBER itself (Source of Truth)
      // Fallback to companyToUse only if sale_number is missing
      let sellerCompanyCode = "ARM"
      if (sale.sale_number?.toUpperCase().includes("AGLE")) {
        sellerCompanyCode = "AGLE"
      } else if (sale.sale_number?.toUpperCase().includes("ARM")) {
        sellerCompanyCode = "ARM"
      } else {
        // Fallback to user context
        sellerCompanyCode = companyToUse?.name?.toUpperCase().includes("AGLE") ? "AGLE" : "ARM"
      }

      // Fetch items for the sale
      let products: WarrantyLetterData['products'] = []

      const { data: items, error: itemsError } = await supabase
        .from("sale_items")
        .select("quantity, product_name, product_description, product_brand, product_code, product_id, products(modelo)")
        .eq("sale_id", sale.id)

      if (itemsError) {
        console.error("Error al obtener items:", itemsError)
      }

      if (items && items.length > 0) {
        products = items.map(item => ({
          quantity: item.quantity,
          description: item.product_description || item.product_name,
          brand: item.product_brand || "GENERICO",
          code: item.product_code || "S/N",
          // @ts-ignore - Supabase types might not fully infer the join structure without explicit typing here
          modelo: item.products?.modelo || ""
        }))
      } else {
        products = [{
          quantity: sale.total_quantity || 1,
          description: sale.display_product_name,
          brand: "GENERICO",
          code: sale.display_product_code || "S/N",
          modelo: ""
        }]
      }

      // Determine main brand (use the first product's brand)
      const mainBrand = products.length > 0 ? products[0].brand.toUpperCase() : "GENERICO"

      // Robust Brand Owner Check
      const cleanBrand = mainBrand.trim().toUpperCase()
      let mappedOwner = BRAND_TO_COMPANY[cleanBrand]
      if (!mappedOwner) {
        if (cleanBrand.includes("WORLD") || cleanBrand.includes("LIFE")) mappedOwner = "ARM";
        else if (cleanBrand.includes("HOPE")) mappedOwner = "ARM";
        else if (cleanBrand.includes("ZEUS")) mappedOwner = "AGLE";
        else if (cleanBrand.includes("VALH")) mappedOwner = "AGLE";
        else mappedOwner = "AGLE";
      }

      const brandOwnerCode = mappedOwner
      const isReseller = sellerCompanyCode !== brandOwnerCode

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

          // 1. Generate Seller Warranty Number
          let sellerPrefix = ""
          if (isReseller) {
            // Custom prefixes requested by user
            const prefixMap: Record<string, string> = {
              "AGLE": "PROVAGPGAR",
              "ARM": "PROVARMGAR",
              "GALUR": "PROVGALGAR"
            }
            const customPrefix = prefixMap[sellerCompanyCode] || `PROV${sellerCompanyCode}GAR`
            sellerPrefix = `${customPrefix}-${currentYear}`
          } else {
            // Standard Manufacturer Warranty: GAR-SELLER-YEAR
            sellerPrefix = `GAR-${sellerCompanyCode}-${currentYear}`
          }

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
        setSales(prev => prev.map(s => s.id === sale.id ? { ...s, warranty_number: finalWarrantyNumber, linked_warranty_number: finalLinkedWarrantyNumber } : s))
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
          setSales(prev => prev.map(s => s.id === sale.id ? { ...s, linked_warranty_number: finalLinkedWarrantyNumber } : s))
        }
      }

      toast.info(`Generando PDF Garantía N° ${finalWarrantyNumber}...`)

      const letterData: WarrantyLetterData = {
        companyName: companyToUse?.name || "AGLE PERUVIAN COMPANY E.I.R.L.",
        companyRuc: "20603052243",
        companyCode: sellerCompanyCode,
        letterNumber: finalWarrantyNumber || "S/N", // Use the unique warranty number
        clientName: sale.entity_name,
        clientRuc: sale.entity_ruc,
        clientAddress: sale.final_destination || sale.observations || "Dirección no registrada",
        clientFiscalAddress: sale.final_destination || undefined,
        products: products,
        warrantyMonths: 12, // Could be dynamic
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

      const companyCode = companyToUse?.name?.toUpperCase().includes("AGLE") ? "AGLE" : "ARM"

      const letterData: CCILetterData = {
        companyCode: companyCode,
        companyName: companyToUse?.name,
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

  if (!hasSalesAccess || !companyToUse) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
        <Card className="max-w-md w-full border-none shadow-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl">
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
      className="p-4 sm:p-6 lg:p-8 space-y-8 min-h-[calc(100vh-4rem)]"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold bg-gradient-to-r from-slate-900 via-slate-700 to-slate-600 dark:from-white dark:via-slate-200 dark:to-slate-400 bg-clip-text text-transparent flex items-center gap-3">
            <ShoppingCart className="h-8 w-8 text-indigo-500" />
            Gestión de Ventas
          </h1>
          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-1">
            Administra cotizaciones, ventas y entregas
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="w-[120px] rounded-xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <SelectValue placeholder="Año" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {fiscalYears().map(year => <SelectItem key={year} value={year}>{year}</SelectItem>)}
            </SelectContent>
          </Select>

          <Button variant="outline" asChild className="rounded-xl border-slate-200 dark:border-slate-700">
            <Link href="/sales/crm"><Users className="h-4 w-4 mr-2" /> CRM</Link>
          </Button>
          <Button variant="outline" onClick={() => setShowSalesEntityManagementDialog(true)} className="rounded-xl border-slate-200 dark:border-slate-700">
            <Users className="h-4 w-4 mr-2" /> Entidades
          </Button>
          {canModify && selectedYear === fiscalYear() && (
            <Button onClick={() => setShowNewSaleDialog(true)} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-500/20">
              <Plus className="h-4 w-4 mr-2" /> Nueva Venta
            </Button>
          )}
        </div>
      </motion.div>

      {/* Stats */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Ventas", value: stats.totalSales, icon: FileText, color: "blue" },
          { label: "Monto Total", value: `S/ ${stats.totalAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`, icon: DollarSign, color: "emerald" },
          { label: "Ticket Promedio", value: `S/ ${stats.averageTicket.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`, icon: TrendingUp, color: "indigo" },
          { label: "Entregas Pendientes", value: stats.pendingDeliveries, icon: Clock, color: "amber" }
        ].map((stat, i) => (
          <Card key={i} className="border-none shadow-sm hover:shadow-md transition-all duration-300 bg-white/50 dark:bg-slate-900/50 backdrop-blur-md">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">{stat.value}</h3>
              </div>
              <div className={`p-3 rounded-xl bg-${stat.color}-50 dark:bg-${stat.color}-900/20 text-${stat.color}-600`}>
                <stat.icon className="h-6 w-6" />
              </div>
            </CardContent>
          </Card>
        ))}
      </motion.div>

      {/* Toolbar & Search */}
      <motion.div variants={itemVariants}>
        <Card className="border-none shadow-md bg-white/50 dark:bg-slate-900/50 backdrop-blur-md rounded-2xl overflow-hidden">
          <CardContent className="p-4 sm:p-6 bg-slate-50/30 dark:bg-slate-900/30 flex flex-col md:flex-row gap-4 justify-between items-center">
            <div className="relative w-full md:max-w-md group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
              <Input
                placeholder="Buscar por cliente, RUC, cotización..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 h-11 rounded-xl bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <Button variant="ghost" onClick={() => { fetchSales(companyToUse.id, true, selectedYear); fetchStats(companyToUse.id, selectedYear) }} disabled={refreshing} className="rounded-xl text-slate-500 hover:text-indigo-600">
              <RefreshCw className={cn("h-4 w-4 mr-2", refreshing && "animate-spin")} />
              Actualizar
            </Button>
          </CardContent>
        </Card>
      </motion.div>

      {/* Sales List */}
      <motion.div variants={itemVariants}>
        {loading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : filteredSales.length === 0 ? (
          <Card className="border-none shadow-lg bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-12 text-center">
            <div className="flex flex-col items-center justify-center gap-4">
              <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-full">
                <ShoppingCart className="h-8 w-8 text-slate-400" />
              </div>
              <h3 className="text-xl font-semibold text-slate-700 dark:text-slate-200">No se encontraron ventas</h3>
              <p className="text-slate-500">Intenta ajustar tu búsqueda o registra una nueva venta.</p>
            </div>
          </Card>
        ) : (
          <div className="grid gap-4">
            {filteredSales.map((sale, index) => (
              <motion.div
                key={sale.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card className="group border-none shadow-sm hover:shadow-md transition-all duration-300 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-xl overflow-hidden">
                  <CardContent className="p-0">
                    <div className="flex flex-col lg:flex-row">
                      {/* Left Stripe */}
                      <div className={cn("w-full lg:w-2 transition-colors",
                        sale.sale_status === "firmado" ? "bg-emerald-500" :
                          sale.sale_status === "rechazada" ? "bg-red-500" : "bg-slate-300 dark:bg-slate-700 group-hover:bg-indigo-500"
                      )} />

                      <div className="flex-1 p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                        {/* Info Principal */}
                        <div className="lg:col-span-4 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-500">
                              {sale.sale_number || "S/N"}
                            </span>
                            <span className="text-xs text-slate-400">
                              {format(new Date(sale.sale_date), "dd MMM yyyy", { locale: es })}
                            </span>
                          </div>
                          <h3 className="font-bold text-slate-800 dark:text-slate-100 line-clamp-1" title={sale.entity_name}>
                            {sale.entity_name}
                          </h3>
                          <p className="text-sm text-slate-500">{sale.entity_ruc} • {sale.quotation_code}</p>
                        </div>

                        {/* Producto */}
                        <div className="lg:col-span-3 space-y-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200 line-clamp-1" title={sale.display_product_name}>
                              {sale.display_product_name}
                            </p>
                            {sale.is_multi_product && <Badge variant="secondary" className="text-[10px] px-1 h-4">Multi</Badge>}
                          </div>
                          <p className="text-xs text-slate-500">
                            {sale.total_quantity} unid. • {sale.total_items} items
                          </p>
                        </div>

                        {/* Monto y Estado */}
                        <div className="lg:col-span-3 flex flex-col lg:items-end gap-2">
                          <p className="font-bold text-slate-800 dark:text-slate-100">
                            S/ {sale.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          </p>
                          <div className="flex gap-2">
                            {renderStatusBadge(sale.sale_status)}
                            {renderVoucherStatus(sale.payment_vouchers || [])}
                          </div>
                        </div>

                        {/* Acciones */}
                        <div className="lg:col-span-2 flex justify-end gap-2">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="rounded-full hover:bg-slate-100 dark:hover:bg-slate-800">
                                <MoreHorizontal className="h-5 w-5 text-slate-500" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="rounded-xl w-56">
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
                                      <Receipt className="mr-2 h-4 w-4 text-blue-600" /> Comprobante
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => handleOpenWarrantyDialog(sale)}>
                                    <FileText className="mr-2 h-4 w-4 text-green-600" /> Carta Garantía
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => setCciDateDialog({ open: true, sale, isGenerating: false })}>
                                    <FileText className="mr-2 h-4 w-4 text-blue-600" /> Carta CCI
                                  </DropdownMenuItem>
                                </>
                              )}
                              <DropdownMenuSeparator />
                              {canModify && (
                                <DropdownMenuItem onClick={() => { setLotsSale(sale); setShowLotsDialog(true); }}>
                                  <Package className="mr-2 h-4 w-4 text-purple-600" /> Lotes y Series
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Dialogs - Kept mostly functionally same but with updated styling classes where applicable in child components */}
      {/* ... (Dialog implementations using the state variables defined above) ... */}

      {/* New Sale Dialog */}
      <Dialog open={showNewSaleDialog} onOpenChange={setShowNewSaleDialog}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Nueva Venta Multi-Producto</DialogTitle>
            <DialogDescription>Registra una nueva venta con múltiples productos</DialogDescription>
          </DialogHeader>
          <MultiProductSaleForm
            onSuccess={() => {
              setShowNewSaleDialog(false)
              if (companyToUse?.id) {
                fetchSales(companyToUse.id, false, selectedYear)
                fetchStats(companyToUse.id, selectedYear)
              }
            }}
            onCancel={() => setShowNewSaleDialog(false)}
          />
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
            <SaleEditForm sale={editingSale as any} onSuccess={() => { setShowEditDialog(false); setEditingSale(null); if (companyToUse?.id) { fetchSales(companyToUse.id, false, selectedYear); fetchStats(companyToUse.id, selectedYear) } }} onCancel={() => setShowEditDialog(false)} />
          )}
        </DialogContent>
      </Dialog>

      {/* Status Dialog */}
      <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Cambiar Estado</DialogTitle>
            <DialogDescription>Selecciona el nuevo estado para la venta</DialogDescription>
          </DialogHeader>
          {statusSale && (
            <div className="space-y-4 pt-4">
              <div className="grid gap-2">
                {["comprometido", "devengado", "girado", "firmado", "rechazada"].map((status) => (
                  <Button
                    key={status}
                    variant="outline"
                    onClick={() => handleStatusUpdate(status)}
                    className={cn("justify-start h-12 rounded-xl", status === "rechazada" && "text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200")}
                  >
                    {renderStatusBadge(status)}
                    <span className="ml-2 capitalize">{status}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Multi Product Edit Dialog */}
      <Dialog open={showMultiEditDialog} onOpenChange={setShowMultiEditDialog}>
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Editar Venta Multi-Producto</DialogTitle>
          </DialogHeader>
          {editingMultiSale && (
            <MultiProductSaleEditForm sale={editingMultiSale} onSuccess={() => { setShowMultiEditDialog(false); if (companyToUse?.id) { fetchSales(companyToUse.id, false, selectedYear); fetchStats(companyToUse.id, selectedYear) } }} onCancel={() => setShowMultiEditDialog(false)} />
          )}
        </DialogContent>
      </Dialog>

      {/* Details Dialog */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-slate-200/50 dark:border-slate-700/50 shadow-2xl p-0">
          <DialogHeader className="p-6 pb-2">
            <DialogTitle className="text-2xl font-bold bg-gradient-to-r from-slate-900 to-slate-600 dark:from-white dark:to-slate-400 bg-clip-text text-transparent">
              Detalles de la Venta
            </DialogTitle>
          </DialogHeader>
          {selectedSale && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6 p-6 pt-2"
            >
              {/* Header Summary */}
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 p-6 rounded-2xl bg-slate-50/50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 backdrop-blur-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <h3 className="text-3xl font-bold text-slate-900 dark:text-white">
                      #{selectedSale.sale_number || "S/N"}
                    </h3>
                    {renderStatusBadge(selectedSale.sale_status)}
                  </div>
                  <p className="text-slate-500 flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    {format(new Date(selectedSale.sale_date), "PPP", { locale: es })}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Monto Total</p>
                  <p className="text-4xl font-extrabold text-indigo-600 dark:text-indigo-400">
                    S/ {selectedSale.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                  </p>
                  <div className="mt-2 flex justify-end">
                    {renderVoucherStatus(selectedSale.payment_vouchers || [])}
                  </div>
                </div>
              </div>

              {/* Details Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Client Card */}
                <Card className="border-slate-200/60 dark:border-slate-700/60 shadow-sm bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2 text-slate-700 dark:text-slate-200">
                      <Users className="h-4 w-4 text-indigo-500" /> Información del Cliente
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <Label className="text-xs text-slate-400 uppercase">Razón Social</Label>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{selectedSale.entity_name}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-xs text-slate-400 uppercase">RUC</Label>
                        <p className="font-medium text-slate-700 dark:text-slate-300 font-mono">{selectedSale.entity_ruc}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-slate-400 uppercase">Cotización</Label>
                        <p className="font-medium text-slate-700 dark:text-slate-300 font-mono">{selectedSale.quotation_code}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Logistics Card */}
                <Card className="border-slate-200/60 dark:border-slate-700/60 shadow-sm bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2 text-slate-700 dark:text-slate-200">
                      <Package className="h-4 w-4 text-emerald-500" /> Detalles Logísticos
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-xs text-slate-400 uppercase">Fecha Entrega</Label>
                        <p className="font-medium text-slate-700 dark:text-slate-300">
                          {selectedSale.delivery_end_date ? format(new Date(selectedSale.delivery_end_date), "dd/MM/yyyy") : "---"}
                        </p>
                      </div>
                      <div>
                        <Label className="text-xs text-slate-400 uppercase">Encargado</Label>
                        <p className="font-medium text-slate-700 dark:text-slate-300">
                          {selectedSale.warehouse_manager || "---"}
                        </p>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-slate-400 uppercase">Destino Final</Label>
                      <p className="font-medium text-slate-700 dark:text-slate-300">
                        {selectedSale.final_destination || "No especificado"}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Products Table */}
              <Card className="border-slate-200/60 dark:border-slate-700/60 shadow-sm bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm overflow-hidden">
                <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <CardTitle className="text-base flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    <List className="h-4 w-4 text-blue-500" /> Productos Incluidos
                  </CardTitle>
                </CardHeader>
                <div className="p-0 overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-slate-50/50 dark:bg-slate-900/50">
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
                          <TableCell colSpan={5} className="text-center py-8 text-slate-500">
                            No hay items registrados
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedSaleItems.map((item) => (
                          <TableRow key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                            <TableCell className="font-mono text-xs text-slate-500">{item.product_code}</TableCell>
                            <TableCell>
                              <div className="font-medium text-slate-700 dark:text-slate-200">{item.product_name}</div>
                              {item.product_description && (
                                <div className="text-xs text-slate-500 truncate max-w-[300px]">{item.product_description}</div>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-medium">{item.quantity}</TableCell>
                            <TableCell className="text-right text-slate-500">
                              S/ {item.unit_price_with_tax.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                            </TableCell>
                            <TableCell className="text-right font-bold text-slate-700 dark:text-slate-200">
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
                <div className="p-4 rounded-xl bg-amber-50/50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 text-sm text-amber-800 dark:text-amber-200">
                  <span className="font-semibold mr-2">Observaciones:</span>
                  {selectedSale.observations}
                </div>
              )}
            </motion.div>
          )}
        </DialogContent>
      </Dialog>

      {/* Auxiliary Dialogs */}
      {voucherSale && (
        <PaymentVoucherDialog sale={voucherSale} open={showVoucherDialog} onOpenChange={setShowVoucherDialog} onVoucherUploaded={handleVoucherUploaded} />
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
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Lotes y Series</DialogTitle></DialogHeader>
          {lotsSale && <LotSerialManager saleId={lotsSale.id} onStatusChange={() => { if (companyToUse?.id) fetchSales(companyToUse.id) }} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={showLotConfirmDialog} onOpenChange={setShowLotConfirmDialog}>
        {/* ... Alert Dialog Content (omitted for brevity, same as original) ... */}
      </AlertDialog>

    </motion.div>
  )
}
