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
  const [inspectedQuotationId, setInspectedQuotationId] = useState<string | null>(null)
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
  const inspectedQuotation =
    visibleQuotations.find((q) => q.id === inspectedQuotationId) ?? visibleQuotations[0] ?? null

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
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-foreground flex items-center gap-3 atlas-heading">
            <FileText className="h-10 w-10 shrink-0 rounded-xl bg-accent p-2 text-primary" />
            Cotizaciones
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">
            Gestiona propuestas y presupuestos
            {!canViewAllQuotations && <span className="ml-2 text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full dark:bg-amber-900/30 dark:text-amber-300">Mis Cotizaciones</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="w-[120px] rounded-xl bg-card border-input">
              <SelectValue placeholder="Año" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {fiscalYears().map(year => <SelectItem key={year} value={year}>{year}</SelectItem>)}
            </SelectContent>
          </Select>

          {canModify && selectedYear === fiscalYear() && (
            <Button
              onClick={() => setShowNewQuotationDialog(true)}
              className="rounded-full px-5"
            >
              <Plus className="h-4 w-4 mr-2" /> Nueva Cotización
            </Button>
          )}
        </div>
      </motion.div>

      {/* Stats */}
      <Workbench title="Cotizaciones" summary={
        <motion.div variants={itemVariants} className="atlas-metrics">
            {[
              { label: "Total Cotizaciones", value: stats.totalQuotations, icon: FileText, iconClass: "text-primary" },
              { label: "Monto Cotizado", value: `S/ ${stats.totalQuotedAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`, icon: DollarSign, iconClass: "text-emerald-600 dark:text-emerald-400" },
              { label: "Ticket Promedio", value: `S/ ${stats.averageQuotation.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`, icon: TrendingUp, iconClass: "text-foreground" },
              { label: "Aprobadas", value: stats.approvedQuotations, icon: CheckCircle2, iconClass: "text-amber-600 dark:text-amber-400" }
            ].map((stat, i) => (
              <Card key={i} className="bg-card">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{stat.label}</p>
                    <h3 className="text-xl font-bold tabular-nums text-foreground mt-1 truncate">{summary ? stat.value : "—"}</h3>
                  </div>
                  <div className={`p-2 rounded-lg border border-border bg-background shrink-0 ${stat.iconClass}`}>
                    <stat.icon className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </motion.div>
      }>
        {/* Toolbar & Search */}
        <motion.div variants={itemVariants}>
          <Card className="bg-card overflow-hidden">
            <CardContent className="p-3.5 sm:p-4 bg-card flex flex-col gap-3">
              <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
                <div className="relative w-full md:max-w-md group flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <Input
                      placeholder="Buscar por cliente, RUC, número..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 h-9 bg-background border-input"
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
                      <X className="h-3.5 w-3.5 mr-1" /> Limpiar
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline font-mono text-[11px] text-muted-foreground">
                    {visibleQuotations.length} en vista
                  </span>
                  <Button variant="outline" size="sm" onClick={refresh} disabled={loading} className="h-9">
                    <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", loading && "animate-spin")} />
                    Actualizar
                  </Button>
                </div>
              </div>

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-border pt-3">
                {[
                  { value: "all", label: "Todas" },
                  { value: "draft", label: "Borrador" },
                  { value: "sent", label: "Enviada" },
                  { value: "approved", label: "Aprobada" },
                  { value: "rejected", label: "Rechazada" },
                  { value: "expired", label: "Vencida" },
                ].map((pill) => {
                  const active = statusFilter === pill.value
                  return (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => setStatusFilter(pill.value)}
                      className={cn(
                        "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                      )}
                    >
                      {pill.label}
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Quotations Master-Detail Split View */}
        <motion.div variants={itemVariants}>
          {failed ? (
            <Card role="alert" className="p-6 text-center">
              No se pudieron cargar las cotizaciones.
              <Button className="ml-3" variant="outline" onClick={refresh}>Reintentar</Button>
            </Card>
          ) : loading ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          ) : visibleQuotations.length === 0 ? (
            <Card className="bg-card p-12 text-center">
              <div className="flex flex-col items-center justify-center gap-3">
                <div className="p-3 bg-muted rounded-full">
                  <FileText className="h-7 w-7 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">No se encontraron cotizaciones</h3>
                <p className="text-sm text-muted-foreground">Intenta ajustar tu búsqueda o filtro de estado.</p>
                {statusFilter !== "all" && (
                  <Button variant="outline" size="sm" onClick={() => setStatusFilter("all")}>
                    Ver todas las cotizaciones
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <div className="atlas-split">
              <div className="min-w-0">
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  <div className="hidden sm:grid sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-border bg-muted/50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span>Cliente y referencia</span>
                    <span>Producto</span>
                    <span className="text-right">Importe</span>
                    <span className="text-right">Acciones</span>
                  </div>

                  <div className="divide-y divide-border">
                    {visibleQuotations.map((quotation) => {
                      const displayData = getQuotationDisplayData(quotation)
                      const hasRoute = quotation.route_distance_km && quotation.route_distance_km > 0
                      const isInspected = inspectedQuotation?.id === quotation.id

                      return (
                        <div
                          key={quotation.id}
                          onClick={() => setInspectedQuotationId(quotation.id)}
                          className={cn(
                            "group cursor-pointer border-l-2 px-4 py-3.5 transition-colors",
                            isInspected
                              ? "border-l-primary bg-accent/45"
                              : "border-l-transparent bg-card hover:bg-muted/40",
                          )}
                        >
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto_auto] sm:items-center">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11px] font-medium text-primary">
                                  {quotation.quotation_number || `#${quotation.id.slice(0, 8)}`}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  · {format(new Date(quotation.quotation_date), "dd MMM yyyy", { locale: es })}
                                </span>
                              </div>
                              <h3 className="truncate text-sm font-semibold text-foreground" title={quotation.entity_name}>
                                {quotation.entity_name}
                              </h3>
                              <p className="truncate font-mono text-[11px] text-muted-foreground">
                                {quotation.entity_ruc}
                              </p>
                            </div>

                            <div className="min-w-0 space-y-0.5">
                              <p className="line-clamp-1 text-xs font-medium text-foreground" title={displayData.productDescription}>
                                {displayData.productDescription}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {displayData.quantity}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {getStatusBadge(quotation.status)}
                                {hasRoute && (
                                  <Badge
                                    variant="outline"
                                    className="flex gap-1 rounded border-emerald-300/70 bg-emerald-50 text-[10px] text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                                  >
                                    <Route className="h-3 w-3" /> {quotation.route_distance_km?.toFixed(1)} km
                                  </Badge>
                                )}
                              </div>
                            </div>

                            <div className="sm:text-right">
                              <p className="font-mono text-sm font-bold tabular-nums text-foreground">
                                S/ {displayData.totalAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                              </p>
                            </div>

                            <div
                              className="flex items-center sm:justify-end"
                              onClick={(e) => e.stopPropagation()}
                            >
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
                                      <Copy className="mr-2 h-4 w-4 text-primary" />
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
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div className="mt-4">
                  <CommercialPagination label="cotizaciones" {...pagination} />
                </div>
              </div>

              {/* Sticky Key-Value Inspector */}
              {inspectedQuotation && (() => {
                const inspectedData = getQuotationDisplayData(inspectedQuotation)
                return (
                  <aside className="atlas-split-inspector">
                    <Card className="overflow-hidden border-border bg-card">
                      <div className="border-b border-border bg-muted/35 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {inspectedQuotation.quotation_number || `#${inspectedQuotation.id.slice(0, 8)}`}
                          </span>
                          {getStatusBadge(inspectedQuotation.status)}
                        </div>
                        <h3 className="mt-2 text-base font-bold leading-snug text-foreground">
                          {inspectedQuotation.entity_name}
                        </h3>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          RUC {inspectedQuotation.entity_ruc}
                        </p>
                      </div>

                      <div className="border-b border-border px-4 py-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Total Cotizado
                        </p>
                        <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-foreground">
                          S/ {inspectedData.totalAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                        </p>
                      </div>

                      <div className="divide-y divide-border/70 px-4 text-xs">
                        {[
                          ["Fecha", format(new Date(inspectedQuotation.quotation_date), "dd MMM yyyy", { locale: es })],
                          ["Items", String(inspectedQuotation.items_count || inspectedQuotation.quotation_items?.length || 0)],
                          ["Entrega", inspectedQuotation.delivery_location || "No especificada"],
                          [
                            "Ruta",
                            inspectedQuotation.route_distance_km != null
                              ? `${inspectedQuotation.route_distance_km.toFixed(1)} km${
                                  inspectedQuotation.route_duration_minutes != null
                                    ? ` · ${Math.floor(inspectedQuotation.route_duration_minutes / 60)}h ${inspectedQuotation.route_duration_minutes % 60}m`
                                    : ""
                                }`
                              : "Sin calcular",
                          ],
                          [
                            "Comisión",
                            inspectedQuotation.commission_amount
                              ? `S/ ${inspectedQuotation.commission_amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`
                              : "—",
                          ],
                        ].map(([label, val]) => (
                          <div key={label} className="grid grid-cols-[84px_minmax(0,1fr)] gap-2 py-2.5">
                            <span className="font-medium text-muted-foreground">{label}</span>
                            <span className="break-words text-right font-medium text-foreground">{val}</span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2 border-t border-border bg-muted/25 p-3.5">
                        <Button
                          size="sm"
                          onClick={() => { setSelectedQuotation(inspectedQuotation); setShowDetailsDialog(true); }}
                          className="h-8 w-full text-xs"
                        >
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                          Ver Detalles y Ruta
                        </Button>
                        <div className="flex flex-wrap gap-1.5">
                          {canModify && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={duplicatingId === inspectedQuotation.id}
                              onClick={() => void handleDuplicateQuotation(inspectedQuotation)}
                              className="h-7 px-2 text-[11px]"
                            >
                              <Copy className="mr-1 h-3 w-3 text-primary" />
                              Duplicar Cotización
                            </Button>
                          )}
                          {canModify && inspectedQuotation.status === "approved" && inspectedQuotation.quotation_number && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                router.push(`/sales?fromQuotation=${encodeURIComponent(inspectedQuotation.quotation_number!)}`)
                              }
                              className="h-7 border-emerald-300/70 px-2 text-[11px] text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800/70 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                            >
                              <ShoppingCart className="mr-1 h-3 w-3" />
                              Convertir a Venta
                            </Button>
                          )}
                          {canModify && (canViewAllQuotations || inspectedQuotation.created_by === user?.id) && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingQuotation(inspectedQuotation)
                                setNewStatus(inspectedQuotation.status)
                                setShowEditStatusDialog(true)
                              }}
                              className="h-7 px-2 text-[11px]"
                            >
                              <Clock className="mr-1 h-3 w-3" /> Estado
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  </aside>
                )
              })()}
            </div>
          )}
        </motion.div>
      </Workbench>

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
                          <div className="p-2.5 bg-emerald-500/10 rounded-lg border border-emerald-500/25">
                            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold block">
                              Distancia
                            </span>
                            <span className="text-sm font-semibold tabular-nums text-foreground">
                              {selectedQuotation.route_distance_km.toFixed(2)} km
                            </span>
                          </div>
                          <div className="p-2.5 bg-blue-500/10 rounded-lg border border-blue-500/25">
                            <span className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold block">
                              Tiempo Est.
                            </span>
                            <span className="text-sm font-semibold tabular-nums text-foreground">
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
