"use client"

import { useState, useEffect } from "react"
import { useParams } from "next/navigation"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { AlertCircle, Clock, MapPin, User, FileText } from "lucide-react"
import { createClient } from "@supabase/supabase-js"
import { Button } from "@/components/ui/button"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const supabase = createClient(supabaseUrl, supabaseAnonKey)

interface DocumentInfo {
  id: string
  document_number: string
  title: string
  status: string
  created_at: string
  current_department_id: string
  departments: {
    name: string
    color: string
  }
  profiles: {
    full_name: string
  }
}

interface Movement {
  id: string
  from_department_id: string
  to_department_id: string
  moved_by: string
  moved_at: string
  notes: string
  from_department?: {
    name: string
    color: string
  }
  to_department?: {
    name: string
    color: string
  }
  profiles: {
    full_name: string
  }
}

const statusBadges: Record<string, { label: string; color: string }> = {
  pending: { label: "Pendiente", color: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25" },
  in_progress: { label: "En Proceso", color: "bg-primary/10 text-primary border-primary/25" },
  completed: { label: "Completado", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25" },
  cancelled: { label: "Cancelado", color: "bg-destructive/10 text-destructive border-destructive/25" },
}

export default function DocumentTrackingPage() {
  const params = useParams()
  const hash = params.hash as string

  const [document, setDocument] = useState<DocumentInfo | null>(null)
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchTrackingData()
  }, [hash])

  const fetchTrackingData = async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch document by tracking hash
      const { data: docData, error: docError } = await supabase
        .from("documents")
        .select(
          `
          id,
          document_number,
          title,
          status,
          created_at,
          current_department_id,
          departments!documents_current_department_id_fkey (
            name,
            color
          ),
          profiles!documents_created_by_fkey (
            full_name
          )
        `,
        )
        .eq("tracking_hash", hash)
        .single()

      if (docError) {
        setError("Documento no encontrado. Verifica que el código QR sea válido.")
        return
      }

      setDocument(docData as any)

      // Fetch movements for the document
      const { data: movementsData, error: movError } = await supabase
        .from("document_movements")
        .select(
          `
          id,
          from_department_id,
          to_department_id,
          moved_by,
          moved_at,
          notes,
          from_department:departments_document_movements_from_department_id_fkey (
            name,
            color
          ),
          to_department:departments_document_movements_to_department_id_fkey (
            name,
            color
          ),
          profiles (
            full_name
          )
        `,
        )
        .eq("document_id", docData.id)
        .order("moved_at", { ascending: true })

      if (!movError) {
        setMovements(movementsData as any)
      }
    } catch (err) {
      console.error("Error fetching tracking data:", err)
      setError("Error al cargar la información del documento")
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="atlas-verification py-8 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="h-8 w-2/3 bg-muted rounded-lg animate-pulse" />
              <div className="h-4 w-1/3 bg-muted rounded-lg animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="h-14 bg-muted rounded-xl animate-pulse" />
                <div className="h-14 bg-muted rounded-xl animate-pulse" />
                <div className="h-14 bg-muted rounded-xl animate-pulse" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (error || !document) {
    return (
      <div className="atlas-verification py-12 px-4 sm:px-6">
        <div className="max-w-lg mx-auto">
          <Card className="border-destructive/30">
            <CardHeader className="items-center text-center">
              <div className="p-3 rounded-2xl bg-destructive/10 text-destructive mb-2">
                <AlertCircle className="h-6 w-6" />
              </div>
              <CardTitle>Documento no encontrado</CardTitle>
              <CardDescription>
                {error || "El documento solicitado no existe o no está disponible."}
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    )
  }

  const statusBadge = statusBadges[document.status as string] || statusBadges.pending

  return (
    <div className="atlas-verification py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-1.5">
          <h1 className="atlas-heading text-foreground">Seguimiento de Documento</h1>
          <p className="text-muted-foreground">Consulta el estado actual y el historial de movimientos</p>
        </div>

        {/* Document Info */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <CardTitle className="text-xl sm:text-2xl text-foreground">{document.title}</CardTitle>
                <CardDescription className="font-mono">No. {document.document_number}</CardDescription>
              </div>
              <Badge variant="outline" className={statusBadge.color}>{statusBadge.label}</Badge>
            </div>
          </CardHeader>
          <Separator />
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-primary/20 bg-accent/45 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-semibold uppercase tracking-wider">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  <span>Ubicación Actual</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: document.departments.color || "#3b82f6" }}
                  />
                  <p className="text-sm font-semibold text-foreground">{document.departments.name}</p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-semibold uppercase tracking-wider">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Fecha de Creación</span>
                </div>
                <p className="text-sm font-medium text-foreground tabular-nums">
                  {format(new Date(document.created_at), "dd 'de' MMMM 'de' yyyy, HH:mm", { locale: es })}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-semibold uppercase tracking-wider">
                  <User className="h-3.5 w-3.5" />
                  <span>Creado por</span>
                </div>
                <p className="text-sm font-medium text-foreground">{document.profiles.full_name}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Movements Timeline */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              Historial de Movimientos ({movements.length})
            </CardTitle>
            <CardDescription>Todos los movimientos del documento desde su creación</CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="pt-6">
            {movements.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                No hay movimientos registrados para este documento.
              </p>
            ) : (
              <div className="space-y-6">
                {movements.map((movement, index) => (
                  <div key={movement.id} className="relative">
                    {index < movements.length - 1 && (
                      <div className="absolute left-5 top-10 bottom-[-1.5rem] w-px bg-border" />
                    )}

                    <div className="flex gap-4">
                      <div className="relative shrink-0">
                        <div
                          className="h-10 w-10 rounded-full border-4 border-card flex items-center justify-center shadow-sm"
                          style={{
                            backgroundColor: movement.to_department?.color || "#3b82f6",
                          }}
                        >
                          <MapPin className="h-4 w-4 text-white" />
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 pt-1 space-y-1.5">
                        <p className="font-semibold text-sm sm:text-base text-foreground">
                          {movement.from_department?.name} → {movement.to_department?.name}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          Por <span className="font-medium text-foreground">{movement.profiles.full_name}</span> ·{" "}
                          {format(new Date(movement.moved_at), "dd MMM yyyy 'a las' HH:mm", { locale: es })}
                        </p>
                        {movement.notes && (
                          <div className="mt-2 p-3 bg-muted/50 border border-border rounded-xl text-sm text-foreground/90 whitespace-pre-line">
                            <span className="font-semibold">Nota: </span>
                            {movement.notes}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Footer with Login CTA */}
        <Card className="bg-accent/50 border-border">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-foreground">¿Necesitas más información?</p>
              <p className="text-sm text-muted-foreground">
                Inicia sesión para consultar los detalles completos y archivos adjuntos del documento.
              </p>
            </div>
            <Button
              onClick={() => {
                window.location.href = `/auth/login?redirect=/documents/${document.id}`
              }}
              className="shrink-0"
            >
              Iniciar Sesión
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
