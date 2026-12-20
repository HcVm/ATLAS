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
  Barcode,
  Box,
  Building2,
  Clock,
  FolderOpen,
  Headphones,
  Loader2,
  Package,
  ShieldCheck,
  Truck,
} from "lucide-react"
import {
  readSerialTraceability,
  type SerialTraceabilityRecord,
  type SerialTraceEvent,
} from "@/lib/serial-traceability"
import { getSaleStatusLabel } from "@/lib/role-capabilities"

interface SerialTraceDialogProps {
  serialOrId: string | null
  companyId?: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpenDossier?: (saleId: string) => void
}

function formatDate(value?: string | null): string {
  if (!value) return "Sin fecha"
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" })
}

function EventIcon({ type }: { type: SerialTraceEvent["type"] }) {
  switch (type) {
    case "lot":
      return <Box className="h-4 w-4 text-slate-600 dark:text-slate-400" />
    case "ingress":
      return <Package className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
    case "sale":
      return <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
    case "delivery":
      return <Truck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
    case "support":
      return <Headphones className="h-4 w-4 text-rose-600 dark:text-rose-400" />
  }
}

export function SerialTraceDialog({
  serialOrId,
  companyId,
  open,
  onOpenChange,
  onOpenDossier,
}: SerialTraceDialogProps) {
  const [record, setRecord] = useState<SerialTraceabilityRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    setFailed(false)
    if (!open || !serialOrId) {
      setRecord(null)
      setNotFound(false)
      return
    }
    const controller = new AbortController()
    setRecord(null)
    setLoading(true)
    setNotFound(false)
    readSerialTraceability(serialOrId, companyId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        if (!data) {
          setNotFound(true)
          setRecord(null)
        } else {
          setRecord(data)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true)
          setRecord(null)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [open, serialOrId, companyId])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 text-xl">
            <Barcode className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>Trazabilidad Posventa de Serie</span>
            {record?.serial.serial_number && (
              <Badge variant="secondary" className="font-mono text-xs">
                {record.serial.serial_number}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            Seguimiento integral de lote, venta, garantía, entregas y soporte técnico por unidad.
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center py-12 gap-3 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Consultando historial de la serie...</span>
          </div>
        )}

        {failed && !loading && (
          <p role="alert">No se pudo consultar la serie. Vuelve a intentarlo.</p>
        )}
        {notFound && !loading && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>No se encontró ninguna serie que coincida con &ldquo;{serialOrId}&rdquo; en la empresa activa.</span>
          </div>
        )}

        {record && !loading && (
          <div className="space-y-5">
            {record.unavailable.length > 0 && (
              <p role="alert" className="rounded-xl border border-amber-500 p-3 text-sm">
                Historial parcial. No se pudo consultar {record.unavailable.join(", ")}.
              </p>
            )}
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50 space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Producto y Lote
                </p>
                <p className="font-semibold">{record.serial.product_name}</p>
                <p className="text-xs font-mono text-muted-foreground">
                  Código: {record.serial.product_code}
                </p>
                {record.lot && (
                  <p className="text-xs text-muted-foreground">
                    Lote: <span className="font-mono font-medium">{record.lot.lot_number}</span> ({record.lot.quantity} unid.)
                  </p>
                )}
                <Badge variant="outline" className="text-xs mt-1">
                  Estado serie: {record.serial.status || "Sin estado"}
                </Badge>
              </div>

              <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50 space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Venta y Garantía
                </p>
                {record.sale ? (
                  <>
                    <p className="font-semibold">{record.sale.entity_name}</p>
                    <p className="text-xs font-mono text-muted-foreground">
                      {record.sale.sale_number || "S/N"} · RUC {record.sale.entity_ruc}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Badge variant="outline" className="text-xs">
                        {getSaleStatusLabel(record.sale.sale_status)}
                      </Badge>
                      {record.sale.warranty_number && (
                        <Badge variant="secondary" className="text-xs font-mono gap-1">
                          <ShieldCheck className="h-3 w-3 text-emerald-600" />
                          {record.sale.warranty_number}
                        </Badge>
                      )}
                      {record.sale.linked_warranty_number && (
                        <Badge variant="secondary" className="text-xs font-mono gap-1">
                          <ShieldCheck className="h-3 w-3 text-sky-600" />
                          {record.sale.linked_warranty_number}
                        </Badge>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground pt-1">
                    Serie aún no vinculada a una venta registrada.
                  </p>
                )}
              </div>
            </div>

            {/* Support Tickets */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Headphones className="h-4 w-4 text-rose-500" />
                Tickets de Soporte Relacionados ({record.supportTickets.length})
              </h3>
              {record.supportTickets.length === 0 ? (
                <p className="text-xs text-muted-foreground rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-3">
                  {record.unavailable.includes("Soporte") ? "Soporte no disponible." : "No se encontraron tickets que mencionen esta serie."}
                </p>
              ) : (
                <div className="space-y-2">
                  {record.supportTickets.map((ticket) => (
                    <Link
                      key={ticket.id}
                      href={`/support/${ticket.id}`}
                      onClick={() => onOpenChange(false)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white p-3 text-sm hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          <span className="font-mono text-xs mr-2 text-muted-foreground">{ticket.ticket_number}</span>
                          {ticket.title}
                        </p>
                        <p className="text-xs text-muted-foreground">{formatDate(ticket.created_at)}</p>
                      </div>
                      {ticket.status && <Badge variant="outline" className="text-xs shrink-0">{ticket.status}</Badge>}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Timeline */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500" />
                Línea de Tiempo ({record.events.length})
              </h3>
              <ol className="relative border-l-2 border-slate-200 dark:border-slate-700 ml-3 space-y-2.5">
                {record.events.map((event) => (
                  <li key={event.id} className="ml-5 relative">
                    <span className="absolute -left-[29px] top-1 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      <EventIcon type={event.type} />
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{event.title}</p>
                        <p className="text-xs text-muted-foreground">{event.detail}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {event.statusLabel && (
                          <Badge variant="outline" className="text-xs">
                            {event.statusLabel}
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">{formatDate(event.date)}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <Separator />

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button asChild variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                <Link href="/support/new">
                  <Headphones className="h-3.5 w-3.5 mr-1.5" /> Nuevo Ticket
                </Link>
              </Button>
              {record.sale && onOpenDossier && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onOpenChange(false)
                    onOpenDossier(record.sale!.id)
                  }}
                >
                  <FolderOpen className="h-3.5 w-3.5 mr-1.5" /> Ver Expediente Completo
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
