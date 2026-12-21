"use client"

import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft,
  Download,
  Edit,
  FileText,
  MoveRight,
  Eye,
  Paperclip,
  CheckCircle,
  BarChart3,
  Calendar,
  Building,
  User,
  History,
  Share2,
  MoreVertical,
  Clock,
  ShieldCheck,
  Loader2
} from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { motion, AnimatePresence } from "framer-motion"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { MovementForm } from "@/components/documents/movement-form"
import { DocumentStickerGenerator } from "@/components/documents/document-sticker-generator"
import { trackDownload } from "@/lib/download-tracker"
import { cn } from "@/lib/utils"

// Helper function to validate UUID
const isValidUUID = (str: string) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  return uuidRegex.test(str)
}

// Status options
const statusOptions = [
  {
    value: "pending",
    label: "Pendiente",
    color: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800",
    icon: Clock
  },
  {
    value: "in_progress",
    label: "En Progreso",
    color: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800",
    icon: MoveRight
  },
  {
    value: "completed",
    label: "Completado",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800",
    icon: CheckCircle
  },
  {
    value: "cancelled",
    label: "Cancelado",
    color: "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800",
    icon: FileText
  },
]

// Animations
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4 }
  }
}

const DepartmentBadge = ({ department, isDestination = false }: { department: any; isDestination?: boolean }) => {
  if (!department) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
        {isDestination ? "Destino desconocido" : "Origen desconocido"}
      </span>
    )
  }

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border",
        isDestination
          ? "bg-primary/10 text-primary border-primary/20"
          : "bg-muted text-foreground border-border"
      )}
    >
      {department.name}
      {isDestination && <MoveRight className="ml-1 h-3 w-3 opacity-70" />}
    </span>
  )
}

export default function DocumentDetailsPage() {
  const { id } = useParams() as { id: string }
  const router = useRouter()
  const { user } = useAuth()
  const { toast } = useToast()

  // State
  const [document, setDocument] = useState<any>(null)
  const [movements, setMovements] = useState<any[]>([])
  const [attachments, setAttachments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Dialogs
  const [movementDialogOpen, setMovementDialogOpen] = useState(false)
  const [statusDialogOpen, setStatusDialogOpen] = useState(false)
  const [downloadStatsOpen, setDownloadStatsOpen] = useState(false)
  const [viewerOpen, setViewerOpen] = useState(false)

  // Loading states
  const [downloadLoading, setDownloadLoading] = useState(false)
  const [statusLoading, setStatusLoading] = useState(false)
  const [statsLoading, setStatsLoading] = useState(false)

  // Form states
  const [newStatus, setNewStatus] = useState("")
  const [statusNotes, setStatusNotes] = useState("")
  const [viewerUrl, setViewerUrl] = useState<string | null>(null)
  const [downloadStats, setDownloadStats] = useState<any[]>([])
  const [canViewAttachments, setCanViewAttachments] = useState(true)

  useEffect(() => {
    if (!id || typeof id !== "string") {
      setError("ID de documento inválido")
      setLoading(false)
      return
    }
    if (!isValidUUID(id)) {
      setError("Formato de ID de documento inválido")
      setLoading(false)
      return
    }
    if (user) {
      fetchDocument()
      fetchMovements()
      fetchAttachments()
    }
  }, [id, user])

  const canUserViewAttachments = (doc: any) => {
    if (user?.role === "admin" || user?.role === "supervisor" || user?.id === doc?.created_by) return true
    if (user?.department_id === doc?.current_department_id) return true
    return false
  }

  const fetchDocument = async () => {
    try {
      let { data, error } = await supabase
        .from("documents")
        .select(`
          *,
          profiles!documents_created_by_fkey (id, full_name, email, company_id, department_id, current_department_id),
          departments!documents_current_department_id_fkey (id, name, color),
          companies!documents_company_id_fkey (id, name, code),
          document_movements!document_movements_document_id_fkey (
            id, from_department_id, to_department_id, created_at
          )
        `)
        .eq("id", id)
        .single()

      if (error) throw error

      if (data) {
        const doc: any = { ...data }
        if (doc.profiles?.company_id && !doc.creator_company) {
          const { data: creatorCompData } = await supabase.from("companies").select("id, name, code").eq("id", doc.profiles.company_id).single()
          doc.creator_company = creatorCompData
        }
        if (doc.profiles?.department_id && !doc.creator_department) {
          const { data: creatorDeptData } = await supabase.from("departments").select("id, name, color").eq("id", doc.profiles.department_id).single()
          doc.creator_department = creatorDeptData
        }

        const hasHistoricalAccess = doc.document_movements?.some(
          (movement: any) => movement.to_department_id === user?.department_id || movement.from_department_id === user?.department_id
        )

        if (
          user?.role !== "admin" &&
          user?.role !== "supervisor" &&
          user?.department_id !== data.current_department_id &&
          user?.id !== data.created_by &&
          !hasHistoricalAccess
        ) {
          setError("No tienes permisos para ver este documento")
          return
        }

        setDocument(data)
        setCanViewAttachments(canUserViewAttachments(data))
      }
    } catch (error: any) {
      console.error("Error fetching document:", error)
      setError("Error al cargar el documento")
    } finally {
      setLoading(false)
    }
  }

  const fetchMovements = async () => {
    try {
      const { data, error } = await supabase
        .from("document_movements")
        .select(`
          *,
          from_departments:from_department_id(id, name, color),
          to_departments:to_department_id(id, name, color),
          profiles!document_movements_moved_by_fkey(id, full_name, email)
        `)
        .eq("document_id", id)
        .order("created_at", { ascending: false })

      if (error) throw error
      setMovements(data || [])
    } catch (error) {
      console.error("Error fetching movements:", error)
    }
  }

  const fetchAttachments = async () => {
    try {
      const { data, error } = await supabase
        .from("document_attachments")
        .select(`*, profiles!document_attachments_uploaded_by_fkey (id, full_name)`)
        .eq("document_id", id)
        .order("created_at", { ascending: false })

      if (error) throw error
      setAttachments(data || [])
    } catch (error) {
      console.error("Error fetching attachments:", error)
    }
  }

  const fetchDownloadStats = async () => {
    try {
      setStatsLoading(true)
      const { data, error } = await supabase
        .from("document_downloads")
        .select(`*, profiles(full_name)`)
        .eq("document_id", id)
        .order("created_at", { ascending: false })

      if (error) throw error
      setDownloadStats(data || [])
    } catch (error: any) {
      toast({ title: "Error", description: "Error al cargar estadísticas.", variant: "destructive" })
    } finally {
      setStatsLoading(false)
    }
  }

  // --- Actions ---

  const handleStatusChange = async () => {
    if (!newStatus || !document) return
    try {
      setStatusLoading(true)
      const { error: updateError } = await supabase
        .from("documents")
        .update({ status: newStatus as "pending" | "in_progress" | "completed" | "cancelled", updated_at: new Date().toISOString() })
        .eq("id", document.id)

      if (updateError) throw updateError

      if (statusNotes.trim() && user?.id) {
        await supabase.from("document_movements").insert({
          document_id: document.id,
          from_department_id: document.current_department_id,
          to_department_id: document.current_department_id,
          moved_by: user.id,
          notes: `Cambio de estado: ${getStatusLabel(document.status)} → ${getStatusLabel(newStatus)}\n\nNotas: ${statusNotes}`,
          created_at: new Date().toISOString(),
        })
      }

      setDocument((prev: any) => ({ ...prev, status: newStatus }))
      fetchDocument()
      fetchMovements()
      toast({ title: "Estado actualizado", description: `El estado cambió a "${getStatusLabel(newStatus)}"` })
      setStatusDialogOpen(false)
      setNewStatus("")
      setStatusNotes("")
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setStatusLoading(false)
    }
  }

  const getStorageDetails = (fileUrl: string) => {
    try {
      const internal = fileUrl.match(/^\/api\/files\/(documents|document_attachments)\/(.+)$/)
      if (internal) return { bucket: internal[1], path: internal[2] }
      if (fileUrl.startsWith("http")) {
        const url = new URL(fileUrl)
        const match = url.pathname.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+)/)
        if (match) {
          return { bucket: match[1], path: match[2] }
        }
      }
      return { bucket: "documents", path: fileUrl }
    } catch (e) {
      return { bucket: "documents", path: fileUrl }
    }
  }

  const viewFile = async (fileUrl: string) => {
    try {
      const { bucket, path } = getStorageDetails(fileUrl)

      const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600)
      if (data?.signedUrl) {
        setViewerUrl(data.signedUrl)
        setViewerOpen(true)
      } else {
        // Fallback: use the public URL directly if signed URL generation fails (e.g. public bucket)
        setViewerUrl(fileUrl)
        setViewerOpen(true)
      }
    } catch (error) {
      // If everything fails, try to show the original URL
      setViewerUrl(fileUrl)
      setViewerOpen(true)
    }
  }

  const downloadFile = async (fileUrl: string, fileName?: string) => {
    try {
      setDownloadLoading(true)
      const { bucket, path } = getStorageDetails(fileUrl)

      const { data, error } = await supabase.storage.from(bucket).download(path)
      if (error) throw error

      if (user) {
        await trackDownload({
          documentId: document.id,
          userId: user.id,
          downloadType: bucket === "documents" ? "main_file" : "attachment",
          fileName: fileName || document.file_name || "documento",
          fileSize: data.size
        })
      }

      const url = URL.createObjectURL(data)
      const a = window.document.createElement("a")
      a.href = url
      a.download = fileName || path.split("/").pop() || "documento"
      window.document.body.appendChild(a)
      a.click()
      URL.revokeObjectURL(url)
      window.document.body.removeChild(a)
    } catch (error: any) {
      console.error("Download error:", error)
      toast({ title: "Error", description: "No se pudo descargar el archivo", variant: "destructive" })

      // Fallback: Open in new tab if download via API fails
      window.open(fileUrl, "_blank")
    } finally {
      setDownloadLoading(false)
    }
  }

  // --- Helpers ---

  const getStatusLabel = (status: string) => statusOptions.find(o => o.value === status)?.label || status

  const getStatusBadge = (status: string) => {
    const option = statusOptions.find(o => o.value === status)
    if (!option) return <Badge variant="outline">{status}</Badge>
    const Icon = option.icon
    return (
      <Badge variant="outline" className={cn("pl-2 pr-3 py-1 gap-1.5 border", option.color)}>
        <Icon className="h-3.5 w-3.5" />
        {option.label}
      </Badge>
    )
  }

  const canChangeStatus = () => {
    if (user?.role === "admin" || user?.role === "supervisor") return user?.department_id === document?.current_department_id
    return user?.id === document?.created_by && user?.department_id === document?.current_department_id
  }

  const canEdit = () => {
    if (user?.department_id !== document?.current_department_id) return false
    if (user?.role === "admin" || user?.role === "supervisor") return true
    return user?.id === document?.created_by
  }

  const canMove = () => {
    if (user?.department_id !== document?.current_department_id) return false
    return true
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
        <div className="atlas-editor">
          <div className="space-y-6">
            <Skeleton className="h-48 rounded-2xl" />
            <Skeleton className="h-56 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
          <div className="space-y-5">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-44 rounded-2xl" />
          </div>
        </div>
      </div>
    )
  }

  if (error || !document) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center space-y-4">
            <div className="w-14 h-14 bg-destructive/10 text-destructive rounded-2xl flex items-center justify-center mx-auto">
              <FileText className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold text-foreground">{error || "Documento no encontrado"}</h1>
            <p className="text-sm text-muted-foreground">
              {error === "No tienes permisos para ver este documento"
                ? "Este documento pertenece a un área restringida para tu usuario."
                : "El documento que buscas no existe o ha sido eliminado."}
            </p>
            <Button asChild className="w-full mt-2">
              <Link href="/documents">Volver a Documentos</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 max-w-6xl mx-auto space-y-6"
    >
      {/* Unified Header */}
      <motion.div variants={itemVariants} className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <Button variant="outline" size="icon" asChild className="shrink-0 mt-0.5" aria-label="Volver a documentos">
            <Link href="/documents">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="atlas-heading text-foreground">{document.title}</h1>
              {getStatusBadge(document.status)}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-muted-foreground">
              <span className="font-mono bg-muted px-2 py-0.5 rounded-md border border-border text-foreground">
                #{document.document_number}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {format(new Date(document.created_at), "PPP", { locale: es })}
              </span>
              {document.departments?.name && (
                <span className="inline-flex items-center gap-1">
                  <Building className="h-3.5 w-3.5" />
                  {document.departments.name}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Mobile Actions Dropdown */}
          <div className="sm:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Más acciones">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canMove() && (
                  <DropdownMenuItem onClick={() => setMovementDialogOpen(true)}>
                    <MoveRight className="h-4 w-4 mr-2" /> Mover
                  </DropdownMenuItem>
                )}
                {canChangeStatus() && (
                  <DropdownMenuItem onClick={() => setStatusDialogOpen(true)}>
                    <CheckCircle className="h-4 w-4 mr-2" /> Cambiar Estado
                  </DropdownMenuItem>
                )}
                {canEdit() && (
                  <DropdownMenuItem onClick={() => router.push(`/documents/edit/${document.id}`)}>
                    <Edit className="h-4 w-4 mr-2" /> Editar
                  </DropdownMenuItem>
                )}
                {user?.role === "admin" && (
                  <DropdownMenuItem onClick={() => { fetchDownloadStats(); setDownloadStatsOpen(true) }}>
                    <BarChart3 className="h-4 w-4 mr-2" /> Estadísticas
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Desktop Actions */}
          <div className="hidden sm:flex flex-wrap items-center gap-2">
            {user?.role === "admin" && (
              <Button variant="outline" onClick={() => { fetchDownloadStats(); setDownloadStatsOpen(true) }}>
                <BarChart3 className="h-4 w-4 mr-2" /> Estadísticas
              </Button>
            )}
            {canEdit() && (
              <Button variant="outline" asChild>
                <Link href={`/documents/edit/${document.id}`}>
                  <Edit className="h-4 w-4 mr-2" /> Editar
                </Link>
              </Button>
            )}
            {canChangeStatus() && (
              <Button variant="outline" onClick={() => setStatusDialogOpen(true)}>
                Cambiar Estado
              </Button>
            )}
            {canMove() && (
              <Button onClick={() => setMovementDialogOpen(true)}>
                <MoveRight className="h-4 w-4 mr-2" /> Mover
              </Button>
            )}
          </div>
        </div>
      </motion.div>

      {/* Read-only Alert */}
      <AnimatePresence>
        {!canEdit() && !canMove() && user?.role !== "admin" && (
          <motion.div
            variants={itemVariants}
            className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-4 flex gap-3"
          >
            <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-foreground text-sm">Modo Solo Lectura</h4>
              <p className="text-sm text-muted-foreground mt-0.5">
                Este documento no se encuentra en tu departamento actual. Tienes acceso de lectura pero no puedes editarlo ni moverlo.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Costa 2-column Editor Layout (Primary Left, Utilities Right) */}
      <div className="atlas-editor">
        <motion.div variants={itemVariants} className="space-y-6">
          {/* Details Card (Top) */}
          <Card>
            <CardHeader>
              <CardTitle>Detalles del Documento</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="space-y-1">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Departamento Actual
                  </dt>
                  <dd className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <Building className="h-4 w-4 text-primary shrink-0" />
                    <span className="truncate">{document.departments?.name || "Sin asignar"}</span>
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Creado Por
                  </dt>
                  <dd className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <User className="h-4 w-4 text-primary shrink-0" />
                    <span className="truncate">{document.profiles?.full_name || "—"}</span>
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Empresa Origen
                  </dt>
                  <dd className="text-sm font-medium text-foreground truncate">
                    {document.creator_company?.name || document.companies?.name || "—"}
                  </dd>
                </div>
              </dl>

              {document.description && (
                <div className="space-y-1.5 pt-2 border-t border-border">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Descripción
                  </Label>
                  <p className="text-sm leading-relaxed text-foreground/90 bg-muted/50 border border-border rounded-xl p-3.5">
                    {document.description}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Unified Files Card */}
          {(document.file_url || attachments.length > 0) && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  Archivos del Documento
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {document.file_url && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Archivo Principal
                    </p>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 p-4 rounded-xl bg-accent/45 border border-primary/20">
                      <div className="h-11 w-11 shrink-0 rounded-xl bg-card border border-border flex items-center justify-center text-primary">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-foreground truncate">
                          {document.file_name || "Documento Principal"}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Subido por {document.profiles?.full_name || "Sistema"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="outline" size="sm" onClick={() => viewFile(document.file_url)}>
                          <Eye className="h-4 w-4 mr-1.5" /> Ver
                        </Button>
                        <Button variant="default" size="sm" onClick={() => downloadFile(document.file_url)} disabled={downloadLoading}>
                          {downloadLoading ? (
                            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4 mr-1.5" />
                          )}
                          Descargar
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {attachments.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-border">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Paperclip className="h-3.5 w-3.5" />
                      Archivos Adjuntos ({attachments.length})
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center gap-3 p-3 rounded-xl bg-muted/40 border border-border hover:border-primary/40 transition-colors"
                        >
                          <div className="h-9 w-9 shrink-0 rounded-lg bg-card border border-border flex items-center justify-center text-muted-foreground">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm text-foreground truncate" title={att.file_name}>
                              {att.file_name}
                            </p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {(att.file_size / 1024 / 1024).toFixed(2)} MB
                            </p>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-accent"
                              onClick={() => viewFile(att.file_url)}
                              aria-label={`Ver ${att.file_name}`}
                              title="Ver archivo"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={downloadLoading}
                              className="h-8 w-8 text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10"
                              onClick={() => downloadFile(att.file_url, att.file_name)}
                              aria-label={`Descargar ${att.file_name}`}
                              title="Descargar archivo"
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Timeline */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5 text-primary" />
                Historial de Movimientos
              </CardTitle>
            </CardHeader>
            <CardContent>
              {movements.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/30 p-8 text-center">
                  <History className="h-8 w-8 text-muted-foreground/50 mx-auto mb-2" />
                  <p className="text-sm font-medium text-foreground">Sin movimientos registrados</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Cuando el documento sea derivado a otro departamento aparecerá aquí.
                  </p>
                </div>
              ) : (
                <div className="relative pl-5 border-l border-border space-y-6 ml-2">
                  {movements.map((movement, index) => {
                    const movAttachments = attachments.filter((att) => att.movement_id === movement.id)
                    return (
                      <div key={movement.id} className="relative">
                        <div
                          className={cn(
                            "absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card",
                            index === 0 ? "bg-primary ring-4 ring-primary/15" : "bg-muted-foreground/40"
                          )}
                        />

                        <div className="bg-muted/40 rounded-xl p-4 border border-border space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <DepartmentBadge department={movement.from_departments} />
                              <MoveRight className="h-4 w-4 text-muted-foreground" />
                              <DepartmentBadge department={movement.to_departments} isDestination />
                            </div>
                            <span className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                              {format(new Date(movement.created_at), "dd MMM yyyy, HH:mm", { locale: es })}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <User className="h-3.5 w-3.5" />
                            <span>{movement.profiles?.full_name || "Sistema"}</span>
                          </div>

                          {movement.notes && (
                            <div className="text-sm bg-card p-3 rounded-lg border border-border text-foreground/90 whitespace-pre-line">
                              {movement.notes}
                            </div>
                          )}

                          {movAttachments.length > 0 && (
                            <div className="pt-1 space-y-2">
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                                <Paperclip className="h-3 w-3" /> Adjuntos
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {movAttachments.map((att) => (
                                  <div
                                    key={att.id}
                                    className="flex items-center gap-2 p-2 bg-card rounded-lg border border-border hover:border-primary/40 transition-colors"
                                  >
                                    <div className="p-1.5 bg-muted rounded text-muted-foreground shrink-0">
                                      <FileText className="h-3.5 w-3.5" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-xs font-medium text-foreground truncate" title={att.file_name}>
                                        {att.file_name}
                                      </p>
                                      <p className="text-[11px] text-muted-foreground tabular-nums">
                                        {(att.file_size / 1024 / 1024).toFixed(2)} MB
                                      </p>
                                    </div>
                                    <div className="flex shrink-0">
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-accent"
                                        onClick={() => viewFile(att.file_url)}
                                        aria-label={`Ver ${att.file_name}`}
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10"
                                        onClick={() => downloadFile(att.file_url, att.file_name)}
                                        aria-label={`Descargar ${att.file_name}`}
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Right Sticky Utilities Rail */}
        <motion.aside variants={itemVariants} className="space-y-5 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Acceso Público (QR)</CardTitle>
              <CardDescription>Escanea para consultar la ficha pública del documento.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center pt-0">
              {document.qr_code ? (
                <div className="bg-white p-2.5 rounded-xl border border-border shadow-sm">
                  <img src={document.qr_code} alt="QR Code" className="w-36 h-36 object-contain" />
                </div>
              ) : (
                <div className="w-36 h-36 bg-muted border border-border rounded-xl flex items-center justify-center text-muted-foreground text-xs">
                  Sin QR generado
                </div>
              )}
            </CardContent>
          </Card>

          {document.profiles?.full_name && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Etiquetas</CardTitle>
                <CardDescription>Genera rótulos imprimibles para archivo físico.</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <DocumentStickerGenerator
                  documentId={document.id}
                  documentNumber={document.document_number}
                  createdAt={document.created_at}
                  creatorName={document.profiles.full_name}
                  trackingHash={document.tracking_hash || ""}
                  companyName={document.companies?.name}
                  departmentName={document.creator_department?.name}
                />
              </CardContent>
            </Card>
          )}
        </motion.aside>
      </div>

      {/* Dialogs */}
      <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
        <DialogContent className="atlas-dialog sm:max-w-md">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle>Cambiar Estado</DialogTitle>
            <DialogDescription>Actualiza el estado de seguimiento de este documento.</DialogDescription>
          </DialogHeader>
          <div className="atlas-dialog-body space-y-5">
            <div className="space-y-2">
              <Label>Nuevo Estado</Label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Seleccionar..." />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <div className="flex items-center gap-2">
                        <opt.icon className="h-4 w-4" />
                        {opt.label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Notas (Opcional)</Label>
              <Textarea
                value={statusNotes}
                onChange={(e) => setStatusNotes(e.target.value)}
                placeholder="Justificación o detalles adicionales..."
                className="resize-none min-h-[100px]"
              />
            </div>
          </div>
          <div className="atlas-dialog-footer flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button variant="outline" onClick={() => setStatusDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleStatusChange} disabled={statusLoading || !newStatus}>
              {statusLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Actualizando...
                </>
              ) : (
                "Confirmar Cambio"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={movementDialogOpen} onOpenChange={setMovementDialogOpen}>
        <DialogContent className="atlas-dialog max-w-2xl">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle className="flex items-center gap-2">
              <MoveRight className="h-5 w-5 text-primary" />
              Mover Documento
            </DialogTitle>
            <DialogDescription>Transfiere este documento a otro departamento.</DialogDescription>
          </DialogHeader>
          <div className="atlas-dialog-body">
            <MovementForm
              documentId={document.id}
              currentDepartmentId={document.current_department_id || document.departments?.id}
              onComplete={() => {
                setMovementDialogOpen(false)
                fetchDocument()
                fetchMovements()
              }}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* File Viewer Dialog */}
      <Dialog open={viewerOpen} onOpenChange={setViewerOpen}>
        <DialogContent className="atlas-dialog max-w-5xl h-[85dvh]">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle>Vista Previa de Archivo</DialogTitle>
            <DialogDescription>Visor de documentos para archivos adjuntos y principales.</DialogDescription>
          </DialogHeader>
          <div className="flex-1 min-h-0 bg-muted/40 p-4">
            {viewerUrl && <iframe src={viewerUrl} className="w-full h-full rounded-xl border border-border bg-white" title="Preview" />}
          </div>
        </DialogContent>
      </Dialog>

      {/* Download Stats Dialog */}
      <Dialog open={downloadStatsOpen} onOpenChange={setDownloadStatsOpen}>
        <DialogContent className="atlas-dialog max-w-3xl">
          <DialogHeader className="atlas-dialog-header">
            <DialogTitle>Estadísticas de Descarga</DialogTitle>
            <DialogDescription>Historial de accesos y descargas de este documento.</DialogDescription>
          </DialogHeader>
          <div className="atlas-dialog-body">
            {statsLoading ? (
              <div className="p-8 flex justify-center">
                <Loader2 className="h-7 w-7 animate-spin text-primary" />
              </div>
            ) : downloadStats.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground bg-muted/40 border border-dashed border-border rounded-xl">
                No hay descargas registradas
              </div>
            ) : (
              <div className="atlas-table overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Usuario</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Tipo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {downloadStats.map((stat) => (
                      <TableRow key={stat.id}>
                        <TableCell className="font-medium">{stat.profiles?.full_name || "Anónimo"}</TableCell>
                        <TableCell className="tabular-nums text-muted-foreground">
                          {format(new Date(stat.created_at), "dd MMM yyyy, HH:mm", { locale: es })}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{stat.download_type || "Archivo Principal"}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
          <div className="atlas-dialog-footer flex justify-end">
            <Button variant="outline" onClick={() => setDownloadStatsOpen(false)}>Cerrar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}
