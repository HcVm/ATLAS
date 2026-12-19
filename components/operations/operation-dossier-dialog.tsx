"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  AlertCircle,
  ArrowRight,
  Barcode,
  Building2,
  CheckCircle2,
  Clock,
  DollarSign,
  FileText,
  Loader2,
  Package,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Truck,
  User,
} from "lucide-react"
import { readOperationDossier, type OperationDossier, type TimelineEntry } from "@/lib/global-search"
import { getSaleStatusLabel } from "@/lib/role-capabilities"
import type { OperationBlockKind } from "@/lib/operation-lifecycle"
import { COST_SOURCE_LABELS } from "@/lib/profitability"

interface OperationDossierDialogProps {
  saleId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function formatDate(value?: string | null): string {
  if (!value) return "Sin fecha"
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" })
}

function TimelineIcon({ type }: { type: TimelineEntry["type"] }) {
  switch (type) {
    case "quotation":
      return <FileText className="h-4 w-4 text-sky-600 dark:text-sky-400" />
    case "sale":
      return <Package className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
    case "delivery":
      return <Truck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
    case "voucher":
      return <Receipt className="h-4 w-4 text-purple-600 dark:text-purple-400" />
    case "collection":
      return <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
  }
}

function getBlockBadgeClasses(kind: OperationBlockKind): string {
  switch (kind) {
    case "completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
    case "blocked_documentation":
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
    case "overdue_payment":
      return "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"
    case "blocked_logistics":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-300"
    case "awaiting_payment":
      return "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-300"
    default:
      return "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
  }
}

export function OperationDossierDialog({
  saleId,
  open,
  onOpenChange,
}: OperationDossierDialogProps) {
  const [dossier, setDossier] = useState<OperationDossier | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !saleId) {
      setDossier(null)
      setError(null)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    readOperationDossier(saleId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setDossier(data)
      })
      .catch((err: any) => {
        if (!controller.signal.aborted) {
          setError(err?.message || "No se pudo cargar el expediente de la operación.")
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [open, saleId])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 text-xl">
            <FileText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <span>
              Expediente de Operación
              {dossier?.sale.sale_number ? ` · ${dossier.sale.sale_number}` : ""}
            </span>
            {dossier?.sale.sale_status && (
              <Badge variant="outline" className="ml-1 font-medium">
                {getSaleStatusLabel(dossier.sale.sale_status)}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            Vista consolidada de cotización, pedido, entregas, comprobantes, series y cobranza.
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center py-12 gap-3 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Cargando expediente...</span>
          </div>
        )}

        {error && !loading && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {dossier && !loading && (
          <div className="space-y-5">
            {/* Next Action & Lifecycle Status Banner */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/30 space-y-2.5">
              {dossier.lifecycle && (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={getBlockBadgeClasses(dossier.lifecycle.blockKind)}>
                    {dossier.lifecycle.blockLabel}
                  </Badge>
                  <Badge variant="secondary" className="text-xs">
                    {dossier.lifecycle.clientKindLabel}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    Responsable actual: <strong className="text-slate-700 dark:text-slate-200">{dossier.lifecycle.responsibleArea}</strong>
                  </span>
                </div>
              )}
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Siguiente acción sugerida
                  </p>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100 mt-0.5">
                    {dossier.lifecycle?.summaryAction || dossier.nextAction}
                  </p>
                </div>
              </div>
            </div>

            {/* Key Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 rounded-xl border border-slate-200/70 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40 text-sm">
              <div className="flex items-start gap-2">
                <Building2 className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Cliente / Entidad</p>
                  <p className="font-semibold truncate">{dossier.sale.entity_name}</p>
                  <p className="text-xs font-mono text-muted-foreground">RUC: {dossier.sale.entity_ruc}</p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <DollarSign className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Total de venta</p>
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">
                    S/ {(dossier.sale.total_sale ?? 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDate(dossier.sale.sale_date)}</p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <User className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Responsable</p>
                  <p className="font-medium truncate">{dossier.sale.owner_name || "No asignado"}</p>
                  {dossier.sale.warehouse_manager && (
                    <p className="text-xs text-muted-foreground truncate">Almacén: {dossier.sale.warehouse_manager}</p>
                  )}
                </div>
              </div>

              {(dossier.sale.ocam || dossier.sale.exp_siaf || dossier.sale.quotation_code) && (
                <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  {dossier.sale.quotation_code && (
                    <Badge variant="secondary" className="font-mono text-xs">
                      Cotización: {dossier.sale.quotation_code}
                    </Badge>
                  )}
                  {dossier.sale.ocam && (
                    <Badge variant="secondary" className="font-mono text-xs">
                      OCAM: {dossier.sale.ocam}
                    </Badge>
                  )}
                  {dossier.sale.exp_siaf && (
                    <Badge variant="secondary" className="font-mono text-xs">
                      SIAF: {dossier.sale.exp_siaf}
                    </Badge>
                  )}
                  {dossier.sale.physical_order && (
                    <Badge variant="secondary" className="font-mono text-xs">
                      O/C Física: {dossier.sale.physical_order}
                    </Badge>
                  )}
                  {dossier.sale.warranty_number && (
                    <Badge variant="secondary" className="font-mono text-xs gap-1">
                      <ShieldCheck className="h-3 w-3 text-emerald-600" />
                      Garantía: {dossier.sale.warranty_number}
                    </Badge>
                  )}
                  {dossier.sale.linked_warranty_number && (
                    <Badge variant="secondary" className="font-mono text-xs gap-1">
                      <ShieldCheck className="h-3 w-3 text-sky-600" />
                      Garantía Vinculada: {dossier.sale.linked_warranty_number}
                    </Badge>
                  )}
                </div>
              )}
            </div>

            {/* Operational & Documental Checklist */}
            {dossier.lifecycle && (
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Checklist Operativo y Documental ({dossier.lifecycle.completedCount}/{dossier.lifecycle.totalCount})
                </h3>
                <ul className="space-y-2">
                  {dossier.lifecycle.steps.map((step) => (
                    <li
                      key={step.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200/70 bg-white p-3 text-sm dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        {step.completed ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 dark:text-slate-100">{step.label}</p>
                          <p className="text-xs text-muted-foreground">{step.detail}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge
                          variant="outline"
                          className={
                            step.completed
                              ? "text-[11px] border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                              : "text-[11px] border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                          }
                        >
                          {step.completed ? "Completado" : "Pendiente"}
                        </Badge>
                        {!step.completed && (
                          <span className="text-[11px] text-muted-foreground">{step.ownerArea}</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Profitability & Financing Summary */}
            {dossier.profitability && !dossier.profitability.isCancelled && (
              <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    Rentabilidad y Costo Financiero
                  </h3>
                  <Badge variant="outline" className="text-[11px]">
                    Fuente costo: {COST_SOURCE_LABELS[dossier.profitability.costSource]}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-200/60 dark:border-slate-800">
                    <p className="text-muted-foreground">Costo Mercancía</p>
                    <p className="font-semibold text-sm">
                      {dossier.profitability.hasCompleteCost
                        ? `S/ ${dossier.profitability.realizedCost.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`
                        : "Incompleto"}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-200/60 dark:border-slate-800">
                    <p className="text-muted-foreground">Comisión</p>
                    <p className="font-semibold text-sm">
                      S/ {dossier.profitability.commissionAmount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-200/60 dark:border-slate-800">
                    <p className="text-muted-foreground">
                      Costo Financ. ({dossier.profitability.collectionDays}d)
                    </p>
                    <p className="font-semibold text-sm">
                      S/ {dossier.profitability.financingCost.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="col-span-2 sm:col-span-3 rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-200/60 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-muted-foreground">Contribución Neta Estimada</p>
                      <p
                        className={`font-bold text-sm ${
                          !dossier.profitability.hasCompleteCost
                            ? "text-amber-600 dark:text-amber-400"
                            : dossier.profitability.belowTargetMargin
                              ? "text-red-600 dark:text-red-400"
                              : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {dossier.profitability.netContribution !== null && dossier.profitability.netMarginPct !== null
                          ? `S/ ${dossier.profitability.netContribution.toLocaleString("es-PE", { minimumFractionDigits: 2 })} (${dossier.profitability.netMarginPct.toFixed(1)}%)`
                          : "Faltan costos de producto/proveedor para calcular margen"}
                      </p>
                    </div>
                    {dossier.profitability.marginVarianceVsQuote !== null && (
                      <Badge
                        variant="outline"
                        className={
                          dossier.profitability.marginVarianceVsQuote >= 0
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                            : "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"
                        }
                      >
                        vs Cotizado: {dossier.profitability.marginVarianceVsQuote >= 0 ? "+" : ""}
                        S/ {dossier.profitability.marginVarianceVsQuote.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Chronological Timeline */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500" />
                Línea de tiempo ({dossier.timeline.length})
              </h3>
              <ol className="relative border-l-2 border-slate-200 dark:border-slate-700 ml-3 space-y-3">
                {dossier.timeline.map((entry) => (
                  <li key={entry.id} className="ml-5 relative">
                    <span className="absolute -left-[29px] top-1 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      <TimelineIcon type={entry.type} />
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{entry.title}</p>
                        <p className="text-xs text-muted-foreground">{entry.detail}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {entry.statusLabel && (
                          <Badge variant="outline" className="text-xs">
                            {entry.statusLabel}
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">{formatDate(entry.date)}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Items */}
            {dossier.items.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Package className="h-4 w-4 text-slate-500" />
                  Productos ({dossier.items.length})
                </h3>
                <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800">
                  {dossier.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{item.product_name}</p>
                        <p className="text-xs text-muted-foreground font-mono">
                          {item.product_code}
                          {item.product_brand ? ` · ${item.product_brand}` : ""}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-semibold">x{item.quantity}</p>
                        <p className="text-xs text-muted-foreground">
                          S/ {item.total_amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Serials */}
            {dossier.serials.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Barcode className="h-4 w-4 text-slate-500" />
                  Series vinculadas ({dossier.serials.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {dossier.serials.map((serial) => (
                    <Badge key={serial.id} variant="outline" className="font-mono text-xs">
                      {serial.serial_number}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <Separator />

            {/* Quick Links */}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button asChild variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                <Link href="/quotations">
                  Cotizaciones
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                <Link href="/sales/kanban">
                  Tablero de Entregas
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                <Link href="/collections">
                  Cobranzas
                </Link>
              </Button>
              <Button asChild size="sm" onClick={() => onOpenChange(false)}>
                <Link href="/sales">
                  Ir a Ventas <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
