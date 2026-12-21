"use client"

import { useState } from "react"

import type React from "react"
import { useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { format } from "date-fns"

interface Product {
  id: string
  name: string
  code: string
  cost_price: number | null
}

interface QuickInternalEntryDialogProps {
  product: Product | null
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  onSuccess: (newQuantity: number) => void
}

export function QuickInternalEntryDialog({
  product,
  isOpen,
  onOpenChange,
  companyId,
  onSuccess,
}: QuickInternalEntryDialogProps) {
  const [quantity, setQuantity] = useState<number>(1)
  const [costPrice, setCostPrice] = useState<number>(0)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (product) {
      setCostPrice(product.cost_price || 0)
    }
  }, [product])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!product || !companyId) return

    if (quantity <= 0) {
      toast.error("La cantidad debe ser mayor a 0")
      return
    }

    setIsSubmitting(true)

    try {
      const payload = {
        product_id: product.id,
        movement_type: "entrada",
        quantity: quantity,
        cost_price: costPrice,
        reason: "Uso Interno",
        requested_by: "Franco Quintos",
        department_requesting: "Almacén",
        movement_date: format(new Date(), "yyyy-MM-dd"),
        company_id: companyId,
        notes: "Entrada rápida desde lista de productos",
      }

      const response = await fetch("/api/internal-inventory-movements", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || "Error al registrar la entrada")
      }

      toast.success("Entrada registrada exitosamente")
      onSuccess(quantity)
      onOpenChange(false)
      setQuantity(1)
    } catch (error: any) {
      console.error("Error submitting quick movement:", error)
      toast.error(error.message || "Error al registrar la entrada")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-dialog sm:max-w-md">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle>Registrar Entrada · Uso Interno</DialogTitle>
          <DialogDescription>
            Ingresa la cantidad y el costo para <strong className="text-foreground">{product?.name}</strong>.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="atlas-dialog-body space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="quantity">Cantidad</Label>
                <Input
                  id="quantity"
                  type="number"
                  min="1"
                  step="1"
                  value={quantity}
                  onChange={(e) => setQuantity(Number.parseInt(e.target.value) || 0)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="costPrice">Costo Unitario (S/)</Label>
                <Input
                  id="costPrice"
                  type="number"
                  min="0"
                  step="0.01"
                  value={costPrice}
                  onChange={(e) => setCostPrice(Number.parseFloat(e.target.value) || 0)}
                  required
                />
              </div>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground space-y-1.5">
              <div className="flex justify-between gap-2">
                <span>Motivo</span>
                <span className="font-medium text-foreground">Ingreso a Almacén</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Solicitado por</span>
                <span className="font-medium text-foreground">Franco Quintos</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Departamento</span>
                <span className="font-medium text-foreground">Almacén</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Fecha</span>
                <span className="font-medium tabular-nums text-foreground">{format(new Date(), "dd/MM/yyyy")}</span>
              </div>
            </div>
          </div>
          <DialogFooter className="atlas-dialog-footer flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:space-x-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Registrando...
                </>
              ) : (
                "Registrar Entrada"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
