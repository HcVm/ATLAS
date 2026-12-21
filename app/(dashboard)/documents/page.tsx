"use client"

import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"
import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect } from "react"
import { readActivity } from "@/lib/activity-reads"
import { usePersistedState } from "@/hooks/use-persisted-state"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  Plus,
  Search,
  Eye,
  Edit,
  Trash2,
  FileText,
  MoreHorizontal,
  Loader2,
  RefreshCw,
  LayoutGrid,
  List,
  Clock,
  CheckCircle2,
  AlertCircle,
  File,

  ArrowUpDown,
  X,
  ChevronDown,
  Filter
} from "lucide-react"
import { format, differenceInDays, subDays } from "date-fns"
import { es } from "date-fns/locale"
import { motion, AnimatePresence } from "framer-motion"
import { DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Skeleton } from "@/components/ui/skeleton"
import { DatePickerImproved } from "@/components/ui/date-picker-improved"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { toast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

// Función para determinar el estado del semáforo
const getTrafficLightStatus = (createdAt: string, status: string, lastMovementDate?: string) => {
  if (status === "completed" || status === "cancelled") {
    return null
  }

  const referenceDate = lastMovementDate || createdAt
  const daysPassed = differenceInDays(new Date(), new Date(referenceDate))

  if (daysPassed >= 3) {
    return {
      color: "bg-red-500",
      textColor: "text-red-700 dark:text-red-300",
      bgColor: "bg-red-50 dark:bg-red-900/20",
      borderColor: "border-red-200 dark:border-red-800",
      message: "¡URGENTE! Sin respuesta +3 días",
      icon: "🔴",
    }
  } else if (daysPassed >= 1) {
    return {
      color: "bg-yellow-500",
      textColor: "text-yellow-700 dark:text-yellow-300",
      bgColor: "bg-yellow-50 dark:bg-yellow-900/20",
      borderColor: "border-yellow-200 dark:border-yellow-800",
      message: "Pendiente de respuesta",
      icon: "🟡",
    }
  } else {
    return {
      color: "bg-green-500",
      textColor: "text-green-700 dark:text-green-300",
      bgColor: "bg-green-50 dark:bg-green-900/20",
      borderColor: "border-green-200 dark:border-green-800",
      message: lastMovementDate ? "Recién movido" : "Recién creado",
      icon: "🟢",
    }
  }
}

type DocumentPage = {
  rows: any[]
  total: number
  page: number
  stats: { total: number; pending: number; completed: number; urgent: number }
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 }
}

export default function DocumentsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()

  // Data States
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([])
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ key: string; revision: number; data: DocumentPage | null }>()
  const [search, setSearch] = useState("")

  // Filter States
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all")
  const [selectedStatus, setSelectedStatus] = useState<string>("all")
  const [dateRange, setDateRange] = useState<DateRange | undefined>()
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString())

  const company = (user?.role === "admin" ? selectedCompany?.id : user?.company_id) ?? null
  const userId = user?.id

  // View & Sort States (persistidas por usuario y empresa)
  const [persistedViewMode, setViewMode] = usePersistedState<"list" | "grid">("documents.viewMode", "list", userId, company)
  const [persistedSortBy, setSortBy] = usePersistedState<"date_desc" | "date_asc" | "title_asc" | "title_desc">("documents.sortBy", "date_desc", userId, company)
  const viewMode = persistedViewMode === "grid" ? "grid" : "list"
  const sortBy = ["date_desc", "date_asc", "title_asc", "title_desc"].includes(persistedSortBy) ? persistedSortBy : "date_desc"

  // Pagination State
  const [cursor, setCursor] = useState({ scope: "", page: 1 })
  const itemsPerPage = viewMode === "grid" ? 9 : 10

  // Action States
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean
    document: any | null
    isDeleting: boolean
  }>({
    open: false,
    document: null,
    isDeleting: false,
  })
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchTerm), 300)
    return () => clearTimeout(timer)
  }, [searchTerm])

  useEffect(() => {
    setDepartments([])
    setSelectedDepartment("all")
    if (!userId) return
    const controller = new AbortController()
    let query = supabase.from("departments").select("id,name").order("name")
    if (company) query = query.eq("company_id", company)
    query.abortSignal(controller.signal).then(({ data }) => {
      if (!controller.signal.aborted) setDepartments(data ?? [])
    })
    return () => controller.abort()
  }, [userId, company])

  const filters = JSON.stringify({
    search, department: selectedDepartment, status: selectedStatus, sort: sortBy,
    start: dateRange?.from && format(dateRange.from, "yyyy-MM-dd"),
    end: dateRange?.from && format(dateRange.to ?? dateRange.from, "yyyy-MM-dd"),
  })
  const scope = JSON.stringify([userId, user?.role, user?.department_id, company, selectedYear, filters, itemsPerPage])
  const page = scope === cursor.scope ? cursor.page : 1
  const key = JSON.stringify([scope, page])
  const setCurrentPage = (next: number) => setCursor({ scope, page: next })
  useEffect(() => setCursor({ scope, page: 1 }), [scope])
  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    readActivity<DocumentPage>("atlas_documents_page", {
      p_company: company, p_year: Number(selectedYear), p_size: itemsPerPage, p_page: page,
      p_filter: { ...JSON.parse(filters), urgentBefore: format(subDays(new Date(), 3), "yyyy-MM-dd'T'HH:mm:ss.SSS") },
    }, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key, revision, data })
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, revision, data: null })
    })
    return () => controller.abort()
  }, [key, revision, company, userId, selectedYear, itemsPerPage, page, filters])
  const current = result?.key === key ? result : undefined
  const loading = !current
  const refreshing = !!current && current.revision !== revision
  const error = current?.data === null ? "No se pudieron cargar los documentos. Vuelve a actualizar." : null
  const stats = current?.data?.stats ?? { total: 0, pending: 0, completed: 0, urgent: 0 }
  const paginatedDocuments = current?.data?.rows ?? []
  const totalPages = Math.ceil((current?.data?.total ?? 0) / itemsPerPage)
  const currentPage = current?.data?.page ?? 1
  const firstPage = Math.max(1, Math.min(currentPage - 2, totalPages - 4))
  const visiblePages = Array.from({ length: Math.min(5, totalPages) }, (_, i) => firstPage + i)
  const refresh = () => setRevision(n => n + 1)

  const handleDeleteConfirm = async () => {
    if (!deleteDialog.document) return
    try {
      setDeleteDialog((prev) => ({ ...prev, isDeleting: true }))
      const { error } = await supabase.from("documents").delete().eq("id", deleteDialog.document.id)
      if (error) throw error

      refresh()
      toast({ title: "Documento eliminado", description: "El documento ha sido eliminado correctamente." })
      setDeleteDialog({ open: false, document: null, isDeleting: false })
    } catch (error: any) {
      toast({ title: "Error al eliminar", description: error.message || "No se pudo eliminar.", variant: "destructive" })
      setDeleteDialog((prev) => ({ ...prev, isDeleting: false }))
    }
  }

  // Helper for rendering badges (same as before)
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800">Pendiente</Badge>
      case "in_progress":
        return <Badge variant="outline" className="bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800">En Progreso</Badge>
      case "completed":
        return <Badge variant="outline" className="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800">Completado</Badge>
      case "cancelled":
        return <Badge variant="outline" className="bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800">Cancelado</Badge>
      default:
        return <Badge variant="outline" className="bg-muted text-slate-700 dark:text-slate-300 border-border">{status}</Badge>
    }
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 space-y-6"
    >
      {/* Header */}
      <motion.div variants={itemVariants}>
        <ClarityPageHeader
          eyebrow={`Gestión documental · ${selectedYear}`}
          title="Documentos"
          description="Seguimiento y control de expedientes y archivos"
          actions={
            <>
              <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing} className="h-9">
                <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", refreshing && "animate-spin")} />
                Actualizar
              </Button>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="h-9 w-[100px] rounded-lg bg-card">
                  <SelectValue placeholder="Año" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2025">2025</SelectItem>
                  <SelectItem value="2026">2026</SelectItem>
                </SelectContent>
              </Select>
              <Button asChild size="sm" className="h-9 px-4">
                <Link href="/documents/new">
                  <Plus className="h-4 w-4 mr-1.5" />
                  Nuevo documento
                </Link>
              </Button>
            </>
          }
        />
      </motion.div>

      {/* Stats Cards - Clickable */}
      <Workbench title="Filtrar por estado" summary={
        <motion.div variants={itemVariants} className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { label: "Total", value: loading ? "—" : stats.total, tone: "neutral" as const, filter: "all", note: "Todos los documentos" },
            { label: "Pendientes", value: loading ? "—" : stats.pending, tone: "coral" as const, filter: "pending", note: "En espera de atención" },
            { label: "Completados", value: loading ? "—" : stats.completed, tone: "emerald" as const, filter: "completed", note: "Cerrados en el año" },
            { label: "Urgentes", value: loading ? "—" : stats.urgent, tone: "red" as const, filter: "urgent", note: "Más de 3 días pendientes" },
          ].map((stat) => (
            <ClarityFilterCard
              key={stat.filter}
              label={stat.label}
              value={stat.value}
              note={stat.note}
              tone={stat.tone}
              active={selectedStatus === stat.filter}
              onClick={() => setSelectedStatus(stat.filter)}
            />
          ))}
        </motion.div>
      }>
        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              <Alert variant="destructive" className="rounded-xl"><AlertDescription>{error}</AlertDescription></Alert>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inline Toolbar */}
        <motion.div variants={itemVariants} className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar documento por título o número..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 bg-card"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DatePickerImproved
              date={dateRange?.from}
              setDate={(date) => setDateRange((prev) => ({ from: date, to: prev?.to }))}
              placeholder="Desde"
              className="w-[132px]"
            />
            <DatePickerImproved
              date={dateRange?.to}
              setDate={(date) => setDateRange((prev) => ({ from: prev?.from, to: date }))}
              placeholder="Hasta"
              className="w-[132px]"
            />
            {user?.role === "admin" && (
              <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                <SelectTrigger className="w-[170px] bg-card">
                  <SelectValue placeholder="Departamento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {departments.map((dept) => <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
              <SelectTrigger className="w-[155px] bg-card">
                <SelectValue placeholder="Ordenar por" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date_desc">Más recientes</SelectItem>
                <SelectItem value="date_asc">Más antiguos</SelectItem>
                <SelectItem value="title_asc">Título A-Z</SelectItem>
                <SelectItem value="title_desc">Título Z-A</SelectItem>
              </SelectContent>
            </Select>
            <div className="inline-flex items-center rounded-xl border border-border bg-card p-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setViewMode("list")}
                className={cn("h-8 w-8 rounded-lg", viewMode === "list" && "bg-muted text-foreground")}
              >
                <List className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setViewMode("grid")}
                className={cn("h-8 w-8 rounded-lg", viewMode === "grid" && "bg-muted text-foreground")}
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
            </div>
            {(searchTerm || selectedStatus !== "all" || selectedDepartment !== "all" || dateRange) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchTerm("")
                  setSelectedStatus("all")
                  setSelectedDepartment("all")
                  setDateRange(undefined)
                }}
                className="h-9 text-muted-foreground hover:text-foreground"
              >
                <X className="mr-1 h-4 w-4" />
                Limpiar
              </Button>
            )}
          </div>
        </motion.div>

        {/* Content Area */}
        <motion.div variants={itemVariants}>
          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-5 py-4">
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-[260px]" />
                    <Skeleton className="h-3.5 w-[180px]" />
                  </div>
                  <Skeleton className="h-6 w-24 rounded-full" />
                </div>
              ))}
            </div>
          ) : paginatedDocuments.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-20 px-4 text-center">
              <FileText className="mb-3 h-8 w-8 text-muted-foreground/60" />
              <h3 className="text-base font-semibold text-foreground">No se encontraron documentos</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Intenta ajustar los filtros de búsqueda o cambia el año seleccionado.
              </p>
            </div>
          ) : viewMode === "list" ? (
            <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
              <AnimatePresence>
                {paginatedDocuments.map((document) => {
                  const tl = getTrafficLightStatus(document.created_at, document.status, document.arrived)
                  const dotColor =
                    document.status === "completed"
                      ? "bg-emerald-500"
                      : document.status === "pending"
                        ? "bg-[#F49050]"
                        : document.status === "cancelled"
                          ? "bg-red-500"
                          : "bg-zinc-400"
                  const statusLabel =
                    document.status === "pending"
                      ? "Pendiente"
                      : document.status === "in_progress"
                        ? "En progreso"
                        : document.status === "completed"
                          ? "Completado"
                          : document.status === "cancelled"
                            ? "Cancelado"
                            : document.status
                  return (
                    <div
                      key={document.id}
                      className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/documents/${document.id}`}
                            className="truncate text-sm font-semibold text-foreground hover:underline"
                          >
                            {document.title || "Sin título"}
                          </Link>
                          {document.created_by === user?.id && (
                            <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                              Mío
                            </span>
                          )}
                          {tl && user?.department_id === document.current_department_id && (
                            <span title={tl.message} className="text-xs">{tl.icon}</span>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          <span className="font-mono">{document.document_number || "S/N"}</span>
                          {" · "}
                          {document.departments?.name || "Sin asignar"}
                          {document.profiles?.full_name ? ` · ${document.profiles.full_name.split(" ")[0]}` : ""}
                          {" · "}
                          {format(new Date(document.created_at), "dd MMM yyyy", { locale: es })}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/85">
                          <span className={cn("h-2 w-2 rounded-full", dotColor)} />
                          {statusLabel}
                        </span>
                        {document.profiles?.departments?.name && (
                          <span className="hidden rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground xl:inline-flex">
                            Origen: {document.profiles.departments.name}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1.5 sm:shrink-0">
                        <Button variant="outline" size="sm" asChild className="h-8 rounded-lg px-3 text-xs">
                          <Link href={`/documents/${document.id}`}>Ver</Link>
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="rounded-xl">
                            <DropdownMenuItem onClick={() => router.push(`/documents/${document.id}`)}>
                              <Eye className="h-4 w-4 mr-2" /> Ver detalles
                            </DropdownMenuItem>
                            {(user?.role === "admin" || (document.created_by === user?.id && document.current_department_id === user?.department_id)) && (
                              <DropdownMenuItem onClick={() => router.push(`/documents/edit/${document.id}`)}>
                                <Edit className="h-4 w-4 mr-2" /> Editar
                              </DropdownMenuItem>
                            )}
                            {user?.role === "admin" && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setDeleteDialog({ open: true, document, isDeleting: false })} className="text-red-600">
                                  <Trash2 className="h-4 w-4 mr-2" /> Eliminar
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  )
                })}
              </AnimatePresence>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <AnimatePresence>
                {paginatedDocuments.map((document) => (
                  <Card key={document.id} className="flex h-full flex-col border-border bg-card transition-colors hover:border-foreground/30">
                    <CardHeader className="p-5 pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {document.document_number || "S/N"}
                            </span>
                            {(() => {
                              const tl = getTrafficLightStatus(document.created_at, document.status, document.arrived)
                              return tl && user?.department_id === document.current_department_id ? <span title={tl.message}>{tl.icon}</span> : null
                            })()}
                          </div>
                          <Link href={`/documents/${document.id}`} className="line-clamp-2 text-sm font-semibold text-foreground hover:underline">
                            {document.title || "Sin título"}
                          </Link>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 -mr-2 text-muted-foreground">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="rounded-xl">
                            <DropdownMenuItem onClick={() => router.push(`/documents/${document.id}`)}><Eye className="h-4 w-4 mr-2" /> Ver</DropdownMenuItem>
                            {(user?.role === "admin" || (document.created_by === user?.id && document.current_department_id === user?.department_id)) && (
                              <DropdownMenuItem onClick={() => router.push(`/documents/edit/${document.id}`)}><Edit className="h-4 w-4 mr-2" /> Editar</DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </CardHeader>
                    <CardContent className="flex-1 p-5 pt-0">
                      <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">
                        {document.description || "Sin descripción"}
                      </p>
                      <div className="flex flex-wrap gap-2">{getStatusBadge(document.status)}</div>
                    </CardContent>
                    <CardFooter className="mt-auto flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
                      <span>{format(new Date(document.created_at), "dd MMM yyyy", { locale: es })}</span>
                      <span className="truncate max-w-[140px]">{document.profiles?.full_name?.split(" ")[0] || "—"}</span>
                    </CardFooter>
                  </Card>
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="pt-4">
              <Pagination>
                <PaginationContent className="flex-wrap justify-center">
                  <PaginationItem>
                    <PaginationPrevious
                      onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                      className={cn("cursor-pointer", currentPage === 1 && "pointer-events-none opacity-50")}
                    />
                  </PaginationItem>

                  {firstPage > 1 && <PaginationItem>
                    <PaginationLink className="cursor-pointer" onClick={() => setCurrentPage(1)}>1</PaginationLink>
                  </PaginationItem>}
                  {firstPage > 2 && <PaginationItem><PaginationEllipsis /></PaginationItem>}
                  {visiblePages.map((page) => (
                    <PaginationItem key={page}>
                      <PaginationLink
                        onClick={() => setCurrentPage(page)}
                        isActive={currentPage === page}
                        className="cursor-pointer"
                      >
                        {page}
                      </PaginationLink>
                    </PaginationItem>
                  ))}

                  {firstPage + 5 < totalPages && <PaginationItem><PaginationEllipsis /></PaginationItem>}
                  {firstPage + 4 < totalPages && <PaginationItem>
                    <PaginationLink className="cursor-pointer" onClick={() => setCurrentPage(totalPages)}>{totalPages}</PaginationLink>
                  </PaginationItem>}
                  <PaginationItem>
                    <PaginationNext
                      onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                      className={cn("cursor-pointer", currentPage === totalPages && "pointer-events-none opacity-50")}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </motion.div>
      </Workbench>

      <DeleteConfirmationDialog
        open={deleteDialog.open}
        onOpenChange={(open) => setDeleteDialog((prev) => ({ ...prev, open }))}
        onConfirm={handleDeleteConfirm}
        title="Eliminar Documento"
        description="¿Estás seguro? Esta acción no se puede deshacer."
        itemName={deleteDialog.document?.title}
        isDeleting={deleteDialog.isDeleting}
      />
    </motion.div>
  )
}
