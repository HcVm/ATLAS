"use client"

import type React from "react"

import type { SupabaseClient } from "@supabase/supabase-js"
import { useRef, useState } from "react"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"

interface CollectionNoteFormProps {
  collectionId: string
  saleId: string
  saleStatus: string
  onSuccess: (status: string) => void
  onConflict: (status: string) => void
  onCancel: () => void
}

export function CollectionNoteForm({ collectionId, saleId, saleStatus, onSuccess, onConflict, onCancel }: CollectionNoteFormProps) {
  const [loading, setLoading] = useState(false)
  const saving = useRef(false)
  const requestId = useRef<string | null>(null)
  const [expected, setExpected] = useState(saleStatus)
  const [conflict, setConflict] = useState(false)
  const [formData, setFormData] = useState({
    attended_by: "", // Changed from auto-filled user ID to empty manual field
    action_taken: "",
    instructions_given: "",
    next_steps: "",
    collection_sale_status: saleStatus,
    notes: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving.current) return

    if (
      !formData.attended_by.trim() ||
      !formData.action_taken.trim() ||
      !formData.instructions_given.trim() ||
      !formData.next_steps.trim()
    ) {
      toast.error("Por favor completa todos los campos requeridos")
      return
    }

    try {
      saving.current = true
      setLoading(true)
      requestId.current ??= crypto.randomUUID()
      const { collection_sale_status, ...fields } = formData
      const { data, error } = await (supabase as SupabaseClient).rpc("atlas_add_collection_note", {
        p_id: requestId.current,
        p_tracking: collectionId,
        p_sale: saleId,
        p_expected: expected,
        p_requested: collection_sale_status === expected ? null : collection_sale_status,
        p_note: { ...fields, notes: fields.notes || null },
      })
      if (error) throw error
      if (typeof data?.saved !== "boolean" || typeof data.status !== "string") {
        throw new Error("No se pudo confirmar el registro de la nota.")
      }
      if (!data.saved) {
        setExpected(data.status)
        setFormData(previous => ({ ...previous, collection_sale_status: data.status }))
        setConflict(true)
        onConflict(data.status)
        return
      }
      toast.success("Nota de seguimiento registrada")
      onSuccess(data.status)
    } catch (error: any) {
      toast.error("Error: " + error.message)
    } finally {
      saving.current = false
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nueva Nota de Seguimiento</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="attended_by">¿Quién le atendió? (De parte del cliente) *</Label>
            <Input
              id="attended_by"
              placeholder="Ej: Juan García, Responsable de Compras"
              value={formData.attended_by}
              onChange={(e) => setFormData({ ...formData, attended_by: e.target.value })}
              disabled={loading}
            />
          </div>

          <div>
            <Label htmlFor="action_taken">Acción Realizada *</Label>
            <Input
              id="action_taken"
              placeholder="Ej: Llamada telefónica al cliente"
              value={formData.action_taken}
              onChange={(e) => setFormData({ ...formData, action_taken: e.target.value })}
              disabled={loading}
            />
          </div>

          <div>
            <Label htmlFor="instructions_given">¿Qué se le indicó? *</Label>
            <Textarea
              id="instructions_given"
              placeholder="Detalla las instrucciones dadas al cliente..."
              value={formData.instructions_given}
              onChange={(e) => setFormData({ ...formData, instructions_given: e.target.value })}
              disabled={loading}
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="next_steps">Próximos Pasos *</Label>
            <Textarea
              id="next_steps"
              placeholder="Indica los pasos a seguir en la próxima iteración..."
              value={formData.next_steps}
              onChange={(e) => setFormData({ ...formData, next_steps: e.target.value })}
              disabled={loading}
              rows={3}
            />
          </div>

          <div>
            {conflict && (
              <p role="alert" className="mb-3 rounded-lg border border-coral/40 bg-coral/10 p-3 text-sm text-foreground">
                Otra persona cambió la venta a <strong>{expected}</strong>. Conservamos tu borrador.
                Revisa el estado antes de guardar de nuevo.
              </p>
            )}
            <Label htmlFor="status">Estado de Venta</Label>
            <Select
              value={formData.collection_sale_status}
              onValueChange={(value) => setFormData({ ...formData, collection_sale_status: value })}
              disabled={loading}
            >
              <SelectTrigger id="status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="comprometido">Comprometido</SelectItem>
                <SelectItem value="devengado">Devengado</SelectItem>
                <SelectItem value="girado">Girado</SelectItem>
                <SelectItem value="firmado">Firmado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="notes">Observaciones (Opcional)</Label>
            <Textarea
              id="notes"
              placeholder="Notas adicionales..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              disabled={loading}
              rows={2}
            />
          </div>

          <div className="flex gap-2 justify-end pt-4">
            <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Guardar Nota
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
