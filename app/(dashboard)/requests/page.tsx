"use client"

import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"
import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect, useMemo } from "react"
import { useLatestRead } from "@/lib/use-latest-read"
import { ProgressiveList } from "@/components/progressive-list"
import { readRows, countBy } from "@/lib/list-reads"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useAuth } from "@/lib/auth-context"
import { supabase } from "@/lib/supabase"
import Link from "next/link"
import {
  Clock,
  UserX,
  Plus,
  FileCheck,
  Calendar,
  Wrench,
  MessageSquare,
  AlertCircle,
  CheckCircle,
  XCircle,
  Loader2,
  Search,
  ChevronRight,
  Eye,
  CalendarIcon,
  Filter,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RequestDetailsDialog } from "@/components/requests/request-details-dialog"
import { motion, AnimatePresence } from "framer-motion"

interface Request {
  id: string
  request_type: string
  status: string
  subject: string
  description: string
  created_at: string
  expires_at: string | null
  approved_at: string | null
  rejected_at: string | null
  approver_comments: string | null
  profiles: {
    full_name: string
  }
  priority?: string
  reason?: string
  requester_name?: string
  department_name?: string
  requerimiento_numero?: string
  dirigido_a?: string
  motivo_requerimiento?: string
  items_requeridos?: any[]
  supporting_documents?: any
}

const REQUEST_TYPES = {
  late_justification: {
    label: "Justificación de Tardanza",
    icon: Clock,
    color: "from-orange-500 to-amber-500",
    bg: "bg-orange-50 dark:bg-orange-900/20",
    text: "text-orange-700 dark:text-orange-300",
  },
  absence_justification: {
    label: "Justificación de Ausencia",
    icon: UserX,
    color: "from-red-500 to-rose-500",
    bg: "bg-red-50 dark:bg-red-900/20",
    text: "text-red-700 dark:text-red-300",
  },
  overtime_request: {
    label: "Registro de Horas Extras",
    icon: Plus,
    color: "from-blue-500 to-cyan-500",
    bg: "bg-blue-50 dark:bg-blue-900/20",
    text: "text-blue-700 dark:text-blue-300",
  },
  permission_request: {
    label: "Solicitud de Permiso",
    icon: Calendar,
    color: "from-green-500 to-emerald-500",
    bg: "bg-green-50 dark:bg-green-900/20",
    text: "text-green-700 dark:text-green-300",
  },
  equipment_request: {
    label: "Solicitud de Equipos/Materiales",
    icon: Wrench,
    color: "from-purple-500 to-violet-500",
    bg: "bg-purple-50 dark:bg-purple-900/20",
    text: "text-purple-700 dark:text-purple-300",
  },
  general_request: {
    label: "Solicitud General",
    icon: MessageSquare,
    color: "from-slate-500 to-gray-500",
    bg: "bg-slate-50 dark:bg-slate-900/20",
    text: "text-slate-700 dark:text-slate-300",
  },
}

const STATUS_CONFIG = {
  INGRESADA: {
    label: "Pendiente",
    icon: AlertCircle,
    color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800",
  },
  EN_GESTION: {
    label: "En Proceso",
    icon: Loader2,
    color: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800",
  },
  APROBADA: {
    label: "Aprobada",
    icon: CheckCircle,
    color: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800",
  },
  DESAPROBADA: {
    label: "Rechazada",
    icon: XCircle,
    color: "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800",
  },
  EJECUTADA: { label: "Ejecutada", icon: CheckCircle, color: "text-primary bg-accent" },
  CANCELADA: { label: "Cancelada", icon: XCircle, color: "text-muted-foreground bg-muted" },
  expired: {
    label: "Expirada",
    icon: Clock,
    color: "text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/20 border-slate-200 dark:border-slate-800",
  },
}

export default function RequestsPage() {
  const { user } = useAuth()
  const [requests, setRequests] = useState<Request[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [selectedRequest, setSelectedRequest] = useState<Request | null>(null)
  const [showDetailsDialog, setShowDetailsDialog] = useState(false)

  useEffect(() => {
    if (user) {
      fetchRequests()
    }
  }, [user])

  const beginRead = useLatestRead()
  const fetchRequests = async () => {
    if (!user?.id) return
    const signal = beginRead()
    try {
      setLoading(true)
      setError(null)

      const data = await readRows((from, to) => supabase
        .from("employee_requests")
        .select("*, profiles!employee_requests_user_id_fkey(full_name)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }).order("id").range(from, to).abortSignal(signal))
      if (!signal.aborted) setRequests(data as unknown as Request[])
    } catch (err: any) {
      if (signal.aborted) return
      console.error("Error fetching requests:", err)
      setError(err.message || "Error al cargar las solicitudes")
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  const filteredRequests = useMemo(() => requests.filter((request) => {
    const matchesSearch = [request.reason, request.motivo_requerimiento, request.requerimiento_numero,
      REQUEST_TYPES[request.request_type as keyof typeof REQUEST_TYPES]?.label, request.request_type]
      .some(value => value?.toLowerCase().includes(searchTerm.trim().toLowerCase()))
    const matchesStatus = statusFilter === "all" || request.status === statusFilter
    const matchesType = typeFilter === "all" || request.request_type === typeFilter

    return matchesSearch && matchesStatus && matchesType
  }), [requests, searchTerm, statusFilter, typeFilter])

  const totals = useMemo(() => countBy(filteredRequests, req => req.status), [filteredRequests])

  const isExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false
    return new Date(expiresAt) < new Date()
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("es-ES", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const RequestRow = ({ request }: { request: Request }) => {
    const requestType = REQUEST_TYPES[request.request_type as keyof typeof REQUEST_TYPES]
    const status = STATUS_CONFIG[request.status as keyof typeof STATUS_CONFIG]
    const expired = isExpired(request.expires_at)
    const dotColor =
      request.status === "APROBADA" || request.status === "EJECUTADA"
        ? "bg-emerald-500"
        : request.status === "INGRESADA"
          ? "bg-[#F49050]"
          : request.status === "DESAPROBADA" || request.status === "CANCELADA"
            ? "bg-red-500"
            : "bg-zinc-400"

    return (
      <div className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-foreground">
              {requestType?.label || request.request_type}
            </span>
            {request.requerimiento_numero && (
              <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                {request.requerimiento_numero}
              </span>
            )}
            {expired && (
              <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                Expirada
              </span>
            )}
          </div>
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {request.description || request.reason || "Sin descripción"}
            {" · "}
            {formatDate(request.created_at)}
            {request.items_requeridos?.length ? ` · ${request.items_requeridos.length} artículo(s)` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:shrink-0">
          <span className={`h-2 w-2 rounded-full ${dotColor}`} />
          <span className="text-xs font-medium text-foreground/85">{status?.label || request.status}</span>
        </div>

        <div className="flex items-center justify-end sm:shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSelectedRequest(request)
              setShowDetailsDialog(true)
            }}
            className="h-8 rounded-lg px-3 text-xs"
          >
            Ver detalles
          </Button>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Cargando tus solicitudes...</p>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="min-w-0 w-full space-y-5"
    >
      <ClarityPageHeader
        eyebrow="Trámites internos"
        title="Mis Solicitudes"
        description="Consulta y da seguimiento a tus requerimientos"
        actions={
          <Button asChild size="sm" className="h-9 px-4">
            <Link href="/requests/new">
              <Plus className="h-4 w-4 mr-1.5" />
              Nueva solicitud
            </Link>
          </Button>
        }
      />

      {/* Interactive Status Filter Cards */}
      <Workbench title="Mis trámites" summary={
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { label: "Pendientes", status: "INGRESADA", tone: "coral" as const, note: "Por revisar" },
            { label: "En Proceso", status: "EN_GESTION", tone: "neutral" as const, note: "En evaluación" },
            { label: "Aprobadas", status: "APROBADA", tone: "emerald" as const, note: "Autorizadas" },
            { label: "Rechazadas", status: "DESAPROBADA", tone: "red" as const, note: "No procedentes" },
          ].map((stat) => (
            <ClarityFilterCard
              key={stat.status}
              label={stat.label}
              value={totals.get(stat.status) ?? 0}
              note={stat.note}
              tone={stat.tone}
              active={statusFilter === stat.status}
              onClick={() => setStatusFilter(statusFilter === stat.status ? "all" : stat.status)}
            />
          ))}
        </div>
      }>
        {/* Inline Filter Strip */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por asunto, código o descripción..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 bg-card"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[210px] bg-card">
                <SelectValue placeholder="Tipo de solicitud" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los tipos</SelectItem>
                {Object.entries(REQUEST_TYPES).map(([key, type]) => (
                  <SelectItem key={key} value={key}>
                    {type.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {statusFilter !== "all" && (
              <Button variant="ghost" size="sm" onClick={() => setStatusFilter("all")} className="h-9 text-muted-foreground">
                Ver todas
              </Button>
            )}
          </div>
        </div>

        {/* Requests List */}
        {filteredRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 px-4 text-center">
            <FileCheck className="mb-3 h-7 w-7 text-muted-foreground/60" />
            <h3 className="text-base font-semibold text-foreground">No se encontraron solicitudes</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {requests.length === 0
                ? "Aún no has creado ninguna solicitud."
                : "No hay resultados que coincidan con tus filtros actuales."}
            </p>
            {requests.length === 0 && (
              <Button asChild size="sm" className="mt-4 rounded-xl">
                <Link href="/requests/new">
                  <Plus className="mr-1.5 h-4 w-4" />
                  Crear primera solicitud
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
            <ProgressiveList key={JSON.stringify([searchTerm, statusFilter, typeFilter])} rows={filteredRequests}>
              {(request) => <RequestRow key={request.id} request={request} />}
            </ProgressiveList>
          </div>
        )}
      </Workbench>

      <RequestDetailsDialog request={selectedRequest} open={showDetailsDialog} onOpenChange={setShowDetailsDialog} />
    </motion.div>
  )
}
