"use client"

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
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-3 text-foreground atlas-heading">
            <FileText className="h-8 w-8 text-indigo-500" />
            Documentos
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">
            Gestión y seguimiento de documentos
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={refresh} disabled={refreshing} className="rounded-xl">
            <RefreshCw className={cn("h-4 w-4 mr-2", refreshing && "animate-spin")} />
            Actualizar
          </Button>
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="w-[100px] rounded-xl bg-card shadow-sm">
              <SelectValue placeholder="Año" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="2025">2025</SelectItem>
              <SelectItem value="2026">2026</SelectItem>
            </SelectContent>
          </Select>
          <Button asChild className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/10 rounded-xl">
            <Link href="/documents/new">
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Documento
            </Link>
          </Button>
        </div>
      </motion.div>

      {/* Stats Cards - Clickable */}
      <Workbench title="Filtrar por estado" summary={
        <motion.div variants={itemVariants} className="atlas-metrics">
            {[
              { label: "Total", value: stats.total, icon: File, color: "blue", filter: "all" },
              { label: "Pendientes", value: stats.pending, icon: Clock, color: "amber", filter: "pending" },
              { label: "Completados", value: stats.completed, icon: CheckCircle2, color: "emerald", filter: "completed" },
              { label: "Urgentes", value: stats.urgent, icon: AlertCircle, color: "red", filter: "urgent", isUrgent: true }
            ].map((stat, i) => (
              <Button
                key={stat.filter}
                variant="outline"
                aria-pressed={selectedStatus === stat.filter}
                onClick={() => setSelectedStatus(stat.filter)}
                className={cn(
                  "h-auto justify-start whitespace-normal rounded-2xl bg-card p-0 text-left",
                  stat.isUrgent && stat.value > 0 && "border-destructive/50",
                  selectedStatus === stat.filter && "border-primary bg-accent ring-1 ring-primary"
                )}
              >
                <span className="flex items-center gap-3 p-3 sm:p-4">
                  <span className={cn("hidden rounded-xl p-2 lg:block", `bg-${stat.color}-50 dark:bg-${stat.color}-900/20 text-${stat.color}-600`)}>
                    <stat.icon className="h-6 w-6" />
                  </span>
                  <span>
                    <span className="block text-sm text-muted-foreground font-medium">{stat.label}</span>
                    <span className={cn("block text-2xl font-bold", stat.isUrgent && stat.value > 0 ? "text-red-600" : "text-slate-800 dark:text-white")}>
                      {loading ? "-" : stat.value}
                    </span>
                  </span>
                </span>
              </Button>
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

        {/* Advanced Toolbar */}
        <motion.div variants={itemVariants}>
          <Card className="bg-card rounded-2xl overflow-hidden">
            <CardContent className="p-4 sm:p-6 bg-muted space-y-4">
              {/* Top Row: Search & View Toggle */}
              <div className="flex flex-col md:flex-row gap-4 justify-between">
                <div className="relative flex-1 group">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 h-4 w-4" />
                  <Input
                    placeholder="Buscar documento..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 h-11 rounded-xl bg-card border-border"
                  />
                </div>

                <div className="flex gap-2">
                  {/* Sort Dropdown */}
                  <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                    <SelectTrigger className="w-[180px] h-11 rounded-xl bg-card">
                      <SelectValue placeholder="Ordenar por" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="date_desc">Más recientes</SelectItem>
                      <SelectItem value="date_asc">Más antiguos</SelectItem>
                      <SelectItem value="title_asc">Título A-Z</SelectItem>
                      <SelectItem value="title_desc">Título Z-A</SelectItem>
                    </SelectContent>
                  </Select>

                  <div className="bg-muted p-1 rounded-xl flex items-center gap-1">
                    <Button variant="ghost" size="icon" onClick={() => setViewMode("list")} className={cn("h-9 w-9 rounded-lg", viewMode === "list" && "bg-white dark:bg-slate-700 shadow-sm")}>
                      <List className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setViewMode("grid")} className={cn("h-9 w-9 rounded-lg", viewMode === "grid" && "bg-white dark:bg-slate-700 shadow-sm")}>
                      <LayoutGrid className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>

              {/* Bottom Row: Filters */}
              <div className="flex flex-wrap items-center gap-3">
                <Tabs value={selectedStatus} onValueChange={setSelectedStatus} className="w-full md:w-auto">
                  <TabsList className="bg-muted h-11 rounded-xl p-1 w-full md:w-auto overflow-x-auto">
                    {["all", "pending", "in_progress", "completed", "urgent"].map(status => (
                      <TabsTrigger key={status} value={status} className="rounded-lg capitalize data-[state=active]:bg-white dark:data-[state=active]:bg-slate-700 shadow-none data-[state=active]:shadow-sm">
                        {status === "all" ? "Todos" : status === "in_progress" ? "En Progreso" : status === "pending" ? "Pendientes" : status === "urgent" ? "Urgentes" : "Completados"}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>

                <div className="h-8 w-px bg-slate-200 dark:bg-slate-700 hidden md:block" />

                <div className="flex items-center gap-2">
                  <DatePickerImproved
                    date={dateRange?.from}
                    setDate={(date) => setDateRange((prev) => ({ from: date, to: prev?.to }))}
                    placeholder="Desde"
                    className="w-[140px]"
                  />
                  <DatePickerImproved
                    date={dateRange?.to}
                    setDate={(date) => setDateRange((prev) => ({ from: prev?.from, to: date }))}
                    placeholder="Hasta"
                    className="w-[140px]"
                  />
                </div>

                {user?.role === "admin" && (
                  <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                    <SelectTrigger className="w-full md:w-[200px] h-11 rounded-xl bg-card">
                      <SelectValue placeholder="Departamento" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      {departments.map((dept) => <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}

                {(searchTerm || selectedStatus !== "all" || selectedDepartment !== "all" || dateRange) && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setSearchTerm("")
                      setSelectedStatus("all")
                      setSelectedDepartment("all")
                      setDateRange(undefined)
                    }}
                    className="h-11 px-3 text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl"
                  >
                    <X className="h-4 w-4 mr-2" />
                    Limpiar
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Content Area */}
        <motion.div variants={itemVariants}>
          <Card className="bg-card rounded-2xl overflow-hidden min-h-[400px]">
            <CardContent className="p-0">
              {loading ? (
                <div className="p-6 space-y-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-4">
                      <Skeleton className="h-12 w-12 rounded-full" />
                      <div className="space-y-2 flex-1">
                        <Skeleton className="h-4 w-[250px]" />
                        <Skeleton className="h-4 w-[200px]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : paginatedDocuments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                  <div className="p-6 rounded-full bg-muted mb-4">
                    <FileText className="h-10 w-10 text-slate-300 dark:text-slate-600" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    No se encontraron documentos
                  </h3>
                  <p className="text-muted-foreground max-w-sm mb-6">
                    Intenta ajustar los filtros de búsqueda.
                  </p>
                </div>
              ) : viewMode === "list" ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-muted">
                      <TableRow className="border-slate-100 dark:border-slate-800">
                        <TableHead className="pl-6">Título</TableHead>
                        <TableHead className="hidden sm:table-cell">Número</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="hidden lg:table-cell">Departamento</TableHead>
                        <TableHead className="hidden md:table-cell">Creado por</TableHead>
                        <TableHead className="hidden sm:table-cell">Fecha</TableHead>
                        <TableHead className="text-right pr-6">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <AnimatePresence>
                        {paginatedDocuments.map((document, index) => (
                          <motion.tr
                            key={document.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                            className="group border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                          >
                            <TableCell className="pl-6 py-4">
                              <div className="flex flex-col">
                                <Link href={`/documents/${document.id}`} className="font-medium text-foreground hover:text-indigo-600 transition-colors">
                                  {document.title || "Sin título"}
                                </Link>
                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                  {document.created_by === user?.id && <Badge variant="outline" className="text-[10px]">Mío</Badge>}
                                  {document.profiles?.departments?.name && (
                                    <Badge variant="secondary" className="text-[10px] bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200">
                                      Iniciado en: {document.profiles.departments.name}
                                    </Badge>
                                  )}
                                  {(() => {
                                    const tl = getTrafficLightStatus(document.created_at, document.status, document.arrived)
                                    return tl && user?.department_id === document.current_department_id ? (
                                      <span title={tl.message} className="text-xs">{tl.icon}</span>
                                    ) : null
                                  })()}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="hidden sm:table-cell font-mono text-xs text-slate-500">{document.document_number || "S/N"}</TableCell>
                            <TableCell>{getStatusBadge(document.status)}</TableCell>
                            <TableCell className="hidden lg:table-cell text-sm">{document.departments?.name || <span className="italic text-slate-400">Sin asignar</span>}</TableCell>
                            <TableCell className="hidden md:table-cell">
                              <div className="flex items-center gap-2">
                                <div className="h-6 w-6 rounded-full bg-indigo-100 flex items-center justify-center text-[10px] font-bold text-indigo-600 uppercase">
                                  {document.profiles?.full_name?.substring(0, 2) || "??"}
                                </div>
                                <span className="text-sm truncate max-w-[100px]">{document.profiles?.full_name?.split(' ')[0]}</span>
                              </div>
                            </TableCell>
                            <TableCell className="hidden sm:table-cell text-sm text-slate-500">
                              {format(new Date(document.created_at), "dd MMM, yyyy", { locale: es })}
                            </TableCell>
                            <TableCell className="text-right pr-6">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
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
                            </TableCell>
                          </motion.tr>
                        ))}
                      </AnimatePresence>
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  <AnimatePresence>
                    {paginatedDocuments.map((document, index) => (
                      <motion.div
                        key={document.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: index * 0.05 }}
                      >
                        <Card className="h-full hover:shadow-lg transition-all duration-300 border-border group flex flex-col">
                          <CardHeader className="p-4 pb-2">
                            <div className="flex justify-between items-start">
                              <div className="flex-1">
                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                  <Badge variant="outline" className="text-[10px] font-mono">{document.document_number || "S/N"}</Badge>
                                  {document.profiles?.departments?.name && (
                                    <Badge variant="secondary" className="text-[10px] bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200">
                                      Iniciado en: {document.profiles.departments.name}
                                    </Badge>
                                  )}
                                  {(() => {
                                    const tl = getTrafficLightStatus(document.created_at, document.status, document.arrived)
                                    return tl && user?.department_id === document.current_department_id ? <span title={tl.message}>{tl.icon}</span> : null
                                  })()}
                                </div>
                                <Link href={`/documents/${document.id}`} className="font-semibold text-foreground hover:text-indigo-600 line-clamp-2">
                                  {document.title || "Sin título"}
                                </Link>
                              </div>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 -mr-2"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="rounded-xl">
                                  <DropdownMenuItem onClick={() => router.push(`/documents/${document.id}`)}><Eye className="h-4 w-4 mr-2" /> Ver</DropdownMenuItem>
                                  {(user?.role === "admin" || (document.created_by === user?.id && document.current_department_id === user?.department_id)) && (
                                    <DropdownMenuItem onClick={() => router.push(`/documents/edit/${document.id}`)}><Edit className="h-4 w-4 mr-2" /> Editar</DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </CardHeader>
                          <CardContent className="p-4 pt-2 flex-1">
                            <p className="text-sm text-slate-500 line-clamp-3 mb-4">{document.description || "Sin descripción"}</p>
                            <div className="flex flex-wrap gap-2 mt-auto">
                              {getStatusBadge(document.status)}
                            </div>
                          </CardContent>
                          <CardFooter className="p-4 pt-0 border-t border-slate-100 dark:border-slate-800 mt-auto bg-slate-50/50 flex justify-between items-center text-xs text-slate-500 h-10">
                            <span>{format(new Date(document.created_at), "dd MMM", { locale: es })}</span>
                            <div className="flex items-center gap-1">
                              <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center text-[8px] font-bold text-indigo-600">
                                {document.profiles?.full_name?.charAt(0) || "?"}
                              </div>
                              <span className="truncate max-w-[80px]">{document.profiles?.full_name?.split(' ')[0]}</span>
                            </div>
                          </CardFooter>
                        </Card>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="py-4 border-t border-slate-100 dark:border-slate-800">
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
            </CardContent>
          </Card>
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
