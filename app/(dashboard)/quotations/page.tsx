"use client"

import { Workbench } from "@/components/ui/workbench"
import { CompanyPrompt } from "@/components/layout/company-prompt"
import { fiscalYear, fiscalYears, isClosedYear } from "@/lib/fiscal-year"
import { usePersistedState } from "@/hooks/use-persisted-state"
import { getCommercialPermissions } from "@/lib/role-capabilities"

import type React from "react"
import { useEffect, useState } from "react"
import { useCommercialPage } from "@/hooks/use-commercial-page"
import { CommercialPagination } from "@/components/commercial-pagination"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { toast } from "sonner"
import {
  Plus,
  Search,
  FileText,
  DollarSign,
  TrendingUp,
  Clock,
  Eye,
  Route,
  MapPin,
  AlertTriangle,
  Package,
  Edit,
  MoreHorizontal,
  Trash2,
  RefreshCw,
  ShoppingCart,
  Filter,
  Users,
  Calendar,
  CheckCircle2,
  XCircle,
  Send,
  FileCheck,
  Printer,
  Copy,
  X
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
import { createNotification } from "@/lib/notifications"

import MultiProductQuotationForm, { type QuotationDuplicateTemplate } from "@/components/quotations/multi-product-quotation-form"
import MultiProductQuotationEditForm from "@/components/quotations/multi-product-quotation-edit-form"
import dynamic from "next/dynamic"
import type { SavedRoute } from "@/components/quotations/route-planner"
import QuotationPDFGenerator from "@/components/quotations/quotation-pdf-generator"
import EntityQuotationPDFGenerator from "@/components/quotations/entity-quotation-pdf-generator"
import PrivateQuotationPDFGenerator from "@/components/quotations/private-quotation-pdf-generator"


// Interfaces
interface QuotationItem {
  id: string
  quotation_id: string
  product_id: string | null
  product_code: string
  product_name: string
  product_description: string | null
  product_brand: string | null
  quantity: number
  platform_unit_price_with_tax: number
  platform_total: number
  supplier_unit_price_with_tax: number | null
  supplier_total: number | null
  offer_unit_price_with_tax: number | null
  offer_total_with_tax: number | null
  reference_image_url: string | null
  budget_ceiling_unit_price_with_tax: number | null
  budget_ceiling_total: number | null
  item_commission_percentage: number | null
  item_commission_base_amount: number | null
  item_commission_amount: number | null
  created_at: string
  updated_at: string
}

const RoutePlanner = dynamic(() => import("@/components/quotations/route-planner"), { ssr: false })

interface Quotation {
  id: string
  quotation_date: string
  quotation_number: string | null
  company_id: string
  company_name: string
  company_ruc: string
  entity_id: string
  entity_name: string
  entity_ruc: string
  delivery_location: string
  status: string
  valid_until: string | null
  observations: string | null
  created_by: string
  created_at: string
  updated_at: string
  // Campos de ruta
  route_origin_address: string | null
  route_destination_address: string | null
  route_distance_km: number | null
  route_duration_minutes: number | null
  route_google_maps_url: string | null
  route_created_at: string | null
  route_created_by: string | null
  // Campos de multi-producto
  is_multi_product: boolean | null
  items_count: number | null
  budget_ceiling_total: number | null
  // Campos de comisión
  contact_person: string | null
  commission_percentage: number | null
  commission_base_amount: number | null
  commission_amount: number | null
  commission_notes: string | null
  // Relaciones
  profiles?: {
    full_name: string
  }
  sales_entities?: {
    fiscal_address: string | null
    client_type: string | null
  }
  quotation_items?: QuotationItem[]
}

interface QuotationsStats {
  totalQuotations: number
  draftQuotations: number
  sentQuotations: number
  approvedQuotations: number
  totalQuotedAmount: number
  averageQuotation: number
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

interface DeleteConfirmationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  title: string
  description: string
  itemName: string
  isDeleting: boolean
}

const DeleteConfirmationDialog: React.FC<DeleteConfirmationDialogProps> = ({
  open,
  onOpenChange,
  onConfirm,
  title,
  description,
  itemName,
  isDeleting,
}) => {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-card border-input">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-foreground">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground">
            {description}
            <br />
            <span className="font-medium text-slate-700 dark:text-slate-300">{itemName}</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting} className="border-border hover:bg-slate-100 dark:hover:bg-slate-800">
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isDeleting}
            onClick={onConfirm}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            {isDeleting ? "Eliminando..." : "Eliminar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default function QuotationsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const companyToUse = user?.role === "admin" ? selectedCompany : user?.company_id ? { id: user.company_id } : null
  const companyId = companyToUse?.id
  const [persistedYear, setSelectedYear] = usePersistedState<string>("quotations.year", fiscalYear(), user?.id, companyId)
  const validYears = fiscalYears()
  const selectedYear = validYears.includes(persistedYear) ? persistedYear : fiscalYear()
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [viewMode, setViewMode] = useState<"list" | "board">("list")
  const [showNewQuotationDialog, setShowNewQuotationDialog] = useState(false)
  const [duplicateTemplate, setDuplicateTemplate] = useState<QuotationDuplicateTemplate | null>(null)
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null)
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null) // For status change
  const [editingQuotationContent, setEditingQuotationContent] = useState<Quotation | null>(null) // For content edit
  const [showEditStatusDialog, setShowEditStatusDialog] = useState(false)
  const [showEditContentDialog, setShowEditContentDialog] = useState(false)
  const [newStatus, setNewStatus] = useState("")
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null)
  const [showDetailsDialog, setShowDetailsDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [quotationToDelete, setQuotationToDelete] = useState<Quotation | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Permissions (centralizadas)
  const {
    hasQuotationsAccess,
    canViewAllQuotations,
    canReviewSentQuotations,
  } = getCommercialPermissions(user?.role, user?.departments?.name)

  const isReadOnlyYear = isClosedYear(selectedYear)
  const canModify = !isReadOnlyYear
  useEffect(() => {
    setShowDetailsDialog(false)
    setSelectedQuotation(null)
  }, [companyId, selectedYear, user?.id])
  const { rows: filteredQuotations, stats: summary, loading, failed, refresh, pagination } =
    useCommercialPage<Quotation, QuotationsStats>({
      module: "quotations", companyId: hasQuotationsAccess ? companyId : null, userId: user?.id,
      year: selectedYear, own: !canViewAllQuotations,
    }, searchTerm)
  const stats = summary ?? {
    totalQuotations: 0,
    draftQuotations: 0,
    sentQuotations: 0,
    approvedQuotations: 0,
    totalQuotedAmount: 0,
    averageQuotation: 0,
  }
  const visibleQuotations = statusFilter === "all"
    ? filteredQuotations
    : filteredQuotations.filter((q) => q.status === statusFilter)
  const quotationStages = [
    { id: "draft", label: "Borrador", dot: "bg-zinc-400", ring: "ring-foreground border-foreground" },
    { id: "sent", label: "Enviada", dot: "bg-[#F49050]", ring: "ring-[#F49050] border-[#F49050]" },
    { id: "approved", label: "Aprobada", dot: "bg-emerald-500", ring: "ring-emerald-500 border-emerald-500" },
    { id: "rejected", label: "Rechazada", dot: "bg-red-500", ring: "ring-red-500 border-red-500" },
  ]

  const handleDuplicateQuotation = async (quotation: Quotation) => {
    setDuplicatingId(quotation.id)
    try {
      let sourceItems = quotation.quotation_items ?? []
      if (sourceItems.length === 0) {
        const { data, error } = await supabase
          .from("quotation_items")
          .select("*")
          .eq("quotation_id", quotation.id)
        if (error) throw error
        sourceItems = (data ?? []) as QuotationItem[]
      }

      setDuplicateTemplate({
        sourceQuotationNumber: quotation.quotation_number,
        entity_id: quotation.entity_id,
        entity_name: quotation.entity_name,
        entity_ruc: quotation.entity_ruc,
        delivery_location: quotation.delivery_location || "",
        observations: quotation.observations || "",
        contact_person: quotation.contact_person || "",
        commission_percentage:
          quotation.commission_percentage !== null && quotation.commission_percentage !== undefined
            ? String(quotation.commission_percentage)
            : "",
        commission_notes: quotation.commission_notes || "",
        items: sourceItems.map((item) => ({
          product_id: item.product_id || "",
          product_code: item.product_code || "",
          product_name: item.product_name || "",
          product_description: item.product_description || "",
          product_brand: item.product_brand || "",
          quantity: item.quantity || 1,
          platform_unit_price_with_tax: item.platform_unit_price_with_tax || 0,
          platform_total: item.platform_total || 0,
          supplier_unit_price_with_tax: item.supplier_unit_price_with_tax ?? null,
          supplier_total: item.supplier_total ?? null,
          offer_unit_price_with_tax: item.offer_unit_price_with_tax ?? null,
          offer_total_with_tax: item.offer_total_with_tax ?? null,
          budget_ceiling_unit_price_with_tax: item.budget_ceiling_unit_price_with_tax ?? null,
          budget_ceiling_total: item.budget_ceiling_total ?? null,
          reference_image_url: item.reference_image_url ?? null,
        })),
      })
      setShowNewQuotationDialog(true)
    } catch (error: any) {
      toast.error("No se pudo duplicar la cotización: " + (error?.message || "Error inesperado"))
    } finally {
      setDuplicatingId(null)
    }
  }

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      sent: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
      approved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
      rejected: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
      expired: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
    }

    const labels: Record<string, string> = {
      draft: "Borrador",
      sent: "Enviada",
      approved: "Aprobada",
      rejected: "Rechazada",
      expired: "Expirada",
    }

    const icons: Record<string, any> = {
      draft: Edit,
      sent: Send,
      approved: CheckCircle2,
      rejected: XCircle,
      expired: Clock,
    }

    const Icon = icons[status] || FileText

    return (
      <Badge variant="outline" className={cn("border-0 font-medium px-2 py-1 flex items-center gap-1.5", styles[status] || styles.draft)}>
        <Icon className="h-3 w-3" />
        {labels[status] || "Desconocido"}
      </Badge>
    )
  }

  const updateQuotationStatus = async () => {
    if (!editingQuotation || !newStatus || !companyId) return
    const oldStatus = editingQuotation.status
    const isCreator = editingQuotation.created_by === user?.id
    const canChangeStatus = canViewAllQuotations || isCreator

    if (!canChangeStatus) {
      toast.error("No tienes permisos para cambiar el estado de esta cotización.")
      return
    }

    try {
      const { data, error } = await supabase.from("quotations")
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq("id", editingQuotation.id).eq("company_id", companyId)
        .eq("status", oldStatus).select("id").maybeSingle()
      if (error) throw error
      if (!data) throw new Error("La cotización cambió o no está disponible. Vuelve a abrirla.")

      toast.success("Estado actualizado exitosamente")

      // Notificaciones
      if (selectedCompany?.id) {
        if (isCreator && oldStatus === "draft" && newStatus === "sent") {
          const { data: salesHeadDept } = await supabase
            .from("departments")
            .select("id")
            .eq("name", "Jefatura de Ventas")
            .eq("company_id", selectedCompany.id)
            .single()

          if (salesHeadDept) {
            const { data: salesHeads } = await supabase
              .from("profiles")
              .select("id")
              .eq("department_id", salesHeadDept.id)
              .eq("company_id", selectedCompany.id)

            for (const head of salesHeads || []) {
              await createNotification({
                userId: head.id,
                title: "Nueva Cotización Enviada para Revisión",
                message: `La cotización #${editingQuotation.quotation_number || editingQuotation.id.slice(0, 8)} de ${editingQuotation.entity_name} ha sido enviada por ${user?.full_name} y requiere tu revisión.`,
                type: "quotation_review",
                relatedId: editingQuotation.id,
                companyId: selectedCompany.id,
              })
            }
          }
        }

        if ((newStatus === "approved" || newStatus === "rejected") && editingQuotation.created_by) {
          await createNotification({
            userId: editingQuotation.created_by,
            title: `Cotización ${newStatus === "approved" ? "Aprobada" : "Rechazada"}`,
            message: `Tu cotización #${editingQuotation.quotation_number || editingQuotation.id.slice(0, 8)} para ${editingQuotation.entity_name} ha sido ${newStatus === "approved" ? "APROBADA" : "RECHAZADA"}.`,
            type: "quotation_status_update",
            relatedId: editingQuotation.id,
            companyId: selectedCompany.id,
          })
        }
      }

      setShowEditStatusDialog(false)
      setEditingQuotation(null)
      setNewStatus("")
      if (companyId) {
        refresh()
      }
    } catch (error: any) {
      toast.error("Error al actualizar el estado: " + error.message)
    }
  }

  const handleDeleteQuotation = async () => {
    if (!quotationToDelete) return
    setIsDeleting(true)
    try {
      const { error } = await supabase.from("quotations").delete().eq("id", quotationToDelete.id)
      if (error) throw error
      toast.success("Cotización eliminada exitosamente")
      setShowDeleteDialog(false)
      setQuotationToDelete(null)
      if (companyId) {
        refresh()
      }
    } catch (error: any) {
      toast.error("Error al eliminar la cotización: " + error.message)
    } finally {
      setIsDeleting(false)
    }
  }

  const handleRouteUpdated = (id: string, route: SavedRoute) => {
    setSelectedQuotation(current => current?.id === id ? { ...current, ...route } : current)
    refresh()
  }

  const getQuotationDisplayData = (quotation: Quotation) => {
    if (quotation.quotation_items && quotation.quotation_items.length > 0) {
      const totalItems = quotation.quotation_items.length
      const totalQuantity = quotation.quotation_items.reduce((sum, item) => sum + (item.quantity || 0), 0)
      const totalAmount = quotation.quotation_items.reduce((sum, item) => {
        return sum + (item.offer_total_with_tax || item.platform_total || 0)
      }, 0)

      if (quotation.is_multi_product) {
        return {
          productDescription: `${totalItems} productos (${totalQuantity} items)`,
          quantity: `${totalQuantity} items`,
          totalAmount: totalAmount,
          hasItems: true,
        }
      } else {
        const firstItem = quotation.quotation_items[0]
        return {
          productDescription: firstItem.product_description || firstItem.product_name || "Sin descripción",
          quantity: firstItem.quantity?.toLocaleString() || "0",
          totalAmount: totalAmount,
          hasItems: true,
        }
      }
    } else {
      return {
        productDescription: "Sin productos",
        quantity: "0",
        totalAmount: 0,
        hasItems: false,
      }
    }
  }

  if (user?.role === "admin" && !companyToUse && hasQuotationsAccess) {
    return <CompanyPrompt area="cotizaciones" />
  }

  if (!hasQuotationsAccess || !companyToUse) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
        <Card className="max-w-md w-full bg-card">
          <CardContent className="p-8 text-center space-y-4">
            <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
            <h3 className="text-xl font-bold">Acceso Restringido</h3>
            <p className="text-slate-500">No tienes permisos para ver este módulo o no has seleccionado una empresa.</p>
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
            {selectedCompany?.name || "Comercial"} · Ejercicio {selectedYear}
            {!canViewAllQuotations ? " · Mis cotizaciones" : ""}
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Cotizaciones<span className="text-[#F49050]">.</span>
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

          {canModify && selectedYear === fiscalYear() && (
            <Button
              size="sm"
              onClick={() => setShowNewQuotationDialog(true)}
              className="h-9 px-4"
            >
              <Plus className="h-4 w-4 mr-1.5" /> Nueva cotización
            </Button>
          )}
        </div>
      </motion.div>

      {/* Interactive Stage Filter Cards */}
      <motion.div variants={itemVariants} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={cn(
            "text-left rounded-2xl border bg-card px-4 py-4 transition-colors hover:bg-muted/50",
            statusFilter === "all" ? "border-foreground ring-1 ring-foreground" : "border-border",
          )}
        >
          <div className="text-xs font-medium text-muted-foreground">Todas</div>
          <p className="mt-2 text-lg font-bold tabular-nums text-foreground truncate">
            {summary ? `S/ ${stats.totalQuotedAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}` : "—"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {summary ? `${stats.totalQuotations} cotizaciones` : "Cargando..."}
          </p>
        </button>

        {quotationStages.map((st) => {
          const items = filteredQuotations.filter((q) => q.status === st.id)
          const sum = items.reduce((acc, q) => acc + getQuotationDisplayData(q).totalAmount, 0)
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
                {items.length} en página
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
              placeholder="Buscar por cliente, RUC o número..."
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

      {/* Quotations Content: Clean List OR Board */}
      <motion.div variants={itemVariants}>
        {failed ? (
          <Card role="alert" className="p-8 text-center">
            No se pudieron cargar las cotizaciones.
            <Button className="ml-3" variant="outline" onClick={refresh}>Reintentar</Button>
          </Card>
        ) : loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : visibleQuotations.length === 0 ? (
          <Card className="bg-card p-12 text-center">
            <div className="flex flex-col items-center justify-center gap-3">
              <div className="p-3 bg-muted rounded-full">
                <FileText className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-base font-semibold text-foreground">No se encontraron cotizaciones</h3>
              <p className="text-sm text-muted-foreground">Intenta ajustar tu búsqueda o elegir otra etapa.</p>
              {statusFilter !== "all" && (
                <Button variant="outline" size="sm" onClick={() => setStatusFilter("all")}>
                  Ver todas las cotizaciones
                </Button>
              )}
            </div>
          </Card>
        ) : viewMode === "list" ? (
          <Card className="overflow-hidden border-border bg-card">
            <div className="divide-y divide-border">
              {visibleQuotations.map((quotation) => {
                const displayData = getQuotationDisplayData(quotation)
                const hasRoute = quotation.route_distance_km && quotation.route_distance_km > 0

                return (
                  <div
                    key={quotation.id}
                    onClick={() => { setSelectedQuotation(quotation); setShowDetailsDialog(true); }}
                    className="grid cursor-pointer grid-cols-1 gap-3 px-5 py-4 transition-colors hover:bg-muted/60 sm:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_auto] sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-foreground" title={quotation.entity_name}>
                        {quotation.entity_name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {displayData.productDescription} ·{" "}
                        <span className="font-mono">{quotation.quotation_number || `#${quotation.id.slice(0, 8)}`}</span> ·{" "}
                        {format(new Date(quotation.quotation_date), "dd MMM yyyy", { locale: es })}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {getStatusBadge(quotation.status)}
                      {hasRoute && (
                        <Badge
                          variant="outline"
                          className="flex gap-1 rounded-full border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300"
                        >
                          <Route className="h-3 w-3" /> {quotation.route_distance_km?.toFixed(1)} km
                        </Badge>
                      )}
                    </div>

                    <div
                      className="flex items-center justify-between gap-3 sm:justify-end"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <p className="text-[15px] font-bold tabular-nums text-foreground">
                        S/ {displayData.totalAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                      </p>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem onClick={() => { setSelectedQuotation(quotation); setShowDetailsDialog(true); }}>
                            <Eye className="mr-2 h-4 w-4" /> Ver Detalles
                          </DropdownMenuItem>

                          {canModify && ((quotation.status === "draft" && quotation.created_by === user?.id) ||
                            (quotation.status === "sent" && canReviewSentQuotations)) && (
                              <DropdownMenuItem onClick={() => { setEditingQuotationContent(quotation); setShowEditContentDialog(true); }}>
                                <Edit className="mr-2 h-4 w-4" /> {quotation.status === "sent" ? "Revisar y Editar" : "Editar Contenido"}
                              </DropdownMenuItem>
                            )}

                          {canModify && (canViewAllQuotations || quotation.created_by === user?.id) && (
                            <DropdownMenuItem onClick={() => { setEditingQuotation(quotation); setNewStatus(quotation.status); setShowEditStatusDialog(true); }}>
                              <Clock className="mr-2 h-4 w-4" /> Cambiar Estado
                            </DropdownMenuItem>
                          )}

                          {canModify && (
                            <DropdownMenuItem
                              disabled={duplicatingId === quotation.id}
                              onClick={() => void handleDuplicateQuotation(quotation)}
                            >
                              <Copy className="mr-2 h-4 w-4 text-[#F49050]" />
                              {duplicatingId === quotation.id ? "Duplicando..." : "Duplicar Cotización"}
                            </DropdownMenuItem>
                          )}

                          {canModify && quotation.status === "approved" && quotation.quotation_number && (
                            <DropdownMenuItem
                              onClick={() =>
                                router.push(`/sales?fromQuotation=${encodeURIComponent(quotation.quotation_number!)}`)
                              }
                            >
                              <ShoppingCart className="mr-2 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                              Convertir a Venta
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuSeparator />

                          <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                              <Printer className="mr-2 h-4 w-4" /> Generar PDFs
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent>
                              <DropdownMenuItem asChild>
                                <EntityQuotationPDFGenerator
                                  quotation={{ ...quotation, fiscal_address: quotation.sales_entities?.fiscal_address || null } as any}
                                  companyInfo={selectedCompany as any}
                                />
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <PrivateQuotationPDFGenerator
                                  quotation={{ ...quotation, fiscal_address: quotation.sales_entities?.fiscal_address || null } as any}
                                  companyInfo={selectedCompany as any}
                                />
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <QuotationPDFGenerator quotation={quotation as any} companyInfo={selectedCompany as any} />
                              </DropdownMenuItem>
                            </DropdownMenuSubContent>
                          </DropdownMenuSub>

                          {canModify && (quotation.status === "draft" || quotation.status === "rejected") &&
                            (quotation.created_by === user?.id || canViewAllQuotations) && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => { setQuotationToDelete(quotation); setShowDeleteDialog(true); }} className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-900/20">
                                  <Trash2 className="mr-2 h-4 w-4" /> Eliminar
                                </DropdownMenuItem>
                              </>
                            )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {quotationStages.map((st) => {
              const items = visibleQuotations.filter((q) => q.status === st.id)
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
                      Sin cotizaciones
                    </div>
                  ) : (
                    items.map((quotation) => {
                      const d = getQuotationDisplayData(quotation)
                      return (
                        <div
                          key={quotation.id}
                          onClick={() => { setSelectedQuotation(quotation); setShowDetailsDialog(true); }}
                          className="cursor-pointer rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-foreground space-y-2"
                        >
                          <p className="text-sm font-semibold text-foreground line-clamp-2">{quotation.entity_name}</p>
                          <p className="text-xs text-muted-foreground truncate">{d.productDescription}</p>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-sm font-bold tabular-nums text-foreground">
                              S/ {d.totalAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                            </span>
                            <span className="text-xs text-muted-foreground">Ver ›</span>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              )
            })}
          </div>
        )}
        <div className="mt-4">
          <CommercialPagination label="cotizaciones" {...pagination} />
        </div>
      </motion.div>

      {/* Dialogs */}

      {/* New Quotation Dialog */}
      <Dialog
        open={showNewQuotationDialog}
        onOpenChange={(open) => {
          setShowNewQuotationDialog(open)
          if (!open) setDuplicateTemplate(null)
        }}
      >
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{duplicateTemplate ? "Duplicar Cotización" : "Crear Nueva Cotización"}</DialogTitle>
            <DialogDescription>
              {duplicateTemplate
                ? `Crea una nueva versión a partir de ${duplicateTemplate.sourceQuotationNumber || "la cotización seleccionada"}`
                : "Completa todos los campos para crear una nueva cotización"}
            </DialogDescription>
          </DialogHeader>
          {showNewQuotationDialog && (
            <MultiProductQuotationForm
                  key={JSON.stringify([user?.id, companyId])}
              initialTemplate={duplicateTemplate}
              onSuccess={() => {
                setShowNewQuotationDialog(false)
                setDuplicateTemplate(null)
                pagination.onChange(1)
                if (companyId) {
                  refresh()
                }
              }}
              onCancel={() => {
                setShowNewQuotationDialog(false)
                setDuplicateTemplate(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Content Dialog */}
      <Dialog open={showEditContentDialog} onOpenChange={setShowEditContentDialog}>
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Editar Cotización</DialogTitle>
            <DialogDescription>
              Modifica el contenido de la cotización: {editingQuotationContent?.quotation_number || `#${editingQuotationContent?.id.slice(0, 8)}`}
            </DialogDescription>
          </DialogHeader>
          {editingQuotationContent && (
            <MultiProductQuotationEditForm
              quotation={editingQuotationContent as any}
              onSuccess={() => {
                setShowEditContentDialog(false)
                setEditingQuotationContent(null)
                if (companyId) {
                  refresh()
                }
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Status Dialog */}
      <Dialog open={showEditStatusDialog} onOpenChange={setShowEditStatusDialog}>
        <DialogContent className="atlas-dialog max-w-md">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle>Cambiar Estado</DialogTitle>
            <DialogDescription>Selecciona el nuevo estado para la cotización.</DialogDescription>
          </DialogHeader>
          <div className="atlas-dialog-body space-y-2">
            {["draft", "sent", "approved", "rejected", "expired"].map((status) => (
              <Button
                key={status}
                variant="outline"
                onClick={() => setNewStatus(status)}
                className={cn(
                  "w-full justify-start h-11 rounded-xl",
                  newStatus === status ? "border-primary bg-accent text-primary" : "",
                )}
              >
                {getStatusBadge(status)}
              </Button>
            ))}
          </div>
          <div className="atlas-dialog-footer flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowEditStatusDialog(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={updateQuotationStatus}>
              Confirmar Cambio
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Details Slide-Over Drawer */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="atlas-drawer atlas-drawer-wide">
          <DialogHeader className="atlas-drawer-header">
            <DialogTitle className="flex flex-wrap items-center gap-2 text-lg sm:text-xl font-bold text-foreground">
              <span>Detalles de Cotización</span>
              {selectedQuotation && (
                <Badge variant="outline" className="font-mono text-xs">
                  {selectedQuotation.quotation_number || `#${selectedQuotation.id.slice(0, 8)}`}
                </Badge>
              )}
              {selectedQuotation && getStatusBadge(selectedQuotation.status)}
            </DialogTitle>
            <DialogDescription>
              {selectedQuotation
                ? `Emitida el ${format(new Date(selectedQuotation.quotation_date), "PPP", { locale: es })}`
                : "Información consolidada de la cotización."}
            </DialogDescription>
          </DialogHeader>

          {selectedQuotation && (
            <Tabs defaultValue="details" className="flex-1 min-h-0 flex flex-col">
              <div className="shrink-0 border-b border-border bg-card px-4 sm:px-6 py-2.5">
                <TabsList className={cn("grid w-full", canModify ? "grid-cols-2" : "grid-cols-1")}>
                  <TabsTrigger value="details">
                    <FileText className="h-4 w-4 mr-2" /> Detalles
                  </TabsTrigger>
                  {canModify && (
                    <TabsTrigger value="route">
                      <Route className="h-4 w-4 mr-2" /> Planificar Ruta
                    </TabsTrigger>
                  )}
                </TabsList>
              </div>

              <TabsContent value="details" className="mt-0 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
                {/* Header Summary */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-4 sm:p-5 rounded-xl bg-muted/40 border border-border">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Cliente / Entidad
                    </p>
                    <h3 className="text-lg font-bold text-foreground break-words">
                      {selectedQuotation.entity_name}
                    </h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {format(new Date(selectedQuotation.quotation_date), "PPP", { locale: es })}
                    </p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Cotizado</p>
                    <p className="text-2xl sm:text-3xl font-bold tabular-nums text-primary">
                      S/ {getQuotationDisplayData(selectedQuotation).totalAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>

                {/* Client & Delivery Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                        <Users className="h-4 w-4 text-primary" /> Cliente
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase">Razón Social</Label>
                        <p className="font-medium text-foreground mt-0.5">{selectedQuotation.entity_name}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase">RUC</Label>
                        <p className="font-medium text-foreground font-mono mt-0.5">{selectedQuotation.entity_ruc}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase">Dirección Fiscal</Label>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {selectedQuotation.sales_entities?.fiscal_address || "No especificada"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                        <MapPin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Entrega
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase">Lugar de Entrega</Label>
                        <p className="text-sm text-foreground mt-0.5">{selectedQuotation.delivery_location}</p>
                      </div>
                      {selectedQuotation.route_distance_km != null && (
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div className="p-2.5 bg-muted/40 rounded-lg border border-border">
                            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#F49050]" />
                              Distancia
                            </span>
                            <span className="mt-0.5 block text-sm font-semibold tabular-nums text-foreground">
                              {selectedQuotation.route_distance_km.toFixed(2)} km
                            </span>
                          </div>
                          <div className="p-2.5 bg-muted/40 rounded-lg border border-border">
                            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              Tiempo Est.
                            </span>
                            <span className="mt-0.5 block text-sm font-semibold tabular-nums text-foreground">
                              {selectedQuotation.route_duration_minutes != null
                                ? `${Math.floor(selectedQuotation.route_duration_minutes / 60)}h ${selectedQuotation.route_duration_minutes % 60}m`
                                : "N/A"}
                            </span>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Items List */}
                <Card className="overflow-hidden">
                  <CardHeader className="pb-3 border-b border-border">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                      <Package className="h-4 w-4 text-primary" /> Items (
                      {selectedQuotation.items_count || selectedQuotation.quotation_items?.length || 0})
                    </CardTitle>
                  </CardHeader>
                  <div className="overflow-x-auto atlas-table">
                    <Table>
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead>Producto</TableHead>
                          <TableHead className="text-right">Cantidad</TableHead>
                          <TableHead className="text-right">Unitario</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedQuotation.quotation_items?.map((item, idx) => (
                          <TableRow key={item.id || idx}>
                            <TableCell>
                              <div className="font-medium text-foreground">{item.product_name}</div>
                              <div className="text-xs text-muted-foreground whitespace-pre-wrap">
                                {item.product_description}
                              </div>
                              {item.product_brand && (
                                <Badge variant="outline" className="text-[10px] mt-1">
                                  {item.product_brand}
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums font-medium">{item.quantity}</TableCell>
                            <TableCell className="text-right tabular-nums text-muted-foreground">
                              S/{" "}
                              {(item.offer_unit_price_with_tax || item.platform_unit_price_with_tax).toLocaleString(
                                "es-PE",
                                { minimumFractionDigits: 2 },
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums font-semibold text-foreground">
                              S/{" "}
                              {(item.offer_total_with_tax || item.platform_total).toLocaleString("es-PE", {
                                minimumFractionDigits: 2,
                              })}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Card>

                {/* Commission Info if exists */}
                {(selectedQuotation.contact_person || selectedQuotation.commission_percentage) && (
                  <div className="p-4 rounded-xl bg-accent/55 border border-primary/20 space-y-2.5">
                    <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-primary" /> Datos de Comisión
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                      {selectedQuotation.contact_person && (
                        <div>
                          <span className="text-muted-foreground block text-xs uppercase">Contacto</span>
                          <span className="font-medium text-foreground">{selectedQuotation.contact_person}</span>
                        </div>
                      )}
                      {selectedQuotation.commission_percentage && (
                        <div>
                          <span className="text-muted-foreground block text-xs uppercase">Porcentaje</span>
                          <span className="font-medium tabular-nums text-foreground">
                            {selectedQuotation.commission_percentage}%
                          </span>
                        </div>
                      )}
                      {selectedQuotation.commission_amount && (
                        <div>
                          <span className="text-muted-foreground block text-xs uppercase">Monto Comisión</span>
                          <span className="font-bold tabular-nums text-foreground">
                            S/ {selectedQuotation.commission_amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="route" className="mt-0 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5">
                <RoutePlanner
                  quotationId={selectedQuotation.id}
                  initialOrigin={selectedQuotation.route_origin_address ?? ""}
                  initialDestination={
                    selectedQuotation.route_destination_address ?? selectedQuotation.delivery_location
                  }
                  key={selectedQuotation.id}
                  onRouteSaved={handleRouteUpdated}
                  readOnly={isReadOnlyYear}
                />
              </TabsContent>
            </Tabs>
          )}
          <div className="atlas-drawer-footer flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setShowDetailsDialog(false)}>
              Cerrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <DeleteConfirmationDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        onConfirm={handleDeleteQuotation}
        title="Eliminar Cotización"
        description="¿Estás seguro de que quieres eliminar esta cotización? Esta acción no se puede deshacer."
        itemName={quotationToDelete?.quotation_number || `#${quotationToDelete?.id.slice(0, 8)}`}
        isDeleting={isDeleting}
      />
    </motion.div>
  )
}
