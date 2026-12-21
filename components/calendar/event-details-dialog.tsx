"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Edit, X } from "lucide-react"
import type { Database } from "@/lib/database.types"

type CalendarEvent = Database["public"]["Tables"]["calendar_events"]["Row"]

interface EventDetailsDialogProps {
  isOpen: boolean
  onClose: () => void
  event: CalendarEvent | null
  onEdit: (event: CalendarEvent) => void
  importanceColors: Record<string, string>
  importanceLabels: Record<string, string>
  eventCategoryColors: Record<string, string> // New prop
  eventCategoryLabels: Record<string, string> // New prop
}

// Helper function to parse YYYY-MM-DD string into a local Date object
const parseDateStringAsLocal = (dateString: string): Date => {
  const [year, month, day] = dateString.split("-").map(Number)
  return new Date(year, month - 1, day) // month - 1 because Date months are 0-indexed
}

export function EventDetailsDialog({
  isOpen,
  onClose,
  event,
  onEdit,
  importanceColors,
  importanceLabels,
  eventCategoryColors,
  eventCategoryLabels,
}: EventDetailsDialogProps) {
  if (!event) return null

  const eventDate = parseDateStringAsLocal(event.event_date)
  const importanceLabel = importanceLabels[event.importance] || event.importance
  const importanceColorClass = event.is_completed
    ? importanceColors.completed
    : importanceColors[event.importance] || importanceColors.medium

  const categoryLabel = eventCategoryLabels[event.category || "personal"] || event.category || "Personal"
  const categoryColorClass = eventCategoryColors[event.category || "personal"] || eventCategoryColors.personal

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="atlas-dialog sm:max-w-md">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle className="text-foreground">Detalles del Evento</DialogTitle>
          <DialogDescription>Información detallada de tu evento.</DialogDescription>
        </DialogHeader>
        <div className="atlas-dialog-body space-y-4">
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-foreground">{event.title}</h3>
            {event.description && (
              <p className="text-sm text-muted-foreground whitespace-pre-line">{event.description}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/40 border border-border rounded-xl p-4">
            <div className="sm:col-span-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Fecha</p>
              <p className="text-sm font-medium text-foreground mt-0.5 capitalize">
                {format(eventDate, "PPP", { locale: es })}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">Importancia</p>
              <Badge variant="outline" className={`px-2 py-0.5 rounded-md ${importanceColorClass}`}>
                {importanceLabel}
              </Badge>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">Categoría</p>
              <Badge variant="outline" className={`px-2 py-0.5 rounded-md ${categoryColorClass}`}>
                {categoryLabel}
              </Badge>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">Estado</p>
              <Badge
                variant="outline"
                className={`px-2 py-0.5 rounded-md ${
                  event.is_completed
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                    : "bg-muted text-muted-foreground border-border"
                }`}
              >
                {event.is_completed ? "Completado" : "Pendiente"}
              </Badge>
            </div>
          </div>
        </div>
        <DialogFooter className="atlas-dialog-footer flex-row flex-wrap items-center justify-between gap-2 sm:space-x-0">
          <Button variant="outline" onClick={onClose} className="w-full sm:w-auto">
            <X className="h-4 w-4 mr-1.5" />
            Cerrar
          </Button>
          <Button onClick={() => onEdit(event)} className="w-full sm:w-auto">
            <Edit className="h-4 w-4 mr-1.5" />
            Editar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
