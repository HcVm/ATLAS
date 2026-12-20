"use client"

import { Workbench } from "@/components/ui/workbench"
import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  Building2,
  Clock,
  DollarSign,
  Download,
  FileWarning,
  FolderOpen,
  RefreshCw,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { toast } from "sonner"

import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { fiscalYear, fiscalYears } from "@/lib/fiscal-year"
import { usePersistedState } from "@/hooks/use-persisted-state"
import { getCommercialPermissions } from "@/lib/role-capabilities"
import { readFinanceDataset, type FinanceDataset } from "@/lib/finance-reads"
import {
  buildProfitabilityExportRows,
  computeOperationProfitability,
  COST_SOURCE_LABELS,
  DEFAULT_FINANCIAL_ASSUMPTIONS,
  summarizeFinancialPortfolio,
  type FinancialAssumptions,
  type OperationProfitability,
} from "@/lib/profitability"
import { OperationDossierDialog } from "@/components/operations/operation-dossier-dialog"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

const PAGE_SIZE = 25

type OpsFilter = "all" | "below_margin" | "missing_cost" | "doc_blocked" | "overdue"

function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `S/ ${value.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `${value.toFixed(1)}%`
}

function blockBadgeClass(kind: OperationProfitability["lifecycle"]["blockKind"]): string {
  switch (kind) {
    case "completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
    case "blocked_documentation":
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
    case "overdue_payment":
      return "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"
    case "blocked_logistics":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-300"
    case "awaiting_payment":
      return "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-300"
    default:
      return "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
  }
}

export default function FinancePage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()

  const { canAccessFinance } = getCommercialPermissions(user?.role, user?.departments?.name)
  const companyToUse =
    user?.role === "admin"
      ? selectedCompany
      : user?.company_id
        ? { id: user.company_id, name: (user as any).company_name || selectedCompany?.name || "Tu empresa" }
        : null
  const companyId = companyToUse?.id ?? null

  const validYears = fiscalYears()
  const [persistedYear, setSelectedYear] = usePersistedState<string>(
    "finance.year",
    fiscalYear(),
    user?.id,
    companyId,
  )
  const selectedYear =
    persistedYear === "all" || validYears.includes(persistedYear) ? persistedYear : fiscalYear()

  const [assumptions, setAssumptions, resetAssumptions] = usePersistedState<FinancialAssumptions>(
    "finance.assumptions",
    DEFAULT_FINANCIAL_ASSUMPTIONS,
    user?.id,
    companyId,
  )

  const [dataset, setDataset] = useState<Awaited<ReturnType<typeof readFinanceDataset>> | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [showAssumptions, setShowAssumptions] = useState(false)
  const [exporting, setExporting] = useState(false)

  const [activeTab, setActiveTab] = useState("overview")
  const [opsFilter, setOpsFilter] = useState<OpsFilter>("all")
  const [opsSearch, setOpsSearch] = useState("")
  const [entityFilter, setEntityFilter] = useState<string | null>(null)
  const [sellerFilter, setSellerFilter] = useState<string | null>(null)
  const [opsPage, setOpsPage] = useState(1)

  const [dossierSaleId, setDossierSaleId] = useState<string | null>(null)
  const [dossierOpen, setDossierOpen] = useState(false)

  const openDossier = useCallback((saleId: string) => {
    setDossierSaleId(saleId)
    setDossierOpen(true)
  }, [])

  useEffect(() => {
    if (!canAccessFinance || !companyId) {
      setDataset(null)
      return
    }
    const controller = new AbortController()
    setDataset(null)
    setLoading(true)
    setError(null)

    readFinanceDataset(companyId, selectedYear, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setDataset(data)
      })
      .catch((err: any) => {
        if (!controller.signal.aborted) {
          console.error("Error cargando datos financieros:", err)
          setError(err?.message || "No se pudieron cargar los datos de rentabilidad.")
          setDataset(null)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [canAccessFinance, companyId, selectedYear, revision])

  const operations = useMemo(() => {
    if (!dataset) return []
    const now = new Date()
    return dataset.records.map((rec) => computeOperationProfitability(rec, assumptions, now))
  }, [dataset, assumptions])

  const summary = useMemo(
    () => summarizeFinancialPortfolio(operations, assumptions),
    [operations, assumptions],
  )

  const filteredOperations = useMemo(() => {
    const term = opsSearch.trim().toLowerCase()
    return operations.filter((op) => {
      if (op.isCancelled) return false
      if (opsFilter === "below_margin" && !op.belowTargetMargin) return false
      if (opsFilter === "missing_cost" && op.hasCompleteCost) return false
      if (opsFilter === "doc_blocked" && op.lifecycle.blockKind !== "blocked_documentation") return false
      if (opsFilter === "overdue" && op.lifecycle.blockKind !== "overdue_payment") return false
      if (entityFilter && (op.entityRuc || op.entityId || op.entityName) !== entityFilter) return false
      if (sellerFilter && op.ownerName !== sellerFilter) return false
      if (term) {
        const hay = [
          op.saleNumber ?? "",
          op.entityName,
          op.entityRuc,
          op.quotationCode ?? "",
          op.ownerName,
        ]
          .join(" ")
          .toLowerCase()
        if (!hay.includes(term)) return false
      }
      return true
    })
  }, [operations, opsFilter, opsSearch, entityFilter, sellerFilter])

  useEffect(() => {
    setOpsPage(1)
  }, [opsFilter, opsSearch, entityFilter, sellerFilter, selectedYear, companyId])

  const totalOpsPages = Math.max(1, Math.ceil(filteredOperations.length / PAGE_SIZE))
  const paginatedOps = filteredOperations.slice((opsPage - 1) * PAGE_SIZE, opsPage * PAGE_SIZE)

  const handleExportExcel = async () => {
    if (filteredOperations.length === 0) return
    setExporting(true)
    try {
      const XLSX = await import("xlsx")
      const rows = buildProfitabilityExportRows(filteredOperations)
      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, "Rentabilidad")
      XLSX.writeFile(wb, `rentabilidad_atlas_${selectedYear}_${new Date().toISOString().slice(0, 10)}.xlsx`)
      toast.success("Reporte financiero exportado a Excel")
    } catch (err: any) {
      toast.error("Error al exportar Excel: " + (err?.message || "Error inesperado"))
    } finally {
      setExporting(false)
    }
  }

  if (!canAccessFinance) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-6">
        <Card className="max-w-md w-full text-center p-6">
          <CardHeader>
            <div className="mx-auto p-3 rounded-full bg-red-100 dark:bg-red-900/30 w-fit mb-2">
              <AlertTriangle className="h-7 w-7 text-red-600 dark:text-red-400" />
            </div>
            <CardTitle>Acceso restringido</CardTitle>
            <CardDescription>
              El módulo de Rentabilidad y Gestión Financiera está disponible para Gerencia, Administración, Contabilidad, Cobranzas y Jefatura de Ventas.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  if (!companyId) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-6">
        <Card className="max-w-md w-full text-center p-6">
          <CardHeader>
            <Building2 className="h-8 w-8 text-indigo-600 mx-auto mb-2" />
            <CardTitle>Selecciona una empresa</CardTitle>
            <CardDescription>
              Elige una empresa activa en el encabezado para consultar sus márgenes, cartera y excepciones financieras.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-foreground atlas-heading">
            <DollarSign className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
            Rentabilidad y Gestión Financiera
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Margen real vs cotizado, costo financiero del plazo de cobro y cartera separada por bloqueo documental vs mora real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="w-[155px] rounded-xl bg-card">
              <SelectValue placeholder="Ejercicio" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">Todos los años</SelectItem>
              {validYears.map((y) => (
                <SelectItem key={y} value={y}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            onClick={() => setShowAssumptions((prev) => !prev)}
            className="rounded-xl"
          >
            <SlidersHorizontal className="h-4 w-4 mr-2" />
            Supuestos
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleExportExcel}
            disabled={!!dataset?.restrictedSources?.length || loading || exporting || filteredOperations.length === 0}
            className="rounded-xl"
          >
            <Download className="h-4 w-4 mr-2" />
            {exporting ? "Exportando..." : "Excel"}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setRevision((r) => r + 1)}
            disabled={loading}
            className="rounded-xl"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </div>
      </div>

      {/* Supuestos Financieros */}
      {showAssumptions && (
        <Card className="border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Supuestos Financieros de Cálculo</CardTitle>
              <CardDescription className="text-xs">
                Se guardan por usuario y empresa; recalculan márgenes y excepciones al instante sin recargar datos.
              </CardDescription>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={resetAssumptions}>
              Restablecer
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="space-y-1.5">
              <Label htmlFor="tea-input">TEA Financiación (%)</Label>
              <Input
                id="tea-input"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={assumptions.annualFinancingRatePct}
                onChange={(e) =>
                  setAssumptions((prev) => ({
                    ...prev,
                    annualFinancingRatePct: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
              />
              <div className="flex items-center gap-2 pt-1">
                <Switch
                  id="inc-fin"
                  checked={assumptions.includeFinancingCost}
                  onCheckedChange={(checked) =>
                    setAssumptions((prev) => ({ ...prev, includeFinancingCost: checked }))
                  }
                />
                <Label htmlFor="inc-fin" className="text-xs font-normal">
                  Incluir costo financiero
                </Label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="min-margin-input">Umbral Margen Neto (%)</Label>
              <Input
                id="min-margin-input"
                type="number"
                min="-100"
                max="100"
                step="0.5"
                value={assumptions.minTargetMarginPct}
                onChange={(e) =>
                  setAssumptions((prev) => ({
                    ...prev,
                    minTargetMarginPct: Number(e.target.value) || 0,
                  }))
                }
              />
              <p className="text-xs text-muted-foreground">
                Alerta operaciones por debajo de este margen.
              </p>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center gap-2">
                <Switch
                  id="inc-freight"
                  checked={assumptions.includeEstimatedFreight}
                  onCheckedChange={(checked) =>
                    setAssumptions((prev) => ({ ...prev, includeEstimatedFreight: checked }))
                  }
                />
                <Label htmlFor="inc-freight">Incluir flete estimado por ruta (S/ por km)</Label>
              </div>
              <Input
                type="number"
                min="0"
                step="0.1"
                disabled={!assumptions.includeEstimatedFreight}
                value={assumptions.freightRatePerKm}
                onChange={(e) =>
                  setAssumptions((prev) => ({
                    ...prev,
                    freightRatePerKm: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                placeholder="Ej. 2.50"
              />
              <p className="text-xs text-muted-foreground">
                Desactivado por defecto para no duplicar flete ya incluido en el precio cotizado.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {!!dataset?.restrictedSources?.length && (
        <p role="alert" className="rounded-xl border border-amber-500 p-4">
          Resultados parciales. Tu perfil no tiene acceso a {dataset.restrictedSources.join(", ")}.
          Los indicadores pueden estar incompletos y la exportación está deshabilitada.
        </p>
      )}

      {error && (
        <Card role="alert" className="border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => setRevision((r) => r + 1)}>
            Reintentar
          </Button>
        </Card>
      )}

      {/* KPIs */}
      <Workbench title="Balance" mode="report" summary={
        <div className="atlas-metrics">
            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <DollarSign className="h-3.5 w-3.5 text-blue-600" /> Ventas Activas
                </p>
                {loading ? <Skeleton className="h-7 w-28" /> : (
                  <p className="text-xl font-bold">{formatMoney(summary.totalRevenue)}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {summary.activeCount} operaciones ({summary.cancelledCount} excl. cancel./rech.)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" /> Margen Bruto Est./Real
                </p>
                {loading ? <Skeleton className="h-7 w-28" /> : (
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                    {formatPct(summary.weightedGrossMarginPct)}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {formatMoney(summary.totalGrossMargin)} · {summary.costedCount}/{summary.activeCount} con costo completo
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-indigo-600" /> Contribución Neta
                </p>
                {loading ? <Skeleton className="h-7 w-28" /> : (
                  <p className="text-xl font-bold text-primary">
                    {formatMoney(summary.totalNetContribution)}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Margen neto: {formatPct(summary.weightedNetMarginPct)} (tras comis. y financ.)
                </p>
              </CardContent>
            </Card>

            <Card className="border-amber-200/80 dark:border-amber-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <FileWarning className="h-3.5 w-3.5" /> Bloqueo Documental
                </p>
                {loading ? <Skeleton className="h-7 w-28" /> : (
                  <p className="text-xl font-bold text-amber-700 dark:text-amber-400">
                    {formatMoney(summary.docBlockedAmount)}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {summary.docBlockedCount} oper. retenidas por guía o comprobante
                </p>
              </CardContent>
            </Card>

            <Card className="border-red-200/80 dark:border-red-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Deuda Vencida Real
                </p>
                {loading ? <Skeleton className="h-7 w-28" /> : (
                  <p className="text-xl font-bold text-red-600 dark:text-red-400">
                    {formatMoney(summary.overdueDebtAmount)}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {summary.overdueDebtCount} oper. con doc. completa y plazo vencido
                </p>
              </CardContent>
            </Card>
          </div>
      }>
        {/* Main Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid grid-cols-2 sm:grid-cols-4 w-full sm:w-fit rounded-xl">
            <TabsTrigger value="overview">Resumen y Cartera</TabsTrigger>
            <TabsTrigger value="operations">Operaciones ({filteredOperations.length})</TabsTrigger>
            <TabsTrigger value="rankings">Clientes y Vendedores</TabsTrigger>
            <TabsTrigger value="exceptions">
              Excepciones ({summary.exceptions.belowMarginThreshold.length + summary.exceptions.docBlockedReceivables.length + summary.exceptions.overdueReceivables.length})
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Overview */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Evolución Mensual: Ingresos, Costo y Contribución</CardTitle>
                  <CardDescription className="text-xs">
                    Costo y contribución consideran únicamente operaciones con costo completo para no inflar márgenes.
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-[280px]">
                  {loading ? (
                    <Skeleton className="h-full w-full" />
                  ) : summary.monthlyTrend.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      Sin ventas registradas en el periodo seleccionado.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.monthlyTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: any) => formatMoney(Number(val))} />
                        <Legend />
                        <Bar dataKey="revenue" name="Ingresos" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="cost" name="Costo" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="netContribution" name="Contribución Neta" fill="#10B981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Estado Real de Cartera</CardTitle>
                  <CardDescription className="text-xs">
                    DSO estimado (cartera abierta): <strong>{summary.averageOpenDays} días</strong>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  {[
                    { label: "Cobrado / Cerrado", count: summary.collectedCount, amount: summary.collectedAmount, color: "bg-emerald-500" },
                    { label: "En Plazo de Cobro", count: summary.awaitingPaymentCount, amount: summary.awaitingPaymentAmount, color: "bg-indigo-500" },
                    { label: "Bloqueo Documental", count: summary.docBlockedCount, amount: summary.docBlockedAmount, color: "bg-amber-500" },
                    { label: "Deuda Vencida Real", count: summary.overdueDebtCount, amount: summary.overdueDebtAmount, color: "bg-red-500" },
                    { label: "En Despacho", count: summary.inTransitCount, amount: summary.inTransitAmount, color: "bg-sky-500" },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${row.color}`} />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{row.label}</p>
                          <p className="text-xs text-muted-foreground">{row.count} operación(es)</p>
                        </div>
                      </div>
                      <span className="font-semibold shrink-0">{formatMoney(row.amount)}</span>
                    </div>
                  ))}
                  <div className="pt-2 border-t flex items-center justify-between font-bold">
                    <span>Total Cartera Abierta</span>
                    <span>{formatMoney(summary.totalOpenReceivables)}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid min-w-0 gap-4 xl:grid-cols-2">
              {/* Aging */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Antigüedad de Cartera Abierta (Aging)</CardTitle>
                  <CardDescription className="text-xs">
                    Separa en cada tramo cuánto es bloqueo documental frente a mora vencida.
                  </CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tramo</TableHead>
                        <TableHead className="text-right">Oper.</TableHead>
                        <TableHead className="text-right">Saldo Total</TableHead>
                        <TableHead className="text-right">Bloq. Doc.</TableHead>
                        <TableHead className="text-right">Vencido</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.agingBuckets.map((b) => (
                        <TableRow key={b.key}>
                          <TableCell className="font-medium">{b.label}</TableCell>
                          <TableCell className="text-right">{b.count}</TableCell>
                          <TableCell className="text-right font-semibold">{formatMoney(b.amount)}</TableCell>
                          <TableCell className="text-right text-amber-700 dark:text-amber-400">{formatMoney(b.docBlockedAmount)}</TableCell>
                          <TableCell className="text-right text-red-600 dark:text-red-400">{formatMoney(b.overdueAmount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {/* Government vs Private */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Entidad Pública vs Cliente Privado</CardTitle>
                  <CardDescription className="text-xs">
                    Desempeño comercial, margen neto ponderado y riesgo de cartera por segmento.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  {(["government", "private"] as const).map((k) => {
                    const seg = summary.byClientType[k]
                    return (
                      <div key={k} className="rounded-xl border border-border p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <Badge variant="secondary">{seg.label}</Badge>
                          <span className="text-xs text-muted-foreground">{seg.count} oper.</span>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Ingresos</p>
                          <p className="font-bold">{formatMoney(seg.revenue)}</p>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Margen neto</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatPct(seg.netMarginPct)}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Bloq. documental</span>
                          <span className="font-semibold text-amber-700 dark:text-amber-400">{formatMoney(seg.docBlockedAmount)}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Deuda vencida</span>
                          <span className="font-semibold text-red-600 dark:text-red-400">{formatMoney(seg.overdueAmount)}</span>
                        </div>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Tab 2: Operations */}
          <TabsContent value="operations" className="space-y-4">
            <Card>
              <CardHeader className="space-y-3 pb-4">
                <div className="flex flex-col md:flex-row gap-3 justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={opsSearch}
                      onChange={(e) => setOpsSearch(e.target.value)}
                      placeholder="Buscar venta, cliente, RUC o responsable..."
                      className="pl-9 rounded-xl"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(entityFilter || sellerFilter) && (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="rounded-full text-xs"
                        onClick={() => {
                          setEntityFilter(null)
                          setSellerFilter(null)
                        }}
                      >
                        <X className="h-3.5 w-3.5 mr-1" />
                        Quitar filtro ({entityFilter || sellerFilter})
                      </Button>
                    )}
                    {(
                      [
                        ["all", "Todas"],
                        ["below_margin", "Margen bajo"],
                        ["missing_cost", "Sin costo completo"],
                        ["doc_blocked", "Bloqueo documental"],
                        ["overdue", "Deuda vencida"],
                      ] as Array<[OpsFilter, string]>
                    ).map(([key, label]) => (
                      <Button
                        key={key}
                        size="sm"
                        variant={opsFilter === key ? "default" : "outline"}
                        onClick={() => setOpsFilter(key)}
                        className="rounded-full text-xs h-8"
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Venta / Cliente</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Ingresos</TableHead>
                      <TableHead className="text-right">Costo / Fuente</TableHead>
                      <TableHead className="text-right">Financ. (Días)</TableHead>
                      <TableHead className="text-right">Contrib. Neta</TableHead>
                      <TableHead className="text-right">vs Cotizado</TableHead>
                      <TableHead className="text-right">Acción</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedOps.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                          No hay operaciones que coincidan con los filtros seleccionados.
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedOps.map((op) => (
                        <TableRow key={op.saleId}>
                          <TableCell>
                            <p className="font-semibold text-sm">{op.saleNumber || op.saleId.slice(0, 8)}</p>
                            <p className="text-xs text-muted-foreground truncate max-w-[220px]">{op.entityName}</p>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`text-[11px] ${blockBadgeClass(op.lifecycle.blockKind)}`}>
                              {op.lifecycle.blockLabel}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-medium">{formatMoney(op.revenue)}</TableCell>
                          <TableCell className="text-right">
                            <p className="text-sm">{op.hasCompleteCost ? formatMoney(op.realizedCost) : "Incompleto"}</p>
                            <p className="text-[11px] text-muted-foreground">{COST_SOURCE_LABELS[op.costSource]}</p>
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            <p>{formatMoney(op.financingCost)}</p>
                            <p className="text-muted-foreground">{op.collectionDays}d</p>
                          </TableCell>
                          <TableCell className="text-right">
                            <p
                              className={`font-semibold text-sm ${
                                !op.hasCompleteCost
                                  ? "text-amber-600"
                                  : op.belowTargetMargin
                                    ? "text-red-600"
                                    : "text-emerald-700 dark:text-emerald-400"
                              }`}
                            >
                              {op.netContribution !== null ? formatMoney(op.netContribution) : "—"}
                            </p>
                            <p className="text-[11px] text-muted-foreground">{formatPct(op.netMarginPct)}</p>
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {op.marginVarianceVsQuote === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span className={op.marginVarianceVsQuote >= 0 ? "text-emerald-600 font-medium" : "text-red-600 font-medium"}>
                                {op.marginVarianceVsQuote >= 0 ? "+" : ""}
                                {formatMoney(op.marginVarianceVsQuote)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="outline" size="sm" className="rounded-lg h-8 text-xs" onClick={() => openDossier(op.saleId)}>
                              <FolderOpen className="h-3.5 w-3.5 mr-1 text-indigo-600" />
                              Expediente
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
                {filteredOperations.length > PAGE_SIZE && (
                  <div className="flex items-center justify-between border-t px-4 py-3 text-sm">
                    <span className="text-muted-foreground">
                      {(opsPage - 1) * PAGE_SIZE + 1}–{Math.min(opsPage * PAGE_SIZE, filteredOperations.length)} de {filteredOperations.length}
                    </span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={opsPage <= 1} onClick={() => setOpsPage((p) => p - 1)}>
                        Anterior
                      </Button>
                      <Button variant="outline" size="sm" disabled={opsPage >= totalOpsPages} onClick={() => setOpsPage((p) => p + 1)}>
                        Siguiente
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: Rankings */}
          <TabsContent value="rankings" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-indigo-600" /> Rentabilidad por Cliente
                </CardTitle>
                <CardDescription className="text-xs">Haz clic en un cliente para ver sus operaciones.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="text-right">Ingresos</TableHead>
                      <TableHead className="text-right">Margen Neto</TableHead>
                      <TableHead className="text-right">Vencido</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.byEntity.slice(0, 20).map((row) => (
                      <TableRow
                        key={row.entityKey}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => {
                          setSellerFilter(null)
                          setEntityFilter(row.entityKey)
                          setOpsFilter("all")
                          setActiveTab("operations")
                        }}
                      >
                        <TableCell>
                          <p className="font-medium text-sm truncate max-w-[210px]">{row.entityName}</p>
                          <p className="text-xs text-muted-foreground">{row.count} oper. · {row.clientKindLabel}</p>
                        </TableCell>
                        <TableCell className="text-right font-semibold">{formatMoney(row.revenue)}</TableCell>
                        <TableCell className="text-right">{formatPct(row.netMarginPct)}</TableCell>
                        <TableCell className="text-right text-red-600">{row.overdueAmount > 0 ? formatMoney(row.overdueAmount) : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="h-4 w-4 text-emerald-600" /> Rentabilidad por Vendedor
                </CardTitle>
                <CardDescription className="text-xs">Haz clic en un responsable para auditar sus operaciones.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Responsable</TableHead>
                      <TableHead className="text-right">Ingresos</TableHead>
                      <TableHead className="text-right">Margen Neto</TableHead>
                      <TableHead className="text-right">Alertas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.bySeller.map((row) => (
                      <TableRow
                        key={row.sellerName}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => {
                          setEntityFilter(null)
                          setSellerFilter(row.sellerName)
                          setOpsFilter("all")
                          setActiveTab("operations")
                        }}
                      >
                        <TableCell>
                          <p className="font-medium text-sm">{row.sellerName}</p>
                          <p className="text-xs text-muted-foreground">{row.count} oper.</p>
                        </TableCell>
                        <TableCell className="text-right font-semibold">{formatMoney(row.revenue)}</TableCell>
                        <TableCell className="text-right">{formatPct(row.netMarginPct)}</TableCell>
                        <TableCell className="text-right text-xs">
                          {row.belowTargetCount > 0 && (
                            <Badge variant="outline" className="border-red-200 text-red-700 mr-1">
                              {row.belowTargetCount} bajo
                            </Badge>
                          )}
                          {row.missingCostCount > 0 && (
                            <Badge variant="outline" className="border-amber-200 text-amber-700">
                              {row.missingCostCount} s/c
                            </Badge>
                          )}
                          {row.belowTargetCount === 0 && row.missingCostCount === 0 && "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 4: Exceptions */}
          <TabsContent value="exceptions" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[
              {
                title: `Margen bajo umbral (< ${assumptions.minTargetMarginPct}%)`,
                items: summary.exceptions.belowMarginThreshold,
                badge: (op: OperationProfitability) => formatPct(op.netMarginPct),
                tone: "text-red-600",
                empty: "No hay operaciones con margen bajo el objetivo.",
              },
              {
                title: "Bloqueo Documental (no vencido)",
                items: summary.exceptions.docBlockedReceivables,
                badge: (op: OperationProfitability) => op.lifecycle.responsibleArea,
                tone: "text-amber-700 dark:text-amber-400",
                empty: "No hay cartera detenida por documentación.",
              },
              {
                title: "Deuda Vencida Real",
                items: summary.exceptions.overdueReceivables,
                badge: (op: OperationProfitability) => `${op.collectionDays}d`,
                tone: "text-red-600",
                empty: "No hay deuda vencida con documentación completa.",
              },
              {
                title: "Costos Faltantes / Incompletos",
                items: summary.exceptions.missingCostData,
                badge: (op: OperationProfitability) => `${op.missingCostItems} línea(s)`,
                tone: "text-slate-600 dark:text-slate-300",
                empty: "Todas las operaciones activas cuentan con costo completo.",
              },
            ].map((panel) => (
              <Card key={panel.title}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {panel.title} ({panel.items.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 max-h-[340px] overflow-y-auto">
                  {panel.items.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">{panel.empty}</p>
                  ) : (
                    panel.items.slice(0, 20).map((op) => (
                      <div key={op.saleId} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium truncate">
                            {op.saleNumber || op.saleId.slice(0, 8)} · {op.entityName}
                          </p>
                          <p className={`text-xs ${panel.tone}`}>
                            {formatMoney(op.revenue)} · {panel.badge(op)}
                          </p>
                        </div>
                        <Button variant="outline" size="sm" className="h-7 text-xs shrink-0" onClick={() => openDossier(op.saleId)}>
                          Expediente
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </Workbench>

      <OperationDossierDialog
        saleId={dossierSaleId}
        open={dossierOpen}
        onOpenChange={setDossierOpen}
      />
    </div>
  )
}
