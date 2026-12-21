"use client"

import { readBoard, readDelivery } from "@/lib/logistics"
import { CommercialPagination } from "@/components/commercial-pagination"
import { moveDelivery } from "@/lib/stable-writes"
import { fiscalYear, fiscalYears, isClosedYear } from "@/lib/fiscal-year"
import { usePersistedState } from "@/hooks/use-persisted-state"
import { getCommercialPermissions, getDeliveryStatusLabel } from "@/lib/role-capabilities"
import { OperationDossierDialog } from "@/components/operations/operation-dossier-dialog"

import type React from "react"

import { useState, useEffect, useCallback, useMemo, useRef, memo } from "react"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { useRoleAccess } from "@/hooks/use-role-access"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertTriangle,
  Package,
  DollarSign,
  Clock,
  CheckCircle,
  Truck,
  ArrowRight,
  RefreshCw,
  Eye,
  Edit,
  Info,
  Calendar,
  User,
  MapPin,
  Package2,
  Maximize2,
  FileCheck,
  FileText,
  History,
  XCircle,
  LayoutGrid,
  List,
} from "lucide-react"
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd"
import { DeliveryAttachments } from "@/components/deliveries/delivery-attachments"
import { DeliveryDocumentsLink } from "@/components/deliveries/delivery-documents-link"
import { motion, AnimatePresence } from "framer-motion"

interface Delivery {
  id: string
  sale_id: string
  delivery_status: string
  tracking_number?: string | null
  estimated_delivery_date?: string | null
  actual_delivery_date?: string | null
  notes?: string | null
  assigned_to?: string | null
  created_at: string
  updated_at: string
  sales: {
    id: string
    company_id: string
    sale_number?: string
    sale_date: string
    entity_name: string
    entity_ruc: string
    quotation_code: string
    total_sale: number
    sale_status: string
    ocam?: string | null
    is_multi_product?: boolean
    items_count?: number
    final_destination?: string | null
    delivery_start_date?: string | null
    delivery_end_date?: string | null
    warehouse_manager?: string | null
    profiles?: {
      full_name: string
    }
    sale_items?: {
      product_name: string
      product_brand?: string | null
      product_code?: string | null
      product_description?: string | null
      quantity: number
    }[]
  }
  assigned_user?: {
    full_name: string
  }
  delivery_attachments?: {
    id: string
    file_name: string
    file_url: string
    file_size?: number
    file_type?: string
    created_at: string
  }[]
  delivery_documents?: {
    id: string
    document_id: string
    document: {
      id: string
      title: string
      document_number: string
      status: string
    }
  }[]
  delivery_status_history?: {
    id: string
    delivery_id: string
    previous_status: string | null
    new_status: string
    changed_at: string
    changed_by?: string | null
    changed_by_user?: {
      full_name: string
    }
  }[]
}

interface KanbanColumn {
  id: string
  title: string
  deliveryStatus: string
  color: string
  icon: React.ComponentType<any>
  deliveries: Delivery[]
}

const KANBAN_COLUMNS: Omit<KanbanColumn, "deliveries">[] = [
  {
    id: "entrega-pendiente",
    title: "Entrega Pendiente",
    deliveryStatus: "pending",
    color: "bg-yellow-50/50 border-yellow-200/50 dark:bg-yellow-950/10 dark:border-yellow-800/50",
    icon: Clock,
  },
  {
    id: "en-preparacion",
    title: "En Preparación",
    deliveryStatus: "preparing",
    color: "bg-blue-50/50 border-blue-200/50 dark:bg-blue-950/10 dark:border-blue-800/50",
    icon: Package,
  },
  {
    id: "enviado",
    title: "Enviado",
    deliveryStatus: "shipped",
    color: "bg-purple-50/50 border-purple-200/50 dark:bg-purple-950/10 dark:border-purple-800/50",
    icon: Truck,
  },
  {
    id: "entregado",
    title: "Entregado",
    deliveryStatus: "delivered",
    color: "bg-green-50/50 border-green-200/50 dark:bg-green-950/10 dark:border-green-800/50",
    icon: CheckCircle,
  },
  {
    id: "guia-firmada",
    title: "Guía Firmada",
    deliveryStatus: "signed_guide",
    color: "bg-emerald-50/50 border-emerald-300/50 dark:bg-emerald-950/20 dark:border-emerald-700/50",
    icon: FileCheck,
  },
]

const DeliveryDetailsDialog = memo(
  ({
    delivery,
    open,
    onClose,
    onOpenDossier,
  }: {
    delivery: Delivery | null
    open: boolean
    onClose: () => void
    onOpenDossier?: (saleId: string) => void
  }) => {
    if (!delivery) return null

    const parseDate = (dateString: string) => {
      if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
        const [year, month, day] = dateString.split("-").map(Number)
        return new Date(year, month - 1, day)
      }
      return new Date(dateString)
    }

    const statusToLabel = (status: string) => {
      const map: Record<string, string> = {
        pending: "Entrega Pendiente",
        preparing: "En Preparación",
        shipped: "Enviado",
        delivered: "Entregado",
        signed_guide: "Guía Firmada",
        cancelled: "Cancelado", // Added cancelled status
      }
      return map[status] || status
    }

    const statusToColor = (status: string) => {
      const map: Record<string, string> = {
        pending: "bg-yellow-100 text-yellow-800",
        preparing: "bg-blue-100 text-blue-800",
        shipped: "bg-purple-100 text-purple-800",
        delivered: "bg-green-100 text-green-800",
        signed_guide: "bg-emerald-100 text-emerald-800",
        cancelled: "bg-red-100 text-red-800", // Added cancelled status color
      }
      return map[status] || "bg-gray-100 text-gray-800"
    }

    return (
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="atlas-dialog max-w-2xl">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle className="flex flex-wrap items-center gap-2 text-lg sm:text-xl">
              <span>Detalles de Entrega</span>
              <Badge variant="outline" className="font-mono text-xs">
                #{delivery.sales.sale_number || "N/A"}
              </Badge>
              <Badge
                variant="outline"
                className={
                  delivery.delivery_status === "signed_guide"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                    : delivery.delivery_status === "cancelled"
                      ? "bg-destructive/10 text-destructive border-destructive/25"
                      : "bg-muted text-muted-foreground border-border"
                }
              >
                {getDeliveryStatusLabel(delivery.delivery_status)}
              </Badge>
            </DialogTitle>
            <DialogDescription>
              {delivery.sales.entity_name} · RUC {delivery.sales.entity_ruc}
            </DialogDescription>
          </DialogHeader>

          <div className="atlas-dialog-body space-y-5">
            {/* Información de la Venta */}
            <section className="rounded-xl border border-border bg-muted/35 p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Información de la Venta
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Cliente</p>
                  <p className="font-medium text-foreground">{delivery.sales.entity_name}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">RUC</p>
                  <p className="font-mono font-medium text-foreground">{delivery.sales.entity_ruc}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Fecha de Venta</p>
                  <p className="font-medium tabular-nums text-foreground">
                    {format(parseDate(delivery.sales.sale_date), "dd/MM/yyyy", { locale: es })}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Total</p>
                  <p className="font-semibold tabular-nums text-foreground">
                    S/ {delivery.sales.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Estado de Venta</p>
                  <Badge variant="outline" className="bg-card mt-0.5">
                    {delivery.sales.sale_status}
                  </Badge>
                </div>
                {(delivery.sales.ocam || delivery.sales.warehouse_manager) && (
                  <div className="flex flex-wrap items-start gap-2 pt-1">
                    {delivery.sales.ocam && (
                      <Badge
                        variant="outline"
                        className="bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300 font-mono text-xs"
                      >
                        OCAM: {delivery.sales.ocam}
                      </Badge>
                    )}
                    {delivery.sales.warehouse_manager && (
                      <Badge
                        variant="outline"
                        className="bg-blue-500/10 border-blue-500/25 text-blue-700 dark:text-blue-300 text-xs"
                      >
                        Almacén: {delivery.sales.warehouse_manager}
                      </Badge>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Dirección y Plazo */}
            {(delivery.sales.final_destination || delivery.sales.delivery_start_date || delivery.sales.delivery_end_date) && (
              <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                {delivery.sales.final_destination && (
                  <div className="space-y-1">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      Dirección de Entrega
                    </h3>
                    <p className="text-sm text-foreground">{delivery.sales.final_destination}</p>
                  </div>
                )}

                {(delivery.sales.delivery_start_date || delivery.sales.delivery_end_date) && (
                  <div
                    className={
                      delivery.sales.final_destination ? "pt-3 border-t border-border space-y-2" : "space-y-2"
                    }
                  >
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Plazo de Entrega
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      {delivery.sales.delivery_start_date && (
                        <div>
                          <p className="text-xs text-muted-foreground">Fecha de Inicio</p>
                          <p className="font-medium tabular-nums text-primary">
                            {format(parseDate(delivery.sales.delivery_start_date), "dd/MM/yyyy", { locale: es })}
                          </p>
                        </div>
                      )}
                      {delivery.sales.delivery_end_date && (
                        <div>
                          <p className="text-xs text-muted-foreground">Fecha de Fin</p>
                          <p className="font-medium tabular-nums text-primary">
                            {format(parseDate(delivery.sales.delivery_end_date), "dd/MM/yyyy", { locale: es })}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Productos */}
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Package2 className="h-3.5 w-3.5" />
                Productos ({delivery.sales.sale_items?.length || 0})
              </h3>
              <div className="space-y-2">
                {delivery.sales.sale_items?.map((item, index) => (
                  <div
                    key={index}
                    className="flex flex-wrap justify-between items-start gap-2 p-3.5 bg-muted/35 border border-border rounded-xl"
                  >
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <p className="font-medium text-sm text-foreground">{item.product_name}</p>
                      {item.product_code && (
                        <p className="text-xs text-muted-foreground">
                          Código: <span className="font-mono bg-card border border-border px-1.5 py-0.5 rounded">{item.product_code}</span>
                        </p>
                      )}
                      {item.product_brand && (
                        <p className="text-xs text-muted-foreground">Marca: {item.product_brand}</p>
                      )}
                      {item.product_description && (
                        <p className="text-xs text-muted-foreground">{item.product_description}</p>
                      )}
                    </div>
                    <Badge variant="outline" className="bg-card tabular-nums shrink-0">
                      Cant: {item.quantity}
                    </Badge>
                  </div>
                )) || (
                  <p className="text-sm text-muted-foreground text-center py-6 rounded-xl border border-dashed border-border">
                    No hay productos registrados
                  </p>
                )}
              </div>
            </section>

            {/* Información de Entrega */}
            <section className="rounded-xl border border-border bg-muted/35 p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Información de Entrega
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Estado</p>
                  <Badge
                    variant="outline"
                    className={
                      delivery.delivery_status === "signed_guide"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 mt-0.5"
                        : delivery.delivery_status === "cancelled"
                          ? "bg-destructive/10 text-destructive border-destructive/25 mt-0.5"
                          : "bg-card mt-0.5"
                    }
                  >
                    {getDeliveryStatusLabel(delivery.delivery_status)}
                  </Badge>
                </div>
                {delivery.tracking_number && (
                  <div>
                    <p className="text-xs text-muted-foreground">Tracking</p>
                    <p className="font-mono text-sm text-foreground">{delivery.tracking_number}</p>
                  </div>
                )}
                {delivery.actual_delivery_date && (
                  <div>
                    <p className="text-xs text-muted-foreground">Fecha de Entrega</p>
                    <p className="font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                      {format(parseDate(delivery.actual_delivery_date), "dd/MM/yyyy", { locale: es })}
                    </p>
                  </div>
                )}
                {delivery.assigned_user?.full_name && (
                  <div>
                    <p className="text-xs text-muted-foreground">Asignado a</p>
                    <p className="font-medium text-foreground">{delivery.assigned_user.full_name}</p>
                  </div>
                )}
              </div>
              {delivery.notes && (
                <div className="pt-2 border-t border-border">
                  <p className="text-xs text-muted-foreground mb-1">Notas</p>
                  <p className="text-sm text-foreground bg-card border border-border p-3 rounded-lg">
                    {delivery.notes}
                  </p>
                </div>
              )}
            </section>

            {/* Historial de Estados */}
            {delivery.delivery_status_history && delivery.delivery_status_history.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" />
                  Historial de Estados
                </h3>
                <div className="relative border-l-2 border-border ml-2.5 space-y-3">
                  {[...delivery.delivery_status_history]
                    .sort((a, b) => new Date(a.changed_at).getTime() - new Date(b.changed_at).getTime())
                    .map((entry) => (
                      <div key={entry.id} className="ml-5 relative">
                        <div
                          className={`absolute -left-[27px] top-1 w-3 h-3 rounded-full ring-4 ring-card ${statusToColor(entry.new_status)}`}
                        />
                        <div className="flex flex-col">
                          <p className="text-sm font-medium text-foreground">
                            {entry.previous_status ? (
                              <>
                                {statusToLabel(entry.previous_status)} →{" "}
                                <span className="font-semibold">{statusToLabel(entry.new_status)}</span>
                              </>
                            ) : (
                              <span className="font-semibold">Inicio: {statusToLabel(entry.new_status)}</span>
                            )}
                          </p>
                          <p className="text-xs tabular-nums text-muted-foreground">
                            {format(parseDate(entry.changed_at), "dd/MM/yyyy HH:mm", { locale: es })}
                            {entry.changed_by_user?.full_name && ` · ${entry.changed_by_user.full_name}`}
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
              </section>
            )}
          </div>

          <div className="atlas-dialog-footer flex flex-wrap items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cerrar
            </Button>
            {onOpenDossier && (
              <Button type="button" size="sm" onClick={() => onOpenDossier(delivery.sale_id)} className="gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                Ver Expediente
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    )
  },
)

const DeliveryCard = memo(
  ({
    delivery,
    index,
    canEditDeliveryStatus,
    getProductDisplayName,
    canViewAllSales,
    onEditDelivery,
    onViewDetails,
    isDraggable = true,
    onMoveCard,
  }: {
    delivery: Delivery
    index: number
    canEditDeliveryStatus: boolean
    getProductDisplayName: (delivery: Delivery) => string
    canViewAllSales: boolean
    onEditDelivery: (delivery: Delivery) => void
    onViewDetails: (delivery: Delivery) => void
    isDraggable?: boolean
    onMoveCard: (deliveryId: string, newStatus: string) => Promise<void>
  }) => {
    const isDelivered = delivery.delivery_status === "delivered"
    const isSignedGuide = delivery.delivery_status === "signed_guide"
    const isCancelled = delivery.delivery_status === "cancelled"

    const parseDate = (dateString: string) => {
      if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
        const [year, month, day] = dateString.split("-").map(Number)
        return new Date(year, month - 1, day)
      }
      return new Date(dateString)
    }

    const cardColorClass = isCancelled
      ? "bg-red-50/50 dark:bg-red-950/10 border-red-200/60 dark:border-red-800/60 hover:border-red-300 dark:hover:border-red-700"
      : isSignedGuide
        ? "bg-emerald-50/50 dark:bg-emerald-950/10 border-emerald-200/60 dark:border-emerald-800/60 hover:border-emerald-300 dark:hover:border-emerald-700"
        : isDelivered
          ? "bg-green-50/50 dark:bg-green-950/10 border-green-200/60 dark:border-green-800/60 hover:border-green-300 dark:hover:border-green-700"
          : "bg-white/80 dark:bg-slate-900/80 border-slate-200/60 dark:border-slate-700/60 hover:border-indigo-300 dark:hover:border-indigo-700"

    const cardContent = (provided?: any, snapshot?: any) => (
      <div
        ref={provided?.innerRef}
        {...(provided?.draggableProps || {})}
        {...(provided?.dragHandleProps || {})}
        className={`group relative mb-3 rounded-2xl border backdrop-blur-xl transition-all duration-300 ease-out will-change-transform max-w-full overflow-hidden ${snapshot?.isDragging
          ? "shadow-2xl scale-105 z-50 bg-white/95 dark:bg-slate-900/95 border-primary/50 ring-2 ring-primary/20"
          : "hover:shadow-xl hover:shadow-slate-200/40 dark:hover:shadow-slate-900/40 hover:-translate-y-1 shadow-sm"
          } ${!canEditDeliveryStatus || !isDraggable ? "cursor-default" : "cursor-grab active:cursor-grabbing"} ${cardColorClass}`}
        style={provided?.draggableProps?.style}
      >
        {/* Decorative Gradient Background on Hover */}
        <div className={`absolute inset-0 bg-gradient-to-br from-white/0 to-white/0 group-hover:from-indigo-500/5 group-hover:to-purple-500/5 transition-all duration-500`} />

        <div className={`relative ${isDelivered && !isSignedGuide ? "p-3 sm:p-4" : "p-4 sm:p-5"}`}>
          {/* Header: Sale Number & Date */}
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`h-8 w-8 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center shadow-inner flex-shrink-0 ${isCancelled ? "bg-red-100 dark:bg-red-900/30 text-red-600" :
                isSignedGuide ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600" :
                  isDelivered ? "bg-green-100 dark:bg-green-900/30 text-green-600" :
                    "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/30 group-hover:text-indigo-600 transition-colors"
                }`}>
                <Package2 className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-sm sm:text-base text-foreground leading-tight">
                  #{delivery.sales.sale_number || "S/N"}
                </h4>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Badge variant="outline" className="text-[10px] h-4 px-1.5 bg-card border-border text-slate-500">
                    {format(parseDate(delivery.sales.sale_date), "dd MMM", { locale: es })}
                  </Badge>
                  {delivery.sales.ocam && (
                    <Badge variant="secondary" className="text-[10px] h-4 px-1.5 bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-300 border-0">
                      OCAM
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-1">
              {/* Actions */}
              <div className="flex bg-muted rounded-lg p-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 rounded-md hover:bg-white dark:hover:bg-slate-700 hover:text-indigo-600 hover:shadow-sm transition-all"
                  onClick={(e) => { e.stopPropagation(); onEditDelivery(delivery); }}
                  title={canEditDeliveryStatus ? "Editar" : "Consultar adjuntos"}
                >
                  <Edit className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 rounded-md hover:bg-white dark:hover:bg-slate-700 hover:text-indigo-600 hover:shadow-sm transition-all"
                  onClick={(e) => { e.stopPropagation(); onViewDetails(delivery); }}
                  title="Ver Detalles"
                >
                  <Maximize2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>

          {/* Content: Client & Details */}
          <div className="space-y-2 mb-3">
            <div className="flex items-start gap-2 text-sm text-muted-foreground group/item">
              <User className="h-4 w-4 text-slate-400 group-hover/item:text-indigo-500 transition-colors flex-shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-medium truncate leading-tight">{delivery.sales.entity_name}</p>
                <p className="text-[10px] text-slate-400 font-mono mt-0.5">RUC: {delivery.sales.entity_ruc}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-sm text-muted-foreground group/item">
              <DollarSign className="h-4 w-4 text-slate-400 group-hover/item:text-emerald-500 transition-colors flex-shrink-0" />
              <span className="font-semibold text-foreground">
                S/ {delivery.sales.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
              </span>
            </div>

            {delivery.sales.final_destination && (
              <div className="flex items-start gap-2 text-xs text-muted-foreground group/item">
                <MapPin className="h-3.5 w-3.5 text-slate-400 group-hover/item:text-red-500 transition-colors flex-shrink-0 mt-0.5" />
                <p className="truncate leading-relaxed">{delivery.sales.final_destination}</p>
              </div>
            )}
          </div>

          {/* Footer: Tags & Status */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-700/50 mt-2">
            <div className="flex items-center gap-2">
              {delivery.sales.warehouse_manager && (
                <div className="flex items-center gap-1.5 text-[10px] px-2 py-1 rounded-full bg-muted text-slate-500 border border-slate-100 dark:border-slate-800">
                  <User className="h-3 w-3" />
                  <span className="truncate max-w-[80px]">{delivery.sales.warehouse_manager}</span>
                </div>
              )}
            </div>

            {delivery.actual_delivery_date && (
              <Badge variant="outline" className={`text-[10px] font-medium border-0 ${isSignedGuide ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" :
                "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                }`}>
                {isSignedGuide ? "Firmado: " : "Entregado: "}
                {format(parseDate(delivery.actual_delivery_date), "dd/MM", { locale: es })}
              </Badge>
            )}
          </div>

          {canEditDeliveryStatus && !isSignedGuide && !isCancelled && (
            <div
              className="pt-2 border-t border-slate-100 dark:border-slate-700/50 mt-2"
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <Label className="text-[10px] text-muted-foreground mb-1 block">
                Estado: <span className="font-semibold text-foreground">{getDeliveryStatusLabel(delivery.delivery_status)}</span> · Mover a:
              </Label>
              <Select value={delivery.delivery_status} onValueChange={(value) => onMoveCard(delivery.id, value)}>
                <SelectTrigger className="h-8 text-xs focus-visible:ring-2 focus-visible:ring-indigo-500" aria-label="Cambiar estado de entrega">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KANBAN_COLUMNS.map(
                    (
                      col,
                    ) => (
                      <SelectItem key={col.deliveryStatus} value={col.deliveryStatus} className="text-xs">
                        <div className="flex items-center gap-2">
                          <col.icon className="h-3 w-3" />
                          {col.title}
                        </div>
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </div>
    )

    if (isDraggable) {
      return (
        <Draggable
          key={delivery.id}
          draggableId={delivery.id}
          index={index}
          isDragDisabled={!canEditDeliveryStatus || isSignedGuide || isCancelled}
        >
          {(provided, snapshot) => cardContent(provided, snapshot)}
        </Draggable>
      )
    }

    return cardContent()
  },
)

export default function SalesKanbanPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [selectedYear, setSelectedYear] = useState(() => fiscalYear())
  const company = user?.role === "admin" ? selectedCompany?.id : user?.company_id
  const [viewMode, setViewMode] = usePersistedState<"board" | "list">(
    "kanban.viewMode",
    "board",
    user?.id,
    company,
  )
  return <DeliveryBoard key={JSON.stringify([user?.id, user?.role, user?.department_id, company, selectedYear])}
    {...{ selectedYear, setSelectedYear, viewMode, setViewMode }} />
}

function DeliveryBoard({ selectedYear, setSelectedYear, viewMode, setViewMode }: {
  selectedYear: string; setSelectedYear: (year: string) => void
  viewMode: "board" | "list"; setViewMode: (mode: "board" | "list") => void
}) {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const { canSupervise } = useRoleAccess()
  const [columns, setColumns] = useState<KanbanColumn[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDelivery, setSelectedDelivery] = useState<Delivery | null>(null)
  const [editingDelivery, setEditingDelivery] = useState<Partial<Delivery>>({})
  const [isDragging, setIsDragging] = useState(false)
  const [moving, setMoving] = useState(false)
  const [viewingDelivery, setViewingDelivery] = useState<Delivery | null>(null)
  const [dossierSaleId, setDossierSaleId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [limits, setLimits] = useState<Record<string, number>>({})
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)
  const boardRequest = useRef<AbortController | null>(null)
  const detailRequest = useRef<AbortController | null>(null)
  const list = useMemo(() => columns.flatMap(col => col.deliveries), [columns])
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(list.length / 25)))
  const isReadOnlyYear = isClosedYear(selectedYear)

  const companyToUse = useMemo(() => {
    if (user?.role === "admin") {
      return selectedCompany
    }
    if (user?.company_id) {
      return { id: user.company_id, name: selectedCompany?.id === user.company_id ? selectedCompany.name : undefined }
    }
    return null
  }, [user?.role, user?.company_id, selectedCompany])

  const commercialPermissions = useMemo(
    () => getCommercialPermissions(user?.role, user?.departments?.name),
    [user?.role, user?.departments?.name],
  )
  const { hasSalesAccess, canViewAllSales } = commercialPermissions
  const canEditDeliveryStatus = (canSupervise || commercialPermissions.canEditDeliveryStatus) && !isReadOnlyYear

  const company = companyToUse?.id
  const scope = useMemo(() => company && user?.id && hasSalesAccess
    ? { company, year: selectedYear, owner: canViewAllSales ? undefined : user.id }
    : null, [company, selectedYear, user?.id, hasSalesAccess, canViewAllSales])

  const fetchDeliveries = useCallback(async () => {
    if (!scope) {
      setLoading(false)
      setColumns([])
      return
    }
    boardRequest.current?.abort()
    const request = new AbortController()
    boardRequest.current = request
    setLoading(true)
    setFailed(false)
    try {
      const deliveries = await readBoard<Delivery>(scope, request.signal)
      if (request.signal.aborted) return
      const groups = new Map<string, Delivery[]>()
      for (const row of deliveries) {
        const rows = groups.get(row.delivery_status) ?? []
        rows.push(row)
        groups.set(row.delivery_status, rows)
      }
      setColumns(KANBAN_COLUMNS.map(col => ({ ...col, deliveries: groups.get(col.deliveryStatus) ?? [] })))
    } catch {
      if (!request.signal.aborted) {
        setFailed(true)
        toast.error("No se pudieron cargar las entregas")
      }
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }, [scope])

  useEffect(() => {
    void fetchDeliveries()
    return () => {
      boardRequest.current?.abort()
      detailRequest.current?.abort()
    }
  }, [fetchDeliveries])

  const handleDragEnd = useCallback(
    async (result: DropResult) => {
      if (!canEditDeliveryStatus || moving || loading) {
        toast.error("La entrega no está disponible para moverla en este momento.")
        return
      }

      const { destination, source, draggableId } = result
      setIsDragging(false)

      if (!destination) return
      if (destination.droppableId === source.droppableId) return

      const originalColumns = columns
      const delivery = columns.flatMap((c) => c.deliveries).find((d) => d.id === draggableId)
      if (!delivery) return

      // Prevent moving if the delivery is already 'signed_guide'
      if (delivery.delivery_status === "signed_guide") {
        toast.error(`No se puede mover una entrega con estado "${delivery.delivery_status}"`)
        return
      }

      setColumns((prevColumns) => {
        const sourceCol = prevColumns.find((c) => c.id === source.droppableId)
        const destCol = prevColumns.find((c) => c.id === destination.droppableId)
        if (!sourceCol || !destCol) return prevColumns

        const movedItem = sourceCol.deliveries.find((d) => d.id === draggableId)
        if (!movedItem) return prevColumns

        const newSourceDeliveries = sourceCol.deliveries.filter((d) => d.id !== draggableId)
        const newDestDeliveries = [...destCol.deliveries]
        newDestDeliveries.splice(destination.index, 0, {
          ...movedItem,
          delivery_status: destCol.deliveryStatus,
        })

        return prevColumns.map((col) => {
          if (col.id === source.droppableId) return { ...col, deliveries: newSourceDeliveries }
          if (col.id === destination.droppableId) return { ...col, deliveries: newDestDeliveries }
          return col
        })
      })

      const destColumnInfo = KANBAN_COLUMNS.find((c) => c.id === destination.droppableId)
      if (!destColumnInfo) return

      setMoving(true)
      try {
        await moveDelivery(draggableId, delivery.sale_id, delivery.delivery_status, destColumnInfo.deliveryStatus, user?.id)
        toast.success(`Entrega movida a ${destColumnInfo.title}`)
      } catch (error: any) {
        setColumns(originalColumns)
        await fetchDeliveries()
        toast.error("Error al actualizar el estado: " + error.message)
      } finally {
        setMoving(false)
      }
    },
    [canEditDeliveryStatus, moving, loading, columns, user?.id, fetchDeliveries],
  )

  const handleDragStart = useCallback(() => {
    setIsDragging(true)
  }, [])

  const handleUpdateDelivery = useCallback(async () => {
    if (!selectedDelivery || !canEditDeliveryStatus) return
    try {
      const { data, error } = await supabase
        .from("deliveries")
        .update({
          tracking_number: editingDelivery.tracking_number,
          notes: editingDelivery.notes,
          assigned_to: editingDelivery.assigned_to || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedDelivery.id).eq("sale_id", selectedDelivery.sale_id)
        .select("id").maybeSingle()

      if (error) throw error
      if (!data) throw new Error("La entrega ya no está disponible.")

      toast.success("Entrega actualizada correctamente")
      setSelectedDelivery(null)
      setEditingDelivery({})
      // Los campos editados se consultan al abrir el detalle. El tablero no los utiliza.
    } catch (error: any) {
      toast.error("Error al actualizar la entrega: " + error.message)
    }
  }, [selectedDelivery, canEditDeliveryStatus, editingDelivery])

  const getProductDisplayName = useCallback((delivery: Delivery): string => {
    if (!delivery.sales.sale_items || delivery.sales.sale_items.length === 0) {
      return "Sin productos"
    }

    if (delivery.sales.is_multi_product && delivery.sales.items_count && delivery.sales.items_count > 1) {
      return `${delivery.sales.items_count} productos`
    }

    const firstItem = delivery.sales.sale_items[0]
    return firstItem.product_name || "Producto sin nombre"
  }, [])

  const openDelivery = useCallback(async (delivery: Delivery, edit: boolean) => {
    if (!scope) return
    detailRequest.current?.abort()
    const request = new AbortController()
    detailRequest.current = request
    setOpening(true)
    try {
      const fresh = await readDelivery(scope, delivery.id, edit, request.signal) as unknown as Delivery
      if (request.signal.aborted) return
      if (edit) {
        setSelectedDelivery(fresh)
        setEditingDelivery({
          tracking_number: fresh.tracking_number ?? "",
          notes: fresh.notes ?? "",
          assigned_to: fresh.assigned_to ?? "",
        })
      } else setViewingDelivery(fresh)
    } catch {
      if (!request.signal.aborted) toast.error("No se pudo abrir la entrega")
    } finally {
      if (!request.signal.aborted) setOpening(false)
    }
  }, [scope])
  const handleEditDelivery = useCallback((d: Delivery) => openDelivery(d, true), [openDelivery])
  const handleViewDetails = useCallback((d: Delivery) => openDelivery(d, false), [openDelivery])

  const handleMoveCard = useCallback(
    async (deliveryId: string, newStatus: string) => {
      if (!canEditDeliveryStatus) {
        toast.error("Solo los supervisores pueden mover las entregas")
        return
      }

      const delivery = columns.flatMap((col) => col.deliveries).find((d) => d.id === deliveryId)
      if (!delivery) return

      const oldStatus = delivery.delivery_status
      if (oldStatus === newStatus) return

      if (oldStatus === "signed_guide") {
        toast.error("No se puede mover una entrega con guía firmada")
        return
      }

      if (oldStatus === "cancelled") {
        toast.error("No se puede mover una entrega cancelada")
        return
      }

      const originalColumns = columns

      setColumns((prevColumns) => {
        const sourceCol = prevColumns.find((c) => c.deliveryStatus === oldStatus)
        const destCol = prevColumns.find((c) => c.deliveryStatus === newStatus)
        if (!sourceCol || !destCol) return prevColumns

        const movedItem = sourceCol.deliveries.find((d) => d.id === deliveryId)
        if (!movedItem) return prevColumns

        const newSourceDeliveries = sourceCol.deliveries.filter((d) => d.id !== deliveryId)
        const newDestDeliveries = [...destCol.deliveries, { ...movedItem, delivery_status: newStatus }]

        return prevColumns.map((col) => {
          if (col.deliveryStatus === oldStatus) return { ...col, deliveries: newSourceDeliveries }
          if (col.deliveryStatus === newStatus) return { ...col, deliveries: newDestDeliveries }
          return col
        })
      })

      setMoving(true)
      try {
        await moveDelivery(deliveryId, delivery.sale_id, delivery.delivery_status, newStatus, user?.id)
        const destColumnInfo = KANBAN_COLUMNS.find((c) => c.deliveryStatus === newStatus)
        toast.success(`Entrega movida a ${destColumnInfo?.title || newStatus}`)
      } catch (error: any) {
        setColumns(originalColumns)
        await fetchDeliveries()
        toast.error("Error al mover la entrega: " + error.message)
      } finally {
        setMoving(false)
      }
    },
    [canEditDeliveryStatus, moving, loading, columns, user?.id, fetchDeliveries],
  )

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  }

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 },
  }

  if (user && !hasSalesAccess) return <p role="alert">No tienes acceso al tablero de entregas.</p>

  if (loading && columns.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-muted">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          <p className="text-muted-foreground animate-pulse">Cargando tablero...</p>
        </div>
      </div>
    )
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return "bg-yellow-100 text-yellow-800 border-yellow-200"
      case "preparing":
        return "bg-blue-100 text-blue-800 border-blue-200"
      case "shipped":
        return "bg-purple-100 text-purple-800 border-purple-200"
      case "delivered":
        return "bg-green-100 text-green-800 border-green-200"
      case "signed_guide":
        return "bg-emerald-100 text-emerald-800 border-emerald-200"
      case "cancelled":
        return "bg-red-100 text-red-800 border-red-200"
      default:
        return "bg-slate-100 text-slate-800 border-slate-200"
    }
  }

  const getStatusLabel = (status: string) => {
    const col = KANBAN_COLUMNS.find((c) => c.deliveryStatus === status)
    return col ? col.title : status
  }

  return (
    <>
      <div className="flex h-[calc(100dvh-6rem)] min-h-[480px] flex-col overflow-hidden">
        <motion.div
          className="space-y-4 flex-shrink-0 mb-4"
          variants={containerVariants}
          initial="hidden"
          animate="show"
        >
          <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-xl flex items-center gap-2 text-foreground atlas-heading">
                <Truck className="h-6 w-6 text-primary" />
                Tablero de Entregas
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                Gestión de: <span className="font-semibold text-foreground">{companyToUse?.name || "N/A"}</span>
                {!canViewAllSales && <span className="ml-2 text-xs text-orange-600 font-medium">(Tus ventas)</span>}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="w-[100px] h-8 text-xs rounded-lg bg-white/80 dark:bg-slate-800 border-border">
                  <SelectValue placeholder="Año" />
                </SelectTrigger>
                <SelectContent>
                  {fiscalYears().map(year => <SelectItem key={year} value={year}>{year}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="bg-muted p-0.5 rounded-lg flex items-center">
                <Button
                  variant="ghost"
                  size="sm"
                  className={`h-7 px-2 text-xs rounded-md transition-all ${viewMode === "board" ? "bg-white dark:bg-slate-700 shadow-sm" : ""}`}
                  onClick={() => setViewMode("board")}
                >
                  <LayoutGrid className="h-3.5 w-3.5 mr-1.5" />
                  Tablero
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className={`h-7 px-2 text-xs rounded-md transition-all ${viewMode === "list" ? "bg-white dark:bg-slate-700 shadow-sm" : ""}`}
                  onClick={() => setViewMode("list")}
                >
                  <List className="h-3.5 w-3.5 mr-1.5" />
                  Lista
                </Button>
              </div>

              <div className="flex items-center gap-1.5">
                {canEditDeliveryStatus ? (
                  <Badge variant="default" className="text-[10px] h-7 px-2">
                    <Edit className="h-3 w-3 mr-1" />
                    Edición
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-[10px] h-7 px-2">
                    <Eye className="h-3 w-3 mr-1" />
                    Lectura
                  </Badge>
                )}
              </div>
              <Button
                onClick={fetchDeliveries}
                disabled={loading || moving || isDragging}
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm border-border hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Actualizar
              </Button>
            </div>
          </motion.div>

          {opening && <p role="status" className="text-sm">Cargando entrega…</p>}
          {failed && <p role="alert">No se pudo actualizar el tablero. Vuelve a intentarlo.</p>}
          {viewMode === "board" ? (
            /* Kanban Board View */
            <div className="flex-1 overflow-x-auto overflow-y-hidden">
              <DragDropContext onDragEnd={handleDragEnd} onDragStart={handleDragStart}>
                <div className="atlas-lanes flex h-full min-w-full gap-3 pb-2 px-1">
                  {columns.map((column) => (
                    <div key={column.id} className="flex-1 flex flex-col h-full max-h-full">
                      <Droppable droppableId={column.id} isDropDisabled={!canEditDeliveryStatus}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.droppableProps}
                            className={`rounded-xl border-2 ${column.color} flex flex-col h-full max-h-full transition-all duration-300 ${snapshot.isDraggingOver && canEditDeliveryStatus
                              ? "ring-2 ring-primary/50 scale-[1.01] bg-slate-50/80 dark:bg-slate-900/80 z-10"
                              : ""
                              }`}
                          >
                            <div className="flex-shrink-0 p-3 border-b border-black/5 dark:border-white/5 flex items-center justify-between">
                              <h3 className="font-bold text-sm flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                <column.icon className="h-4 w-4" />
                                {column.title}
                              </h3>
                              <Badge variant="secondary" className="bg-white/50 dark:bg-black/20 backdrop-blur-sm font-mono text-[10px] h-5 min-w-[1.25rem] flex items-center justify-center px-1">
                                {column.deliveries.length}
                              </Badge>
                            </div>

                            <div className="flex-1 overflow-y-auto p-2 min-h-0 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">
                              <div className="space-y-2">
                                {column.deliveries.slice(0, limits[column.id] ?? 25).map((delivery, index) => (
                                  <DeliveryCard
                                    key={delivery.id}
                                    delivery={delivery}
                                    index={index}
                                    canEditDeliveryStatus={canEditDeliveryStatus && !moving && !loading}
                                    getProductDisplayName={getProductDisplayName}
                                    canViewAllSales={canViewAllSales}
                                    onEditDelivery={handleEditDelivery}
                                    onViewDetails={handleViewDetails}
                                    onMoveCard={handleMoveCard}
                                    isDraggable={true}
                                  />
                                ))}
                                {provided.placeholder}
                                {column.deliveries.length > (limits[column.id] ?? 25) && (
                                  <Button variant="outline" size="sm" disabled={isDragging}
                                    onClick={() => setLimits(prev => ({ ...prev, [column.id]: (prev[column.id] ?? 25) + 25 }))}>
                                    Mostrar más
                                  </Button>
                                )}
                                {column.deliveries.length === 0 && (
                                  <div className="flex flex-col items-center justify-center h-32 text-muted-foreground opacity-50 border-2 border-dashed rounded-lg border-border m-1">
                                    <column.icon className="h-6 w-6 mb-1" />
                                    <p className="text-xs font-medium">Vacío</p>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </Droppable>
                    </div>
                  ))}
                </div>
              </DragDropContext>
            </div>
          ) : (
            /* List View */
            <div className="flex-1 overflow-auto rounded-xl border border-border bg-card shadow-lg">
              <table className="w-full text-sm text-left relative">
                <thead className="bg-muted text-muted-foreground font-medium sticky top-0 z-10 backdrop-blur-md">
                  <tr>
                    <th className="px-4 py-3">Venta</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Fecha Venta</th>
                    <th className="px-4 py-3">Entrega</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.slice((visiblePage - 1) * 25, visiblePage * 25).map(delivery => (
                    <tr key={delivery.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">
                          #{delivery.sales.sale_number || "S/N"}
                        </div>
                        {delivery.sales.ocam && (
                          <span className="text-[10px] text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded border border-orange-100">
                            OCAM: {delivery.sales.ocam}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium max-w-[200px] truncate" title={delivery.sales.entity_name}>
                          {delivery.sales.entity_name}
                        </div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {delivery.sales.entity_ruc}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {canEditDeliveryStatus ? (
                          <Select
                            value={delivery.delivery_status}
                            onValueChange={(value) => handleMoveCard(delivery.id, value)}
                            disabled={moving || loading || delivery.delivery_status === "cancelled" || delivery.delivery_status === "signed_guide"}
                          >
                            <SelectTrigger className={`h-8 w-fit min-w-[140px] border-0 ${getStatusBadge(delivery.delivery_status)}`}>
                              <SelectValue>{getStatusLabel(delivery.delivery_status)}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {KANBAN_COLUMNS.map((col) => (
                                <SelectItem key={col.deliveryStatus} value={col.deliveryStatus}>
                                  <div className="flex items-center gap-2">
                                    <col.icon className="h-4 w-4" />
                                    {col.title}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline" className={`${getStatusBadge(delivery.delivery_status)} font-normal`}>
                            {getStatusLabel(delivery.delivery_status)}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {format(new Date(delivery.sales.sale_date), "dd MMM yyyy", { locale: es })}
                      </td>
                      <td className="px-4 py-3">
                        {delivery.actual_delivery_date ? (
                          <span className="text-green-600 font-medium flex items-center gap-1.5">
                            <CheckCircle className="h-3.5 w-3.5" />
                            {format(new Date(delivery.actual_delivery_date), "dd/MM", { locale: es })}
                          </span>
                        ) : delivery.sales.delivery_end_date ? (
                          <span className="text-blue-600 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5" />
                            {format(new Date(delivery.sales.delivery_end_date), "dd/MM", { locale: es })}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs italic">Sin fecha</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        S/ {delivery.sales.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Ver expediente de operación"
                            aria-label="Ver expediente de operación"
                            className="h-8 w-8 text-slate-500 hover:text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500"
                            onClick={() => setDossierSaleId(delivery.sale_id)}
                          >
                            <FileText className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Editar entrega"
                            aria-label="Editar entrega"
                            className="h-8 w-8 text-slate-500 hover:text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500"
                            onClick={() => handleEditDelivery(delivery)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Ver detalles"
                            aria-label="Ver detalles"
                            className="h-8 w-8 text-slate-500 hover:text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500"
                            onClick={() => handleViewDetails(delivery)}
                          >
                            <Maximize2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {columns.every(col => col.deliveries.length === 0) && (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                        No se encontraron entregas
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {viewMode === "list" && <CommercialPagination page={visiblePage} total={list.length} onChange={setPage} label="entregas" />}
          <DeliveryDetailsDialog
            delivery={viewingDelivery}
            open={!!viewingDelivery}
            onClose={() => setViewingDelivery(null)}
            onOpenDossier={(saleId) => {
              setViewingDelivery(null)
              setDossierSaleId(saleId)
            }}
          />

          <OperationDossierDialog
            saleId={dossierSaleId}
            open={!!dossierSaleId}
            onOpenChange={(open) => {
              if (!open) setDossierSaleId(null)
            }}
          />

          <Dialog open={!!selectedDelivery} onOpenChange={(open) => !open && setSelectedDelivery(null)}>
            <DialogContent className="atlas-dialog sm:max-w-xl">
              <DialogHeader className="atlas-dialog-header">
                <DialogTitle>{canEditDeliveryStatus ? "Editar Entrega" : "Consultar entrega"}</DialogTitle>
                <DialogDescription>
                  {canEditDeliveryStatus
                    ? "Los adjuntos se guardan al subirlos."
                    : "Consulta los datos y descarga los adjuntos."}
                </DialogDescription>
              </DialogHeader>
              {selectedDelivery && (
                <div className="atlas-dialog-body space-y-5">
                  <div className="space-y-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Datos de Envío
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="tracking">Número de Tracking</Label>
                        <Input
                          id="tracking"
                          readOnly={!canEditDeliveryStatus}
                          value={editingDelivery.tracking_number || ""}
                          onChange={(e) => setEditingDelivery({ ...editingDelivery, tracking_number: e.target.value })}
                          placeholder="Ej: 123456789"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="assigned">Asignado a</Label>
                        <Input
                          id="assigned"
                          readOnly={!canEditDeliveryStatus}
                          value={editingDelivery.assigned_to || ""}
                          onChange={(e) => setEditingDelivery({ ...editingDelivery, assigned_to: e.target.value })}
                          placeholder="ID del perfil del repartidor"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="notes">Notas</Label>
                      <Textarea
                        id="notes"
                        readOnly={!canEditDeliveryStatus}
                        value={editingDelivery.notes || ""}
                        onChange={(e) => setEditingDelivery({ ...editingDelivery, notes: e.target.value })}
                        placeholder="Notas adicionales..."
                        rows={3}
                      />
                    </div>
                  </div>

                  <div className="space-y-4 pt-3 border-t border-border">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Documentos y Adjuntos
                    </h4>
                    <div className="space-y-2">
                      <Label>Documentos</Label>
                      <DeliveryDocumentsLink
                        deliveryId={selectedDelivery.id}
                        linkedDocuments={selectedDelivery.delivery_documents || []}
                        onDocumentsChange={(docs: any) => {
                          setSelectedDelivery((prev) =>
                            prev?.id === selectedDelivery.id ? { ...prev, delivery_documents: docs } : prev,
                          )
                        }}
                        companyId={selectedDelivery.sales.company_id}
                        canEdit={canEditDeliveryStatus}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Adjuntos</Label>
                      <DeliveryAttachments
                        key={selectedDelivery.id}
                        deliveryId={selectedDelivery.id}
                        attachments={selectedDelivery.delivery_attachments || []}
                        onAttachmentsChange={(atts: any) => {
                          setSelectedDelivery((prev) =>
                            prev?.id === selectedDelivery.id ? { ...prev, delivery_attachments: atts } : prev,
                          )
                        }}
                        canEdit={canEditDeliveryStatus}
                      />
                    </div>
                  </div>
                </div>
              )}
              <DialogFooter className="atlas-dialog-footer flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:space-x-0">
                <Button variant="outline" onClick={() => setSelectedDelivery(null)}>
                  Cancelar
                </Button>
                <Button disabled={!canEditDeliveryStatus} onClick={handleUpdateDelivery}>
                  Guardar Cambios
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </motion.div>
      </div>
    </>
  )
}
