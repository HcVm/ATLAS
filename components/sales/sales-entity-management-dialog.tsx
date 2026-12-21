"use client"

import { useState, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Search, Edit, Building2, User, Mail, MapPin, Hash, Briefcase, Plus } from "lucide-react"
import { EditSalesEntityDialog } from "./edit-sales-entity-dialog"
import { Badge } from "@/components/ui/badge"
import { motion, AnimatePresence } from "framer-motion"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

interface SalesEntity {
  id: string
  name: string
  ruc: string
  executing_unit: string | null
  fiscal_address: string | null
  email: string | null
  contact_person: string | null
  client_type: "private" | "government" | string | null
}

interface SalesEntityManagementDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string | undefined
  canEdit: boolean
}

export function SalesEntityManagementDialog({
  open,
  onOpenChange,
  companyId,
  canEdit,
}: SalesEntityManagementDialogProps) {
  const [salesEntities, setSalesEntities] = useState<SalesEntity[]>([])
  const [loading, setLoading] = useState(true)
  const [entitySearchTerm, setEntitySearchTerm] = useState("")
  const [editingSalesEntity, setEditingSalesEntity] = useState<SalesEntity | null>(null)
  const [showEditSalesEntityDialog, setShowEditSalesEntityDialog] = useState(false)

  useEffect(() => {
    if (open && companyId) {
      fetchSalesEntities(companyId)
    }
  }, [open, companyId])

  const fetchSalesEntities = async (companyId: string) => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from("sales_entities")
        .select("id, name, ruc, executing_unit, fiscal_address, email, contact_person, client_type")
        .eq("company_id", companyId)
        .order("name")

      if (error) throw error
      setSalesEntities(data || [])
    } catch (error: any) {
      console.error("Error fetching sales entities:", error)
      toast.error("Error al cargar las entidades de venta: " + error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleEditSalesEntity = (entity: SalesEntity) => {
    setEditingSalesEntity(entity)
    setShowEditSalesEntityDialog(true)
  }

  const handleSalesEntityUpdateSuccess = () => {
    setShowEditSalesEntityDialog(false)
    setEditingSalesEntity(null)
    if (companyId) {
      fetchSalesEntities(companyId) // Refresh the list after successful edit
    }
  }

  const getClientTypeLabel = (clientType: string | null) => {
    switch (clientType) {
      case "private":
        return "Privado"
      case "government":
        return "Gubernamental"
      default:
        return "No definido"
    }
  }

  const getClientTypeBadgeVariant = (clientType: string | null) => {
    switch (clientType) {
      case "private":
        return "secondary"
      case "government":
        return "default"
      default:
        return "outline"
    }
  }

  const filteredSalesEntities = salesEntities.filter(
    (entity) =>
      entity.name.toLowerCase().includes(entitySearchTerm.toLowerCase()) ||
      entity.ruc.includes(entitySearchTerm) ||
      (entity.executing_unit && entity.executing_unit.toLowerCase().includes(entitySearchTerm.toLowerCase())) ||
      (entity.fiscal_address && entity.fiscal_address.toLowerCase().includes(entitySearchTerm.toLowerCase())) ||
      (entity.email && entity.email.toLowerCase().includes(entitySearchTerm.toLowerCase())) ||
      (entity.contact_person && entity.contact_person.toLowerCase().includes(entitySearchTerm.toLowerCase())),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-dialog max-w-5xl">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary shrink-0" />
            Gestionar Entidades de Venta
          </DialogTitle>
          <DialogDescription>Administra tu directorio de clientes y entidades.</DialogDescription>
        </DialogHeader>

        {/* Sticky Search Bar */}
        <div className="shrink-0 border-b border-border bg-card px-4 sm:px-6 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre, RUC, dirección, email..."
              value={entitySearchTerm}
              onChange={(e) => setEntitySearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <div className="atlas-dialog-body">
          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center gap-4 p-4 rounded-xl border border-border">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredSalesEntities.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/30 py-12 px-4 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Building2 className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-base font-semibold text-foreground">
                {entitySearchTerm ? "No se encontraron coincidencias" : "No hay entidades registradas"}
              </h3>
              <p className="text-sm text-muted-foreground max-w-xs mx-auto mt-1">
                {entitySearchTerm
                  ? "Intenta con otros términos de búsqueda."
                  : "Las entidades se crean automáticamente al registrar nuevas ventas o cotizaciones."}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-border overflow-x-auto atlas-table">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="pl-4 font-semibold">Entidad / Razón Social</TableHead>
                    <TableHead className="font-semibold">Identificación</TableHead>
                    <TableHead className="font-semibold">Contacto</TableHead>
                    <TableHead className="font-semibold">Ubicación</TableHead>
                    <TableHead className="text-right pr-4 font-semibold">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSalesEntities.map((entity) => (
                    <TableRow key={entity.id}>
                      <TableCell className="pl-4 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">{entity.name}</span>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <Badge variant={getClientTypeBadgeVariant(entity.client_type)} className="text-[11px]">
                              {getClientTypeLabel(entity.client_type)}
                            </Badge>
                            {entity.executing_unit && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Briefcase className="h-3 w-3" /> {entity.executing_unit}
                              </span>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5">
                        <div className="flex items-center gap-1.5">
                          <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="font-mono text-sm text-foreground">{entity.ruc}</span>
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5">
                        <div className="space-y-1">
                          {entity.contact_person && (
                            <div className="flex items-center gap-1.5 text-sm text-foreground">
                              <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                              <span>{entity.contact_person}</span>
                            </div>
                          )}
                          {entity.email && (
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Mail className="h-3.5 w-3.5 shrink-0" />
                              <span>{entity.email}</span>
                            </div>
                          )}
                          {!entity.contact_person && !entity.email && (
                            <span className="text-xs text-muted-foreground italic">No registrado</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5">
                        {entity.fiscal_address ? (
                          <div className="flex items-start gap-1.5 max-w-[220px]">
                            <MapPin className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                            <span className="text-xs text-muted-foreground line-clamp-2">{entity.fiscal_address}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground italic">No registrada</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right pr-4 py-3.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEditSalesEntity(entity)}
                          disabled={!canEdit}
                          className="h-8 w-8"
                          aria-label={`Editar ${entity.name}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <div className="atlas-dialog-footer flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {filteredSalesEntities.length} de {salesEntities.length} entidades
          </span>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </div>

        {/* Nested EditSalesEntityDialog */}
        {editingSalesEntity && (
          <EditSalesEntityDialog
            open={showEditSalesEntityDialog}
            onOpenChange={setShowEditSalesEntityDialog}
            entity={editingSalesEntity as any}
            onSuccess={handleSalesEntityUpdateSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
