"use client"

import { useState, useCallback, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Link, Unlink, Search } from "lucide-react"

export interface LinkedDocument {
  id: string
  document_id: string
  document: {
    id: string
    title: string | null
    document_number: string | null
    status: string | null
  } | null
}

interface DeliveryDocumentsLinkProps {
  deliveryId: string
  linkedDocuments: LinkedDocument[]
  /** Actualiza tanto el estado local del diálogo como el padre (Kanban) */
  onDocumentsChange: (documents: LinkedDocument[]) => void
  canEdit?: boolean
  companyId?: string // Added to filter documents by company
}

export function DeliveryDocumentsLink({
  deliveryId,
  linkedDocuments,
  onDocumentsChange,
  canEdit = true,
  companyId, // New prop
}: DeliveryDocumentsLinkProps) {
  const [open, setOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [availableDocuments, setAvailableDocuments] = useState<any[]>([])
  const [searching, setSearching] = useState(false)
  const localLinked = linkedDocuments
  const [revision, setRevision] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const q = searchQuery.trim()
    setAvailableDocuments([])
    if (!open || !q) {
      setSearching(false)
      return
    }
    const controller = new AbortController()
    setSearching(true)
    const timer = setTimeout(async () => {
      try {
        const term = JSON.stringify("%" + q + "%")
        let query = supabase.from("documents")
          .select("id,title,document_number,status,company_id")
          .or(`title.ilike.${term},document_number.ilike.${term}`).limit(10)
        if (companyId) query = query.eq("company_id", companyId)
        const { data, error } = await query.abortSignal(controller.signal)
        if (controller.signal.aborted) return
        if (error) throw error
        const ids = new Set(linkedDocuments.map(row => row.document_id))
        setAvailableDocuments(data.filter(d => !ids.has(d.id)))
      } catch {
        if (!controller.signal.aborted) toast.error("No se pudo buscar documentos")
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, searchQuery, linkedDocuments, companyId, revision])

  const handleInputChange = setSearchQuery

  const handleLink = useCallback(
    async (docId: string) => {
      if (!canEdit || saving) return
      setSaving(true)
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) throw new Error("No authenticated user")

        const { data: link, error } = await supabase
          .from("delivery_documents")
          .insert({
            delivery_id: deliveryId,
            document_id: docId,
            linked_by: user.id,
          })
          .select(`
            id,
            document_id,
            document:documents!delivery_documents_document_id_fkey (id, title, document_number, status)
          `)
          .single()

        if (error) throw error

        const updated = [...localLinked, link]
        onDocumentsChange(updated)
        setSearchQuery("")
        setAvailableDocuments([])
        toast.success("Documento vinculado")
      } catch (e: any) {
        toast.error("Error al vincular: " + e.message)
      } finally {
        setSaving(false)
      }
    },
    [deliveryId, localLinked, onDocumentsChange, canEdit, saving],
  )

  const handleUnlink = useCallback(
    async (linkId: string) => {
      if (!canEdit || saving) return
      setSaving(true)
      try {
        const { error } = await supabase.from("delivery_documents").delete().eq("id", linkId)
        if (error) throw error

        onDocumentsChange(linkedDocuments.filter(row => row.id !== linkId))
        toast.success("Documento desvinculado")
      } catch (e: any) {
        toast.error("Error al desvincular: " + e.message)
      } finally {
        setSaving(false)
      }
    },
    [linkedDocuments, onDocumentsChange, canEdit, saving],
  )

  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Documentos Relacionados</h3>
        <Badge variant="secondary">{localLinked.length}</Badge>
      </div>

      {canEdit && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="w-full bg-transparent">
              <Link className="h-4 w-4 mr-2" />
              Vincular Documento
            </Button>
          </DialogTrigger>

          <DialogContent className="max-w-6xl">
            <DialogHeader>
              <DialogTitle>Buscar y Vincular Documento</DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Título o número..."
                  value={searchQuery}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onKeyDown={event => { if (event.key === "Enter") setRevision(n => n + 1) }}
                />
                <Button type="button" size="icon" variant="outline" disabled={searching || !searchQuery.trim()} onClick={() => setRevision(n => n + 1)}>
                  <Search className="h-4 w-4" />
                </Button>
              </div>

              {searching && <p className="text-sm text-muted-foreground text-center">Buscando…</p>}

              {!searching && searchQuery.trim() && availableDocuments.length === 0 && (
                <p className="text-sm text-muted-foreground text-center">Sin resultados</p>
              )}

              <ScrollArea className="h-64 w-full border rounded-lg p-2">
                <div className="space-y-2">
                  {availableDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-start justify-between gap-2 p-2 hover:bg-muted rounded-lg transition-colors"
                    >
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="text-sm font-medium break-words">{doc.title}</p>
                        <p className="text-xs text-muted-foreground break-words">{doc.document_number}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={saving}
                        onClick={() => handleLink(doc.id)}
                        className="flex-shrink-0 mt-1"
                      >
                        <Link className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <div className="space-y-2 max-w-xl">
        {localLinked.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No hay documentos relacionados</p>
        ) : (
          localLinked.map((link) => (
            <div
              key={link.id}
              className="flex items-start justify-between gap-2 p-3 bg-muted rounded-lg hover:bg-muted/80 transition-colors"
            >
              <div className="flex-1 min-w-0 pr-2">
                <p className="text-sm font-medium break-words">{link.document?.title ?? "Documento no disponible"}</p>
                <p className="text-xs text-muted-foreground break-words">
                  {link.document?.document_number}
                </p>
              </div>

              {canEdit && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => handleUnlink(link.id)}
                  className="h-8 w-8 p-0 text-destructive hover:text-destructive flex-shrink-0 mt-1"
                >
                  <Unlink className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))
        )}
      </div>
    </Card>
  )
}
