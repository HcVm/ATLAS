"use client"

import { usePageNavigation } from "@/hooks/use-page-navigation"
import { cn } from "@/lib/utils"
import { fiscalYear, fiscalYears, isClosedYear } from "@/lib/fiscal-year"
import { usePersistedState } from "@/hooks/use-persisted-state"
import { getCommercialPermissions } from "@/lib/role-capabilities"
import { OperationDossierDialog } from "@/components/operations/operation-dossier-dialog"

import { useState, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import type { SupabaseClient } from "@supabase/supabase-js"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AlertTriangle, Search, Eye, Clock, AlertCircle, CheckCircle, MoreHorizontal, Loader2, RefreshCw, Wallet, Calendar, ArrowUpRight, FileText, FolderOpen, X } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { CollectionDetailsModal } from "@/components/collections/collection-details-modal"
import { motion, AnimatePresence } from "framer-motion"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"

interface CollectionData {
  id: string
  delivery_id: string
  sale_id: string
  collection_status: "pendiente" | "verde" | "amarillo" | "rojo" | "pagado"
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
    sale_date: string
    created_at: string
    company_id: string
  }
  deliveries: {
    id: string
    delivery_status: string
    actual_delivery_date: string
  }
}

const PAGE_SIZE = 25

interface CollectionPage {
  rows: CollectionData[]
  counts: Record<string, number>
  page: number
  total: number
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
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4 }
  }
}

export default function CollectionsPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [result, setResult] = useState<{ key: string; data: CollectionPage | null }>()
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const refresh = () => setRevision(value => value + 1)
  const [search, setSearch] = useState("")
  const [searchTerm, setSearchTerm] = useState("")
  const companyId = selectedCompany?.id
  const [persistedStatus, setStatusFilter] = usePersistedState<string>("collections.status", "all", user?.id, companyId)
  const [selectedCollection, setSelectedCollection] = useState<CollectionData | null>(null)
  const [showDetailsModal, setShowDetailsModal] = useState(false)
  const [dossierSaleId, setDossierSaleId] = useState<string | null>(null)
  const [dossierOpen, setDossierOpen] = useState(false)
  const [persistedYear, setSelectedYear] = usePersistedState<string>("collections.year", fiscalYear(), user?.id, companyId)
  const validYears = fiscalYears()
  const selectedYear = persistedYear === "open" || validYears.includes(persistedYear) ? persistedYear : fiscalYear()
  const statusFilter = selectedYear === "open" && persistedStatus === "pagado" ? "all" : persistedStatus
  const isReadOnlyYear = selectedYear === "open"
    ? !selectedCollection?.sales?.sale_date || isClosedYear(fiscalYear(new Date(selectedCollection.sales.sale_date)))
    : isClosedYear(selectedYear)

  const { canAccessCollections } = getCommercialPermissions(user?.role, user?.departments?.name)
  const hasActiveFilters = searchTerm.trim().length > 0 || statusFilter !== "all" || selectedYear !== fiscalYear()
  const key = JSON.stringify([user?.id, companyId, selectedYear, statusFilter, search, page, revision])
  const current = result?.key === key ? result.data : undefined
  const loading = Boolean(companyId) && current === undefined
  const filteredCollections = current?.rows ?? []
  const total = current?.total ?? 0
  const currentPage = current?.page ?? 1
  const { results, goToPage } = usePageNavigation(currentPage, loading, setPage)

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      setSearch(searchTerm.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [searchTerm])

  useEffect(() => {
    setPage(1)
    setShowDetailsModal(false)
    setSelectedCollection(null)
  }, [companyId, selectedYear])

  useEffect(() => {
    if (!companyId || !canAccessCollections) return
    const controller = new AbortController()
    let inFlight = false
    async function load(background = false) {
      if (inFlight || (background && document.hidden)) return
      inFlight = true
      try {
        const { data, error } = await (supabase as SupabaseClient)
          .rpc("atlas_collections_page", {
            p_company: companyId,
            p_year: selectedYear === "open" ? null : Number(selectedYear),
            p_status: statusFilter,
            p_search: search,
            p_page: page,
          })
          .abortSignal(controller.signal)
        if (controller.signal.aborted) return
        if (error || !data || !Array.isArray(data.rows)) throw error ?? new Error("Respuesta incorrecta")
        setResult({ key, data })
      } catch (error) {
        if (controller.signal.aborted) return
        console.error("Error al cargar cobranzas", error)
        if (!background) setResult({ key, data: null })
      } finally {
        inFlight = false
      }
    }
    void load()
    const check = () => void load(true)
    const timer = window.setInterval(check, 20000)
    window.addEventListener("focus", check)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener("focus", check)
    }
  }, [companyId, canAccessCollections, key, selectedYear, statusFilter, search, page])

  // Una actualización de otra sesión puede sacar la cobranza de la página o del filtro.
  // Mantener el detalle al día sin desmontar el formulario de seguimiento.
  const openId = showDetailsModal ? selectedCollection?.id : undefined
  useEffect(() => {
    if (!current || !openId || !companyId || !canAccessCollections) return
    const row = current.rows.find(item => item.id === openId)
    if (row) {
      setSelectedCollection(row)
      return
    }
    const controller = new AbortController()
    async function syncDetail(id: string, company: string) {
      const { data, error } = await supabase.from("collection_tracking")
        .select("collection_status,days_in_current_status,status_start_date,sales!collection_tracking_sale_id_fkey!inner(company_id,sale_status)")
        .eq("id", id).eq("sales.company_id", company)
        .abortSignal(controller.signal).maybeSingle()
      if (controller.signal.aborted || error) return
      if (!data) {
        setShowDetailsModal(false)
        setSelectedCollection(null)
        return
      }
      setSelectedCollection(previous => previous?.id === id ? {
        ...previous,
        collection_status: data.collection_status as CollectionData["collection_status"],
        days_in_current_status: data.days_in_current_status ?? 0,
        status_start_date: data.status_start_date,
        sales: { ...previous.sales, sale_status: data.sales.sale_status ?? previous.sales.sale_status },
      } : previous)
    }
    void syncDetail(openId, companyId)
    return () => controller.abort()
  }, [current, openId, companyId, canAccessCollections])

  const getStatusBadge = (status: string, daysInStatus: number) => {
    switch (status) {
      case "pendiente":
        return (
          <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
            <Clock className="w-3 h-3 mr-1.5" />
            A Espera <span className="ml-1 opacity-70">({daysInStatus}d)</span>
          </Badge>
        )
      case "verde":
        return (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800">
            <div className="w-2 h-2 rounded-full bg-emerald-500 mr-2 animate-pulse"></div>
            En Plazo <span className="ml-1 opacity-70">({daysInStatus}d)</span>
          </Badge>
        )
      case "amarillo":
        return (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800">
            <div className="w-2 h-2 rounded-full bg-amber-500 mr-2"></div>
            Atención <span className="ml-1 opacity-70">({daysInStatus}d)</span>
          </Badge>
        )
      case "rojo":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800">
            <div className="w-2 h-2 rounded-full bg-red-500 mr-2"></div>
            Vencido <span className="ml-1 opacity-70">({daysInStatus}d)</span>
          </Badge>
        )
      case "pagado":
        return (
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800">
            <CheckCircle className="w-3 h-3 mr-1.5" />
            Pagado
          </Badge>
        )
      default:
        return (
          <Badge variant="outline">
            Pendiente
          </Badge>
        )
    }
  }

  if (!canAccessCollections) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)] p-4">
        <Card className="w-full max-w-md text-center p-8 bg-card">
          <CardHeader>
            <div className="mx-auto p-4 bg-red-100 dark:bg-red-900/30 rounded-full mb-4">
              <AlertTriangle className="h-10 w-10 text-red-600 dark:text-red-400" />
            </div>
            <CardTitle className="text-2xl font-bold text-foreground">Acceso Denegado</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              No tienes los permisos necesarios para acceder al módulo de cobranzas.
            </p>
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
      className="space-y-6"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-1">
            {selectedCompany?.name || "Finanzas"} · Seguimiento de cobros
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Cobranzas<span className="text-coral" aria-hidden="true">.</span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedYear} onValueChange={year => {
            if (year === "open" && statusFilter === "pagado") setStatusFilter("all")
            setSelectedYear(year)
          }}>
            <SelectTrigger className="h-9 w-[220px] max-w-full rounded-lg bg-card border-input">
              <SelectValue placeholder="Año" />
            </SelectTrigger>
            <SelectContent className="rounded-lg">
              <SelectItem value="open">Abiertas de todos los años</SelectItem>
              {fiscalYears().map(year => <SelectItem key={year} value={year}>{year}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={loading}
            className="h-9"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </div>
      </motion.div>

      {search && (
        <p className="text-xs text-muted-foreground">
          Las tarjetas resumen {selectedYear === "open" ? "todas las cobranzas abiertas" : "el ejercicio " + selectedYear}. La búsqueda filtra solo la lista.
        </p>
      )}
      <motion.div variants={itemVariants} className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: "A Espera", status: "pendiente", desc: "Pendiente de iniciar gestión", dot: "bg-zinc-400", ring: "ring-foreground border-foreground" },
          { label: "En Plazo", status: "verde", desc: "Dentro del plazo normal", dot: "bg-emerald-500", ring: "ring-emerald-500 border-emerald-500" },
          { label: "Atención", status: "amarillo", desc: "Próxima a vencer u observada", dot: "bg-coral", ring: "ring-coral border-coral" },
          { label: "Vencidos", status: "rojo", desc: "Superó el plazo de cobro", dot: "bg-red-500", ring: "ring-red-500 border-red-500" },
        ].map((stat) => {
          const count = current?.counts[stat.status] ?? "—"
          const active = statusFilter === stat.status
          return (
            <button
              key={stat.status}
              aria-pressed={active}
              type="button"
              onClick={() => {
                setPage(1)
                setStatusFilter(active ? "all" : stat.status)
              }}
              className={cn(
                "text-left rounded-2xl border bg-card px-5 py-4 transition-colors hover:bg-muted/50",
                active ? `ring-1 ${stat.ring}` : "border-border",
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{stat.label}</span>
                <span className={cn("h-2 w-2 rounded-full", stat.dot)} />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{count}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{stat.desc}</p>
            </button>
          )
        })}
      </motion.div>

      {/* Main Content */}
      <motion.div variants={itemVariants}>
        <Card className="bg-card overflow-hidden border-border">
          <CardHeader className="border-b border-border px-5 py-4 space-y-3">
            <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
              <div className="relative w-full md:max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label="Buscar cobranzas"
                  placeholder="Buscar por cliente, RUC o N° venta..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 h-9 bg-background border-input"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={statusFilter}
                  onValueChange={value => { setPage(1); setStatusFilter(value) }}
                >
                  <SelectTrigger className="w-full sm:w-[190px] h-9 bg-background border-input">
                    <SelectValue placeholder="Filtrar por estado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    <SelectItem value="pendiente">A Espera</SelectItem>
                    <SelectItem value="verde">En Plazo</SelectItem>
                    <SelectItem value="amarillo">Atención</SelectItem>
                    <SelectItem value="rojo">Vencidos</SelectItem>
                    {selectedYear !== "open" && <SelectItem value="pagado">Pagados</SelectItem>}
                  </SelectContent>
                </Select>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 text-xs"
                    onClick={() => {
                      setPage(1)
                      setSearchTerm("")
                      setSearch("")
                      setStatusFilter("all")
                      setSelectedYear(fiscalYear())
                    }}
                  >
                    <X className="h-3.5 w-3.5 mr-1" /> Limpiar
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
            <CardContent ref={results} tabIndex={-1} role="region" aria-label="Resultados de cobranzas" aria-busy={loading} className="scroll-mt-28 p-0 focus:outline-none">
              {current === null ? (
                <div className="p-8 text-center" role="alert">
                  No se pudieron cargar las cobranzas.
                  <Button variant="outline" className="ml-3" onClick={refresh}>Reintentar</Button>
                </div>
              ) : loading ? (
                <div className="p-8 space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="flex items-center gap-4">
                      <Skeleton className="h-12 w-12 rounded-full" />
                      <div className="space-y-2 flex-1">
                        <Skeleton className="h-4 w-1/3" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredCollections.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-4">
                  <div className="p-6 bg-muted rounded-full mb-4">
                    <Search className="h-10 w-10 text-slate-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300">No se encontraron registros</h3>
                  <p className="text-slate-500 max-w-sm mt-1">
                    {searchTerm
                      ? "Intenta con otros términos de búsqueda o filtros."
                      : "No hay seguimientos de cobranza activos en este momento."}
                  </p>
                </div>
              ) : (
                <>
                  {/* Calm 3-Column List */}
                  <div className="divide-y divide-border">
                    {filteredCollections.map((collection) => (
                      <div
                        key={collection.id}
                        onClick={() => {
                          setSelectedCollection(collection)
                          setShowDetailsModal(true)
                        }}
                        className="atlas-record grid cursor-pointer grid-cols-1 gap-3 px-5 py-4 transition-colors hover:bg-muted/60 sm:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_auto] sm:items-center"
                      >
                        <div className="min-w-0">
                          <button type="button" className="block max-w-full truncate rounded text-left text-[14.5px] font-semibold text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                            {collection.sales?.entity_name || "Cliente"}
                          </button>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            <span className="font-mono">{collection.sales?.sale_number || "S/N"}</span>
                            {collection.sales?.entity_ruc ? ` · RUC ${collection.sales.entity_ruc}` : ""}
                            {collection.sales?.created_at ? ` · ${new Date(collection.sales.created_at).toLocaleDateString("es-PE")}` : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {getStatusBadge(collection.collection_status, collection.days_in_current_status)}
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {collection.days_in_current_status} {collection.days_in_current_status === 1 ? "día" : "días"}
                          </span>
                        </div>

                        <div
                          className="flex items-center justify-between gap-3 sm:justify-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <p className="text-[15px] font-bold tabular-nums text-foreground">
                            S/ {(collection.sales?.total_sale || 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          </p>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setDossierSaleId(collection.sale_id)
                                setDossierOpen(true)
                              }}
                              aria-label={`Ver expediente de ${collection.sales?.sale_number || collection.sales?.entity_name}`}
                              className="h-8 px-2.5 text-xs"
                            >
                              <FolderOpen className="mr-1 h-3.5 w-3.5 text-coral-ink" />
                              Expediente
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setSelectedCollection(collection)
                                setShowDetailsModal(true)
                              }}
                              className="h-8 w-8"
                              aria-label="Ver detalles"
                            >
                              <Eye className="h-4 w-4 text-muted-foreground" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <nav aria-label="Páginas de cobranzas" className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 text-sm">
                    <span aria-live="polite" className="text-muted-foreground">
                      {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, total)} de {total} cobranzas
                    </span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => goToPage(currentPage - 1)}>Anterior</Button>
                      <Button variant="outline" size="sm" disabled={currentPage * PAGE_SIZE >= total} onClick={() => goToPage(currentPage + 1)}>Siguiente</Button>
                    </div>
                  </nav>
                </>
              )}
            </CardContent>
          </Card>
        </motion.div>

      {selectedCollection && showDetailsModal && (
        <CollectionDetailsModal
          key={selectedCollection.id}
          collection={selectedCollection}
          open={showDetailsModal}
          onOpenChange={setShowDetailsModal}
          onRefresh={refresh}
          readOnly={isReadOnlyYear}
        />
      )}

      <OperationDossierDialog
        saleId={dossierSaleId}
        open={dossierOpen}
        onOpenChange={setDossierOpen}
      />
    </motion.div>
  )
}
