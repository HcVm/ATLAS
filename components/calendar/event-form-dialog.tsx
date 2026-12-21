"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Trash2, Save, X } from "lucide-react"
import { format } from "date-fns"
import { DatePickerImproved } from "@/components/ui/date-picker-improved"
import type { Database } from "@/lib/database.types"
import { toast } from "@/components/ui/use-toast"

type CalendarEvent = Database["public"]["Tables"]["calendar_events"]["Row"]

interface EventFormDialogProps {
  isOpen: boolean
  onClose: () => void
  onSave: (event: Partial<CalendarEvent>) => void
  onDelete: (id: string) => void
  event: Partial<CalendarEvent> | null
  importanceColors: Record<string, string>
  importanceLabels: Record<string, string>
  eventCategoryColors: Record<string, string> // New prop
  eventCategoryLabels: Record<string, string> // New prop
}

export function EventFormDialog({
  isOpen,
  onClose,
  onSave,
  onDelete,
  event,
  importanceColors,
  importanceLabels,
  eventCategoryColors,
  eventCategoryLabels,
}: EventFormDialogProps) {
  const [title, setTitle] = useState(event?.title || "")
  const [description, setDescription] = useState(event?.description || "")
  const [eventDate, setEventDate] = useState<Date | undefined>(
    event?.event_date
      ? (() => {
          const [year, month, day] = event.event_date.split("-").map(Number)
          return new Date(year, month - 1, day) // Create date in local timezone
        })()
      : undefined,
  )
  const [importance, setImportance] = useState(event?.importance || "medium")
  const [category, setCategory] = useState(event?.category || "personal") // New state for category
  const [isCompleted, setIsCompleted] = useState(event?.is_completed || false)

  useEffect(() => {
    if (event) {
      setTitle(event.title || "")
      setDescription(event.description || "")
      if (event.event_date) {
        const [year, month, day] = event.event_date.split("-").map(Number)
        const updatedDate = new Date(year, month - 1, day) // Create date in local timezone
        setEventDate(updatedDate)
      } else {
        setEventDate(undefined)
      }
      setImportance(event.importance || "medium")
      setCategory(event.category || "personal") // Set category from event
      setIsCompleted(event.is_completed || false)
    } else {
      // Reset form for new event
      setTitle("")
      setDescription("")
      setEventDate(undefined)
      setImportance("medium")
      setCategory("personal") // Default category for new events
      setIsCompleted(false)
    }
  }, [event])

  const handleSubmit = () => {
    if (!title || !eventDate) {
      toast({
        title: "Error",
        description: "El título y la fecha del evento son obligatorios.",
        variant: "destructive",
      })
      return
    }

    onSave({
      id: event?.id,
      title,
      description,
      event_date: eventDate ? format(eventDate, "yyyy-MM-dd") : undefined,
      importance,
      category, // Save new category
      is_completed: isCompleted,
      notification_sent: event?.notification_sent,
    })
  }

  const handleDelete = () => {
    if (event?.id) {
      onDelete(event.id)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="atlas-dialog sm:max-w-lg">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle className="text-foreground">
            {event?.id ? "Editar Evento" : "Crear Nuevo Evento"}
          </DialogTitle>
          <DialogDescription>
            {event?.id ? "Modifica los detalles de tu evento." : "Añade un nuevo evento a tu calendario."}
          </DialogDescription>
        </DialogHeader>
        <div className="atlas-dialog-body space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="title">Título</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título del evento"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Descripción</Label>
            <Textarea
              id="description"
              value={description || ""}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalles opcionales del evento"
              rows={3}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="eventDate">Fecha</Label>
            <DatePickerImproved date={eventDate} setDate={setEventDate} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="importance">Importancia</Label>
              <Select value={importance} onValueChange={setImportance}>
                <SelectTrigger id="importance">
                  <SelectValue placeholder="Selecciona importancia" />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(importanceLabels).map((key) => (
                    <SelectItem key={key} value={key}>
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full mr-2 ${importanceColors[key].split(" ")[0]}`}
                      />
                      {importanceLabels[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="category">Categoría</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="category">
                  <SelectValue placeholder="Selecciona categoría" />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(eventCategoryLabels).map((key) => (
                    <SelectItem key={key} value={key}>
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full mr-2 ${eventCategoryColors[key].split(" ")[0]}`}
                      />
                      {eventCategoryLabels[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <label
            htmlFor="isCompleted"
            className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3.5 cursor-pointer"
          >
            <Checkbox
              id="isCompleted"
              checked={isCompleted}
              onCheckedChange={(checked) => setIsCompleted(checked as boolean)}
            />
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-foreground leading-none">Marcar como completado</p>
              <p className="text-xs text-muted-foreground">Indica si este evento o tarea ya fue finalizado.</p>
            </div>
          </label>
        </div>
        <DialogFooter className="atlas-dialog-footer flex-col-reverse sm:flex-row sm:justify-between gap-2 sm:space-x-0">
          {event?.id ? (
            <Button variant="destructive" onClick={handleDelete} className="w-full sm:w-auto">
              <Trash2 className="h-4 w-4 mr-1.5" />
              Eliminar
            </Button>
          ) : (
            <span className="hidden sm:block" />
          )}
          <div className="flex flex-col-reverse sm:flex-row gap-2 w-full sm:w-auto">
            <Button variant="outline" onClick={onClose} className="w-full sm:w-auto">
              <X className="h-4 w-4 mr-1.5" />
              Cancelar
            </Button>
            <Button onClick={handleSubmit} className="w-full sm:w-auto">
              <Save className="h-4 w-4 mr-1.5" />
              Guardar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
