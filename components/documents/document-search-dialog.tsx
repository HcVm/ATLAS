"use client"

import { useState, useEffect } from "react"
import { Search, FileText, MapPin, Calendar, User, Download, Eye, Lock } from 'lucide-react'
import { format } from "date-fns"
import { es } from "date-fns/locale"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Loader2 } from 'lucide-react'
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useRouter } from 'next/navigation'
import { useToast } from "@/hooks/use-toast"

interface DocumentSearchResult {
  id: string
  document_number: string
  title: string
  status: string | null
  current_department_id: string
  departments: {
    id: string
    name: string
    color?: string | null
  } | null
  created_at: string | null
  created_by: string
  company_id: string | null
  profiles?: {
    full_name: string
  } | null
  document_movements?: Array<{
    to_department_id: string
    from_department_id: string
  }>
}

interface DocumentSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const getStatusBadge = (status: string) => {
  switch (status) {
    case "pending":
      return (
        <Badge
          variant="outline"
          className="bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25"
        >
          Pendiente
        </Badge>
      )
    case "in_progress":
      return (
        <Badge
          variant="outline"
          className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25"
        >
          En Progreso
        </Badge>
      )
    case "completed":
      return (
        <Badge
          variant="outline"
          className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
        >
          Completado
        </Badge>
      )
    case "cancelled":
      return (
        <Badge
          variant="outline"
          className="bg-destructive/10 text-destructive border-destructive/25"
        >
          Cancelado
        </Badge>
      )
    default:
      return <Badge variant="outline">{status}</Badge>
  }
}

export function DocumentSearchDialog({ open, onOpenChange }: DocumentSearchDialogProps) {
  const { user } = useAuth()
  const router = useRouter()
  const { toast } = useToast()
  const [searchTerm, setSearchTerm] = useState("")
  const [results, setResults] = useState<DocumentSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const searchDocuments = async (query: string) => {
    if (!query.trim()) {
      setResults([])
      setHasSearched(false)
      return
    }

    try {
      setLoading(true)
      setHasSearched(true)

      let searchQuery = supabase
        .from("documents")
        .select(
          `
          id,
          document_number,
          title,
          status,
          current_department_id,
          departments:current_department_id (
            id,
            name,
            color
          ),
          created_at,
          created_by,
          company_id,
          profiles!documents_created_by_fkey (full_name),
          document_movements!document_movements_document_id_fkey (
            to_department_id,
            from_department_id
          )
        `,
        )
        .ilike("document_number", `%${query}%`)

      if (user?.role === "admin") {
        // Admins can see all documents
      } else if (user?.company_id) {
        searchQuery = searchQuery.eq("company_id", user.company_id)
      }

      const { data, error } = await searchQuery.limit(20)

      if (error) {
        console.error("Search error:", error)
        toast({
          title: "Error en búsqueda",
          description: "No se pudieron buscar los documentos",
          variant: "destructive",
        })
        setResults([])
        return
      }

      let filteredResults = data || []

      if (user?.role !== "admin" && user?.role !== "supervisor" && user?.department_id) {
        // Regular users: filter to only show documents they can access
        filteredResults = (data || []).filter((doc) => {
          // Can see if created by them
          if (doc.created_by === user.id) return true

          // Can see if currently in their department
          if (doc.current_department_id === user.department_id) return true

          // Can see if it passed through their department
          if (doc.document_movements && doc.document_movements.length > 0) {
            const hasPassedThrough = doc.document_movements.some(
              (movement: any) =>
                movement.to_department_id === user.department_id || movement.from_department_id === user.department_id,
            )
            if (hasPassedThrough) return true
          }

          return false
        })
      }

      setResults(filteredResults as unknown as DocumentSearchResult[])
    } catch (error: any) {
      console.error("Unexpected search error:", error)
      toast({
        title: "Error",
        description: "Ocurrió un error al buscar",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchTerm.trim()) {
        searchDocuments(searchTerm)
      } else {
        setResults([])
        setHasSearched(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchTerm])

  const canDownloadDocument = (document: DocumentSearchResult): boolean => {
    if (user?.role === "admin" || user?.role === "supervisor") {
      return true
    }

    // Regular users can only download if document is in their department
    return document.current_department_id === user?.department_id
  }

  const handleViewDocument = (docId: string) => {
    onOpenChange(false)
    router.push(`/documents/${docId}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-dialog max-w-2xl">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle className="flex items-center gap-2">
            <Search className="h-5 w-5 text-primary shrink-0" />
            Buscar Documento
          </DialogTitle>
          <DialogDescription>
            {user?.role === "admin"
              ? "Busca cualquier documento en el sistema."
              : user?.role === "supervisor"
                ? "Busca documentos de tu empresa."
                : "Busca documentos que hayas visto o creado."}
          </DialogDescription>
        </DialogHeader>

        {/* Sticky Search Bar */}
        <div className="shrink-0 border-b border-border bg-card px-4 sm:px-6 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Ingrese número de documento (ej: DOC-001)"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
              autoFocus
            />
          </div>
        </div>

        {/* Results */}
        <div className="atlas-dialog-body space-y-3">
          {loading && (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {!loading && !hasSearched && (
            <div className="text-center py-10 text-muted-foreground">
              <FileText className="h-10 w-10 mx-auto opacity-40 mb-3" />
              <p className="text-sm">Ingresa un número de documento para buscar</p>
            </div>
          )}

          {!loading && hasSearched && results.length === 0 && (
            <div className="text-center py-10 text-muted-foreground">
              <FileText className="h-10 w-10 mx-auto opacity-40 mb-3" />
              <p className="text-sm">No se encontraron documentos</p>
            </div>
          )}

          {results.map((doc) => {
            const canDownload = canDownloadDocument(doc)

            return (
              <div
                key={doc.id}
                className="rounded-xl border border-border bg-muted/35 p-4 space-y-3 hover:border-primary/40 transition-colors"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-foreground truncate">{doc.title || "Sin título"}</h3>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">{doc.document_number}</p>
                  </div>
                  <div className="shrink-0">{getStatusBadge(doc.status ?? "pending")}</div>
                </div>

                {/* Info Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="flex items-center gap-2 text-foreground">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{doc.departments?.name || "Sin departamento"}</span>
                  </div>
                  <div className="flex items-center gap-2 text-foreground">
                    <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{doc.profiles?.full_name || "Usuario"}</span>
                  </div>
                  <div className="flex items-center gap-2 text-foreground tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span>
                      {doc.created_at ? format(new Date(doc.created_at), "dd/MM/yyyy", { locale: es }) : "-"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {canDownload ? (
                      <Badge
                        variant="outline"
                        className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 text-[11px]"
                      >
                        Acceso completo
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25 text-[11px]"
                      >
                        <Lock className="h-3 w-3 mr-1" />
                        Solo lectura
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Warning for read-only access */}
                {!canDownload && (
                  <div className="bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                    Este documento está en otro departamento. Solo puedes ver la información, no descargar archivos.
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2 pt-2 border-t border-border">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleViewDocument(doc.id)}
                    className="flex-1"
                  >
                    <Eye className="h-4 w-4 mr-1.5" />
                    Ver
                  </Button>
                  {canDownload && (
                    <Button size="sm" onClick={() => handleViewDocument(doc.id)} className="flex-1">
                      <Download className="h-4 w-4 mr-1.5" />
                      Descargar
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="atlas-dialog-footer flex justify-end">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
