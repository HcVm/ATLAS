"use client"

import { useState, useEffect, useRef } from "react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Clock, Plus } from "lucide-react"
import { DeliveryAttachments, type DeliveryAttachment } from "@/components/deliveries/delivery-attachments"
import { DeliveryDocumentsLink, type LinkedDocument } from "@/components/deliveries/delivery-documents-link"
import { CollectionNoteForm } from "./collection-note-form"

interface CollectionData {
  id: string
  delivery_id: string
  sale_id: string
  collection_status: string
  days_in_current_status: number
  status_start_date: string
  created_at: string
  sales: {
    id: string
    sale_number: string
    entity_name: string
    entity_ruc: string
    total_sale: number
    sale_status: string
    created_at: string
    company_id: string
  }
  deliveries: {
    id: string
    delivery_status: string
    actual_delivery_date: string
  }
}

interface CollectionNote {
  id: string
  action_taken: string
  attended_by: string // Now storing text instead of UUID
  instructions_given: string
  next_steps: string
  collection_sale_status: string
  notes: string | null
  created_at: string | null
}



interface CollectionDetailsModalProps {
  collection: CollectionData
  open: boolean
  onOpenChange: (open: boolean) => void
  onRefresh: () => void
  readOnly?: boolean
}

function isValidUUID(id: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(id);
}

export function CollectionDetailsModal({ collection, open, onOpenChange, onRefresh, readOnly = false }: CollectionDetailsModalProps) {
  const { user } = useAuth()
  const [notes, setNotes] = useState<CollectionNote[]>([])
  const [loadingNotes, setLoadingNotes] = useState(false)
  const changing = useRef(false)
  const [savingStatus, setSavingStatus] = useState(false)
  const [attachments, setAttachments] = useState<DeliveryAttachment[] | null>(null)
  const [linkedDocuments, setLinkedDocuments] = useState<LinkedDocument[] | null>(null)
  const [tab, setTab] = useState("informacion")
  const [failedTab, setFailedTab] = useState("")
  const [revision, setRevision] = useState(0)
  const [loadedNotes, setLoadedNotes] = useState(false)
  const [showNoteForm, setShowNoteForm] = useState(false)
  const [currentSaleStatus, setCurrentSaleStatus] = useState(collection.sales?.sale_status)

  useEffect(() => {
    setCurrentSaleStatus(collection.sales?.sale_status)
  }, [collection.sales?.sale_status])

  useEffect(() => {
    if (!open || tab !== "seguimiento" || !loadedNotes || typeof window === "undefined") return
    const controller = new AbortController()
    let checking = false
    async function checkNotes() {
      if (document.hidden || checking) return
      checking = true
      try {
        const { data, count, error } = await supabase.from("collection_notes")
          .select("id", { count: "exact" }).eq("sale_id", collection.sale_id)
          .order("created_at", { ascending: false }).order("id").limit(1).abortSignal(controller.signal)
        if (!controller.signal.aborted && !error && (count !== notes.length || data?.[0]?.id !== notes[0]?.id)) {
          setLoadedNotes(false)
        }
      } finally {
        checking = false
      }
    }
    const timer = window.setInterval(checkNotes, 10000)
    window.addEventListener("focus", checkNotes)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener("focus", checkNotes)
    }
  }, [open, tab, loadedNotes, collection.sale_id, notes])

  useEffect(() => {
    if (!open || tab === "informacion" || (tab === "seguimiento" && loadedNotes)
      || (tab === "archivos" && attachments) || (tab === "documentos" && linkedDocuments)) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      setFailedTab("")
      try {
        if (tab === "seguimiento") {
          setLoadingNotes(true)
          const rows: CollectionNote[] = []
          for (let offset = 0; ; offset += 250) {
            const { data, error } = await supabase.from("collection_notes")
              .select("id,action_taken,attended_by,instructions_given,next_steps,collection_sale_status,notes,created_at")
              .eq("sale_id", collection.sale_id).order("created_at", { ascending: false }).order("id")
              .range(offset, offset + 249).abortSignal(signal)
            if (signal.aborted) return
            if (error) throw error
            rows.push(...data)
            if (data.length < 250) break
          }
          setNotes(rows)
          setLoadedNotes(true)
        } else if (tab === "archivos") {
          const { data, error } = await supabase.from("delivery_attachments")
            .select("id,file_name,file_url,file_size,file_type,created_at")
            .eq("delivery_id", collection.delivery_id).order("created_at", { ascending: false }).abortSignal(signal)
          if (error) throw error
          if (!signal.aborted) setAttachments(data)
        } else if (tab === "documentos") {
          const { data, error } = await supabase.from("delivery_documents")
            .select("id,document_id,document:documents!delivery_documents_document_id_fkey(id,title,document_number,status)")
            .eq("delivery_id", collection.delivery_id).abortSignal(signal)
          if (error) throw error
          if (!signal.aborted) setLinkedDocuments(data)
        }
      } catch {
        if (!signal.aborted) setFailedTab(tab)
      } finally {
        if (!signal.aborted) setLoadingNotes(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [tab, open, collection.sale_id, collection.delivery_id, loadedNotes, attachments, linkedDocuments, revision])

  const handleStatusUpdate = async (newSt: string) => {
    if (readOnly || changing.current || newSt === collection.collection_status) return
    changing.current = true
    setSavingStatus(true)
    try {
      const { data, error } = await supabase
        .from("collection_tracking")
        .update({
          collection_status: newSt,
          days_in_current_status: 0,
          status_start_date: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", collection.id).eq("sale_id", collection.sale_id)
        .eq("collection_status", collection.collection_status)
        .eq("status_start_date", collection.status_start_date)
        .select("id")

      if (error) throw error
      if (!data?.length) {
        toast.warning("Otra sesión modificó la cobranza. Actualizamos la lista sin aplicar tu cambio.")
        onRefresh()
        onOpenChange(false)
        return
      }

      if (newSt === "verde" && collection.sales?.company_id && isValidUUID(collection.sales.company_id)) {
        try {
          // Get users from sales, secretaría, administración, and gerencia logística departments
          const { data: departmentUsers, error: usersError } = await supabase
            .from("profiles")
            .select(`
              id,
              email,
              full_name,
              department:departments!profiles_department_id_fkey!inner(name)
            `)
            .eq("company_id", collection.sales.company_id)
            .in("department.name", ["Ventas", "Secretaría", "Administración", "Gerencia Logística"]);

          if (usersError) throw usersError
          if (departmentUsers && departmentUsers.length > 0) {
            const today = new Date()
            const fiveDaysLater = new Date(today)
            fiveDaysLater.setDate(fiveDaysLater.getDate() + 5)
            const tenDaysLater = new Date(today)
            tenDaysLater.setDate(tenDaysLater.getDate() + 10)

            // Create events for each user
            const calendarEvents = []
            for (const user of departmentUsers) {
              // 5 days event
              calendarEvents.push({
                user_id: user.id,
                company_id: collection.sales.company_id,
                title: `Seguimiento Cobranza - Venta #${collection.sales?.sale_number}`,
                description: `Revisar estado de cobranza para ${collection.sales?.entity_name}. Total: S/ ${collection.sales?.total_sale}`,
                event_date: fiveDaysLater.toISOString().split("T")[0],
                importance: "medium",
                category: "cobranza",
              })
              // 10 days event
              calendarEvents.push({
                user_id: user.id,
                company_id: collection.sales.company_id,
                title: `Seguimiento Cobranza - Venta #${collection.sales?.sale_number}`,
                description: `Revisar notas y estado de cobranza para ${collection.sales?.entity_name}. Total: S/ ${collection.sales?.total_sale}`,
                event_date: tenDaysLater.toISOString().split("T")[0],
                importance: "high",
                category: "cobranza",
              })
            }

            // Insert calendar events
            if (calendarEvents.length > 0) {
              const { error: eventError } = await supabase.from("calendar_events").insert(calendarEvents)
              if (eventError) throw eventError
            }
          }
        } catch (calendarError) {
          console.warn("Error creating calendar events:", calendarError)
          toast.warning("La cobranza cambió, pero no se pudieron crear los recordatorios.")
        }
      } else if (newSt === "verde") {
        console.error("Company ID is invalid or undefined, skipping calendar event creation");
      }

      toast.success("Estado actualizado")
      onRefresh()
      onOpenChange(false)
    } catch (error: any) {
      toast.error("Error al actualizar: " + error.message)
    } finally {
      changing.current = false
      setSavingStatus(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pendiente":
        return "bg-muted text-muted-foreground border-border"
      case "verde":
        return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
      case "amarillo":
        return "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25"
      case "rojo":
        return "bg-destructive/10 text-destructive border-destructive/25"
      case "pagado":
        return "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25"
      default:
        return "bg-muted text-muted-foreground border-border"
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-drawer atlas-drawer-wide">
        <DialogHeader className="atlas-drawer-header">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-lg sm:text-xl">
            <span>Detalles de Cobranza</span>
            <Badge variant="outline" className={getStatusColor(collection.collection_status)}>
              {collection.collection_status.toUpperCase()} ({collection.days_in_current_status} días)
            </Badge>
          </DialogTitle>
          <DialogDescription>
            Venta #{collection.sales?.sale_number} · {collection.sales?.entity_name}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={setTab} className="flex-1 min-h-0 flex flex-col">
          <div className="shrink-0 border-b border-border bg-card px-4 sm:px-6 py-2.5">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="informacion">Información</TabsTrigger>
              <TabsTrigger value="seguimiento">Seguimiento</TabsTrigger>
              <TabsTrigger value="documentos">Documentos</TabsTrigger>
              <TabsTrigger value="archivos">Archivos</TabsTrigger>
            </TabsList>
          </div>

          <div className="atlas-drawer-body space-y-4">
            {failedTab === tab && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
              >
                <span>No se pudieron cargar los datos.</span>
                <Button variant="outline" size="sm" onClick={() => setRevision((n) => n + 1)}>
                  Reintentar
                </Button>
              </div>
            )}

            <TabsContent value="informacion" className="mt-0 space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Datos Generales</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Cliente</p>
                      <p className="text-base font-semibold text-foreground mt-0.5">{collection.sales?.entity_name}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">RUC</p>
                      <p className="text-base font-mono font-semibold text-foreground mt-0.5">
                        {collection.sales?.entity_ruc}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Monto</p>
                      <p className="text-base font-semibold tabular-nums text-foreground mt-0.5">
                        S/ {(collection.sales?.total_sale || 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Fecha de Venta
                      </p>
                      <p className="text-base font-semibold tabular-nums text-foreground mt-0.5">
                        {collection.sales?.created_at
                          ? format(new Date(collection.sales.created_at), "dd/MM/yyyy", { locale: es })
                          : "N/A"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Estado de Cobranza</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                        Semáforo de Estado
                      </p>
                      <Badge variant="outline" className={`text-sm py-1.5 px-3 ${getStatusColor(collection.collection_status)}`}>
                        {collection.collection_status.toUpperCase()} ({collection.days_in_current_status} días)
                      </Badge>
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                        Estado de Venta
                      </p>
                      <Badge variant="outline" className="text-sm py-1.5 px-3">
                        {(currentSaleStatus || collection.sales?.sale_status || "").toUpperCase()}
                      </Badge>
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="space-y-2 pt-2 border-t border-border">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Cambiar Estado
                      </p>
                      {showNoteForm && <p className="text-sm text-muted-foreground">Guarda o cancela la nota de seguimiento antes de cambiar el estado.</p>}
                      <div className="flex gap-2 flex-wrap">
                        {["pendiente", "verde", "amarillo", "rojo", "pagado"].map((status) => (
                          <Button
                            key={status}
                            variant={collection.collection_status === status ? "default" : "outline"}
                            size="sm"
                            disabled={savingStatus || showNoteForm || collection.collection_status === status}
                            aria-pressed={collection.collection_status === status}
                            onClick={() => handleStatusUpdate(status)}
                            className={collection.collection_status === status ? getStatusColor(status) : ""}
                          >
                            {status === "pendiente" ? "A ESPERA" : status.toUpperCase()}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="seguimiento" forceMount={showNoteForm || undefined} className="mt-0 space-y-4 data-[state=inactive]:hidden">
              {!readOnly && (
                <div className="flex justify-end">
                  <Button disabled={showNoteForm} onClick={() => setShowNoteForm(true)} size="sm">
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar Nota
                  </Button>
                </div>
              )}

              {showNoteForm && (
                <CollectionNoteForm
                  collectionId={collection.id}
                  saleId={collection.sale_id}
                  saleStatus={currentSaleStatus}
                  onConflict={(status) => {
                    setCurrentSaleStatus(status)
                    setLoadedNotes(false)
                    onRefresh()
                  }}
                  onSuccess={(status) => {
                    setCurrentSaleStatus(status)
                    onRefresh()
                    setShowNoteForm(false)
                    setLoadedNotes(false)
                  }}
                  onCancel={() => setShowNoteForm(false)}
                />
              )}

              {failedTab === tab ? null : loadingNotes || !loadedNotes ? (
                <div className="text-center py-8 text-sm text-muted-foreground">Cargando...</div>
              ) : notes.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <Clock className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">No hay notas de seguimiento</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {notes.map((note) => (
                    <Card key={note.id}>
                      <CardHeader className="pb-2">
                        <div className="flex flex-wrap justify-between items-start gap-2">
                          <div>
                            <CardTitle className="text-base">{note.action_taken}</CardTitle>
                            <CardDescription className="tabular-nums">
                              {note.created_at
                                ? format(new Date(note.created_at), "dd/MM/yyyy HH:mm", { locale: es })
                                : "Sin fecha"}
                            </CardDescription>
                          </div>
                          <Badge variant="outline">{note.collection_sale_status}</Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-2 text-sm">
                        <p className="font-medium text-foreground">Atendido por: {note.attended_by}</p>
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Se indicó:</p>
                          <p className="text-sm text-foreground">{note.instructions_given}</p>
                        </div>
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Próximos pasos:
                          </p>
                          <p className="text-sm text-foreground">{note.next_steps}</p>
                        </div>
                        {note.notes && (
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                              Observaciones:
                            </p>
                            <p className="text-sm text-foreground">{note.notes}</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="documentos" className="mt-0">
              {linkedDocuments ? (
                <DeliveryDocumentsLink
                  deliveryId={collection.delivery_id}
                  linkedDocuments={linkedDocuments}
                  onDocumentsChange={setLinkedDocuments}
                  canEdit={!readOnly && (user?.role === "admin" || user?.role === "supervisor")}
                  companyId={collection.sales?.company_id}
                />
              ) : (
                failedTab !== tab && (
                  <p className="py-8 text-center text-sm text-muted-foreground">Cargando documentos…</p>
                )
              )}
            </TabsContent>

            <TabsContent value="archivos" className="mt-0">
              {attachments ? (
                <DeliveryAttachments
                  deliveryId={collection.delivery_id}
                  attachments={attachments}
                  onAttachmentsChange={setAttachments}
                  canEdit={!readOnly && (user?.role === "admin" || user?.role === "supervisor")}
                />
              ) : (
                failedTab !== tab && (
                  <p className="py-8 text-center text-sm text-muted-foreground">Cargando archivos…</p>
                )
              )}
            </TabsContent>
          </div>
        </Tabs>

        <div className="atlas-drawer-footer flex justify-end">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
