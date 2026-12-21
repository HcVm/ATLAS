"use client"
import type React from "react"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { checkWarrantyExistence } from "@/app/actions/warranty-check"
import { Calendar, FileText, Check, X, Search, Loader2 } from "lucide-react"

interface DateSelectorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (selectedDate: Date, extraData?: { linkedWarrantyNumber?: string }) => void
  title: string
  description: string
  isGenerating?: boolean
  showLinkedWarrantyInput?: boolean
  initialLinkedWarranty?: string
  currentSaleId?: string
}

export function DateSelectorDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
  description,
  isGenerating = false,
  showLinkedWarrantyInput = false,
  initialLinkedWarranty = "",
  currentSaleId,
}: DateSelectorDialogProps) {
  const today = new Date()
  const localDateString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
  const [selectedDate, setSelectedDate] = useState<string>(localDateString)
  const [linkedNumber, setLinkedNumber] = useState(initialLinkedWarranty || "")

  // Validation State
  const [validationStatus, setValidationStatus] = useState<'idle' | 'loading' | 'valid' | 'invalid'>(
    initialLinkedWarranty ? 'valid' : 'idle'
  )
  const [validationMessage, setValidationMessage] = useState("")

  useEffect(() => {
    if (open) {
      setLinkedNumber(initialLinkedWarranty || "")
      setValidationStatus(initialLinkedWarranty ? 'valid' : 'idle')
      setValidationMessage(initialLinkedWarranty ? "Garantía original vinculada previamente a esta venta." : "")
    }
  }, [open, initialLinkedWarranty])

  const handleConfirm = () => {
    const [year, month, day] = selectedDate.split("-").map(Number)
    const date = new Date(year, month - 1, day)
    onConfirm(date, { linkedWarrantyNumber: linkedNumber })
  }

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedDate(e.target.value)
  }

  const validateLinkedWarranty = async () => {
    if (!linkedNumber.trim()) return
    setValidationStatus('loading')
    setValidationMessage("")

    try {
      const result = await checkWarrantyExistence(linkedNumber.trim(), currentSaleId)

      if (result.success && result.data) {
        setValidationStatus('valid')
        setValidationMessage(`Garantía válida otorgada a: ${result.data.entity_name || "Cliente desconocido"}`)
      } else {
        setValidationStatus('invalid')
        setValidationMessage(result.message || "No se encontró ninguna garantía con este número en el sistema.")
      }
    } catch (err) {
      console.error("Error validating warranty:", err)
      setValidationStatus('invalid')
      setValidationMessage("Error al validar. Verifique su conexión.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-dialog sm:max-w-lg">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary shrink-0" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="atlas-dialog-body space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="document-date">Fecha del documento</Label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="document-date" type="date" value={selectedDate} onChange={handleDateChange} className="pl-10" />
            </div>
          </div>

          {showLinkedWarrantyInput && (
            <div className="space-y-2">
              <Label htmlFor="linked-warranty" className="font-semibold text-destructive">
                N° Garantía Original *
              </Label>
              <div className="flex gap-2">
                <Input
                  id="linked-warranty"
                  value={linkedNumber}
                  onChange={(e) => {
                    setLinkedNumber(e.target.value)
                    setValidationStatus('idle')
                    setValidationMessage("")
                  }}
                  placeholder="Ej: GAR-EMP-2026-001"
                  className={`flex-1 font-mono ${
                    validationStatus === 'valid'
                      ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-medium'
                      : validationStatus === 'invalid'
                        ? 'border-destructive/50 bg-destructive/10'
                        : ''
                  } ${initialLinkedWarranty ? 'cursor-not-allowed focus-visible:ring-0' : ''}`}
                  readOnly={!!initialLinkedWarranty}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={validateLinkedWarranty}
                  disabled={!linkedNumber.trim() || validationStatus === 'loading' || !!initialLinkedWarranty}
                  title={initialLinkedWarranty ? "Garantía ya vinculada" : "Validar Garantía"}
                  className={initialLinkedWarranty ? "border-emerald-500/50 bg-emerald-500/10 disabled:opacity-100" : ""}
                >
                  {validationStatus === 'loading' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : initialLinkedWarranty ? (
                    <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                </Button>
              </div>

              {validationStatus !== 'idle' && (
                <div
                  className={`text-xs p-2.5 rounded-lg border flex items-start gap-2 ${
                    validationStatus === 'valid'
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                      : 'bg-destructive/10 border-destructive/25 text-destructive'
                  }`}
                >
                  {validationStatus === 'valid' ? (
                    <Check className="h-4 w-4 mt-0.5 shrink-0" />
                  ) : (
                    <X className="h-4 w-4 mt-0.5 shrink-0" />
                  )}
                  <span>{validationMessage}</span>
                </div>
              )}

              {validationStatus === 'idle' && (
                <p className="text-xs text-muted-foreground">
                  Debe validar la garantía original antes de continuar.
                </p>
              )}
            </div>
          )}

          <div className="text-xs text-muted-foreground bg-accent/55 border border-primary/20 p-3.5 rounded-xl space-y-1">
            <p className="font-semibold text-primary">Información</p>
            <p className="text-foreground/80">
              Esta fecha aparecerá en el documento PDF generado. Puedes seleccionar cualquier fecha según tus necesidades.
            </p>
          </div>
        </div>

        <DialogFooter className="atlas-dialog-footer flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:space-x-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isGenerating}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={isGenerating || (showLinkedWarrantyInput && !initialLinkedWarranty && validationStatus !== 'valid')}
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                Generando...
              </>
            ) : (
              "Generar Documento"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
