"use client"

import { Workbench } from "@/components/ui/workbench"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  Clock,
  Download,
  RefreshCw,
  Search,
  ShoppingCart,
  Target,
  TrendingUp,
  Users,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import {
  buildCommercialIntelligenceExportRows,
  type CommercialIntelligenceSummary,
  type FollowUpHealth,
  type MarketPriceBenchmark,
} from "@/lib/commercial-intelligence"
import {
  readCommercialIntelligenceDataset,
  readMarketPriceReference,
} from "@/lib/commercial-intelligence-reads"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type EntityFilter = "all" | "opportunity" | "at_risk" | "never_contacted"

function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `S/ ${value.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `${value.toFixed(1)}%`
}

function followUpBadge(status: FollowUpHealth, days: number | null) {
  switch (status) {
    case "active":
      return (
        <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px]">
          Activo ({days ?? 0}d)
        </Badge>
      )
    case "cooling":
      return (
        <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800 text-[11px]">
          Por enfriar ({days ?? 0}d)
        </Badge>
      )
    case "at_risk":
      return (
        <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700 text-[11px]">
          En riesgo ({days ?? 0}d)
        </Badge>
      )
    default:
      return (
        <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600 text-[11px]">
          Sin contacto
        </Badge>
      )
  }
}

export default function CommercialIntelligencePage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const { canAccessCommercialIntelligence } = getCommercialPermissions(user?.role, user?.departments?.name)

  const companyToUse =
    user?.role === "admin"
      ? selectedCompany
      : user?.company_id
        ? { id: user.company_id, name: (user as any).company_name || selectedCompany?.name || "Tu empresa" }
        : null
  const companyId = companyToUse?.id ?? null

  const validYears = fiscalYears()
  const [persistedYear, setSelectedYear] = usePersistedState<string>(
    "intelligence.year",
    fiscalYear(),
    user?.id,
    companyId,
  )
  const selectedYear =
    persistedYear === "all" || validYears.includes(persistedYear) ? persistedYear : fiscalYear()

  const [summary, setSummary] = useState<Awaited<ReturnType<typeof readCommercialIntelligenceDataset>> | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [exporting, setExporting] = useState(false)

  const [entityFilter, setEntityFilter] = useState<EntityFilter>("all")
  const [entitySearch, setEntitySearch] = useState("")

  // Comparador de precios Perú Compras
  const [benchTerm, setBenchTerm] = useState("")
  const [benchBrand, setBenchBrand] = useState("")
  const [benchDept, setBenchDept] = useState("")
  const [benchDays, setBenchDays] = useState("180")
  const [benchmark, setBenchmark] = useState<MarketPriceBenchmark | null>(null)
  const [benchLoading, setBenchLoading] = useState(false)

  useEffect(() => {
    if (!canAccessCommercialIntelligence || !companyId) {
      setSummary(null)
      return
    }
    const controller = new AbortController()
    setSummary(null)
    setLoading(true)
    setError(null)
    readCommercialIntelligenceDataset(companyId, selectedYear, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSummary(data)
      })
      .catch((err: any) => {
        if (!controller.signal.aborted) {
          console.error("Error cargando inteligencia comercial:", err)
          setError(err?.message || "No se pudo cargar la inteligencia comercial.")
          setSummary(null)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [canAccessCommercialIntelligence, companyId, selectedYear, revision])

  const filteredEntities = useMemo(() => {
    if (!summary) return []
    const q = entitySearch.trim().toLowerCase()
    return summary.byEntity.filter((e) => {
      if (entityFilter === "opportunity" && !e.hasMarketOpportunity) return false
      if (entityFilter === "at_risk" && e.followUpStatus !== "at_risk") return false
      if (entityFilter === "never_contacted" && e.followUpStatus !== "never_contacted") return false
      if (q && !`${e.entityName} ${e.entityRuc}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [summary, entityFilter, entitySearch])

  const handleExport = async () => {
    if (!summary) return
    setExporting(true)
    try {
      const XLSX = await import("xlsx")
      const rows = buildCommercialIntelligenceExportRows(summary)
      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, "Inteligencia Comercial")
      XLSX.writeFile(wb, `inteligencia_comercial_atlas_${selectedYear}_${new Date().toISOString().slice(0, 10)}.xlsx`)
      toast.success("Reporte de inteligencia comercial exportado a Excel")
    } catch (err: any) {
      toast.error("Error al exportar Excel: " + (err?.message || "Error inesperado"))
    } finally {
      setExporting(false)
    }
  }

  const handleRunBenchmark = async (e: React.FormEvent) => {
    e.preventDefault()
    if (benchTerm.trim().length < 2 && benchBrand.trim().length < 2) {
      toast.info("Ingresa al menos un término de ficha/producto o marca.")
      return
    }
    setBenchLoading(true)
    try {
      const res = await readMarketPriceReference({
        searchTerm: benchTerm,
        brand: benchBrand || undefined,
        department: benchDept || undefined,
        maxDays: benchDays === "all" ? undefined : Number(benchDays),
      })
      setBenchmark(res)
    } catch {
      toast.error("No se pudo consultar el comparador de precios.")
      setBenchmark(null)
    } finally {
      setBenchLoading(false)
    }
  }

  if (!canAccessCommercialIntelligence) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-6">
        <Card className="max-w-md w-full text-center p-6">
          <CardHeader>
            <div className="mx-auto p-3 rounded-full bg-red-100 dark:bg-red-900/30 w-fit mb-2">
              <AlertTriangle className="h-7 w-7 text-red-600 dark:text-red-400" />
            </div>
            <CardTitle>Acceso restringido</CardTitle>
            <CardDescription>
              El módulo de Inteligencia Comercial está disponible para Ventas, Jefatura de Ventas, Acuerdos Marco, Operaciones, Administración y Gerencia.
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
              Elige una empresa activa para analizar conversión de cotizaciones, CRM y precios de Perú Compras.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const kpis = summary?.kpis

  return (
    <div className="min-w-0 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-foreground atlas-heading">
            <BarChart3 className="h-8 w-8 text-primary" />
            Inteligencia Comercial
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Embudo de conversión real, motivos de pérdida, clientes sin seguimiento y comparador de precios de Perú Compras.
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
            onClick={handleExport}
            disabled={!!summary?.restrictedSources?.length || loading || exporting || !summary}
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

      {!!summary?.restrictedSources?.length && (
        <p role="alert" className="rounded-xl border border-amber-500 p-4">
          Resultados parciales. Tu perfil no tiene acceso a {summary.restrictedSources.join(", ")}.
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
      <Workbench title="Indicadores comerciales" mode="report" summary={
        <div className="atlas-metrics">
            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-emerald-600" /> Win Rate Global
                </p>
                {loading ? <Skeleton className="h-7 w-24" /> : (
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                    {formatPct(kpis?.winRatePct)}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Ciclo prom.: {kpis?.avgConversionDays !== null && kpis?.avgConversionDays !== undefined ? `${kpis.avgConversionDays} días` : "—"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-indigo-600" /> Cotizado vs Convertido
                </p>
                {loading ? <Skeleton className="h-7 w-28" /> : (
                  <p className="text-xl font-bold">{formatMoney(kpis?.convertedAmount)}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  de {formatMoney(kpis?.totalQuotedAmount)} cotizados
                </p>
              </CardContent>
            </Card>

            <Card className="border-emerald-200/80 dark:border-emerald-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <ShoppingCart className="h-3.5 w-3.5" /> Aprobadas sin Venta
                </p>
                {loading ? <Skeleton className="h-7 w-24" /> : (
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                    {kpis?.approvedNotConvertedCount ?? 0} cotiz.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {formatMoney(kpis?.approvedNotConvertedAmount ?? 0)} listas para cerrar
                </p>
              </CardContent>
            </Card>

            <Card className="border-amber-200/80 dark:border-amber-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Por Vencer (≤5d)
                </p>
                {loading ? <Skeleton className="h-7 w-20" /> : (
                  <p className="text-xl font-bold text-amber-700 dark:text-amber-400">
                    {kpis?.expiringCount ?? 0}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Alertas marca pend.: {kpis?.pendingBrandAlertsCount ?? 0}
                </p>
              </CardContent>
            </Card>

            <Card className="border-indigo-200/80 dark:border-indigo-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Oportunidades CRM
                </p>
                {loading ? <Skeleton className="h-7 w-20" /> : (
                  <p className="text-xl font-bold text-primary">
                    {kpis?.marketOpportunityCount ?? 0}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Sin seguimiento / riesgo: {kpis?.atRiskClientsCount ?? 0}
                </p>
              </CardContent>
            </Card>
          </div>
      }>
        {/* Tabs */}
        <Tabs defaultValue="funnel" className="space-y-4">
          <TabsList className="grid grid-cols-2 sm:grid-cols-4 w-full sm:w-fit rounded-xl">
            <TabsTrigger value="funnel">Embudo y Conversión</TabsTrigger>
            <TabsTrigger value="dimensions">Vendedores y Marcas</TabsTrigger>
            <TabsTrigger value="crm">CRM y Alertas</TabsTrigger>
            <TabsTrigger value="benchmark">Precios Perú Compras</TabsTrigger>
          </TabsList>

          {/* Tab 1: Funnel */}
          <TabsContent value="funnel" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Embudo de Cotizaciones</CardTitle>
                  <CardDescription className="text-xs">
                    Aprobadas → Venta:{" "}
                    <strong>{formatPct(summary?.funnel.approvalToSalePct)}</strong> · Total evaluadas:{" "}
                    <strong>{summary?.funnel.totalQuotations ?? 0}</strong>
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-[260px]">
                  {loading ? (
                    <Skeleton className="h-full w-full" />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary?.funnel.stages ?? []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" name="Cotizaciones" fill="#6366F1" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Motivos de Pérdida / Vencimiento</CardTitle>
                  <CardDescription className="text-xs">Clasificados desde observaciones de cotizaciones cerradas.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  {!summary || summary.lossReasons.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      Sin cotizaciones rechazadas o vencidas en el periodo.
                    </p>
                  ) : (
                    summary.lossReasons.map((lr) => (
                      <div key={lr.reason} className="flex items-center justify-between rounded-lg border p-2.5">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{lr.reason}</p>
                          <p className="text-xs text-muted-foreground">{formatMoney(lr.amount)}</p>
                        </div>
                        <Badge variant="secondary">{lr.count}</Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="grid min-w-0 gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Aprobadas sin Convertir ({summary?.approvedNotConverted.length ?? 0})
                  </CardTitle>
                  <CardDescription className="text-xs">Cotizaciones aprobadas que aún no tienen venta registrada.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 max-h-[320px] overflow-y-auto">
                  {!summary || summary.approvedNotConverted.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">Todas las cotizaciones aprobadas ya fueron convertidas.</p>
                  ) : (
                    summary.approvedNotConverted.map((q) => (
                      <div key={q.quotationId} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            {q.quotationNumber || q.quotationId.slice(0, 8)} · {q.entityName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatMoney(q.amount)} · {q.ownerName}
                            {q.daysSinceQuote !== null ? ` · hace ${q.daysSinceQuote}d` : ""}
                          </p>
                        </div>
                        {q.quotationNumber && (
                          <Button asChild size="sm" className="h-8 text-xs shrink-0">
                            <Link href={`/sales?fromQuotation=${encodeURIComponent(q.quotationNumber)}`}>
                              Convertir <ArrowRight className="h-3 w-3 ml-1" />
                            </Link>
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Por Vencer o Sin Respuesta ({summary?.expiringQuotes.length ?? 0})
                  </CardTitle>
                  <CardDescription className="text-xs">Borradores o enviadas con vigencia en ≤5 días.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 max-h-[320px] overflow-y-auto">
                  {!summary || summary.expiringQuotes.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">Sin cotizaciones próximas a vencer.</p>
                  ) : (
                    summary.expiringQuotes.map((q) => (
                      <div key={q.quotationId} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            {q.quotationNumber || q.quotationId.slice(0, 8)} · {q.entityName}
                          </p>
                          <p className="text-xs text-amber-700 dark:text-amber-400">
                            {q.daysUntilExpiry !== null && q.daysUntilExpiry < 0
                              ? `Vencida hace ${Math.abs(q.daysUntilExpiry)}d`
                              : q.daysUntilExpiry === 0
                                ? "Vence hoy"
                                : `Vence en ${q.daysUntilExpiry}d`}{" "}
                            · {formatMoney(q.amount)}
                          </p>
                        </div>
                        <Button asChild variant="outline" size="sm" className="h-8 text-xs shrink-0">
                          <Link href="/quotations">Revisar</Link>
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Tab 2: Dimensions */}
          <TabsContent value="dimensions" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Conversión por Vendedor</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Vendedor</TableHead>
                      <TableHead className="text-right">Cotiz.</TableHead>
                      <TableHead className="text-right">Conv.</TableHead>
                      <TableHead className="text-right">Win Rate</TableHead>
                      <TableHead className="text-right">Convertido</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!summary || summary.bySeller.length === 0 ? (
                      <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Sin datos.</TableCell></TableRow>
                    ) : (
                      summary.bySeller.map((s) => (
                        <TableRow key={s.sellerName}>
                          <TableCell>
                            <p className="font-medium text-sm">{s.sellerName}</p>
                            <p className="text-xs text-muted-foreground">
                              Ciclo: {s.avgConversionDays !== null ? `${s.avgConversionDays}d` : "—"}
                            </p>
                          </TableCell>
                          <TableCell className="text-right">{s.totalQuotes}</TableCell>
                          <TableCell className="text-right">{s.convertedCount}</TableCell>
                          <TableCell className="text-right font-semibold">{formatPct(s.winRatePct)}</TableCell>
                          <TableCell className="text-right">{formatMoney(s.convertedAmount)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Conversión por Marca</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Marca</TableHead>
                      <TableHead className="text-right">Cotiz.</TableHead>
                      <TableHead className="text-right">Unid.</TableHead>
                      <TableHead className="text-right">Win Rate</TableHead>
                      <TableHead className="text-right">Cotizado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!summary || summary.byBrand.length === 0 ? (
                      <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Sin datos.</TableCell></TableRow>
                    ) : (
                      summary.byBrand.slice(0, 20).map((b) => (
                        <TableRow key={b.brandName}>
                          <TableCell className="font-medium text-sm">{b.brandName}</TableCell>
                          <TableCell className="text-right">{b.quotedCount}</TableCell>
                          <TableCell className="text-right">{b.quotedUnits}</TableCell>
                          <TableCell className="text-right font-semibold">{formatPct(b.winRatePct)}</TableCell>
                          <TableCell className="text-right">{formatMoney(b.quotedAmount)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: CRM & Alerts */}
          <TabsContent value="crm" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card className="lg:col-span-2">
                <CardHeader className="space-y-3 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base">Cruce CRM y Compras Públicas</CardTitle>
                    <Button asChild variant="outline" size="sm" className="rounded-xl">
                      <Link href="/sales/crm">Abrir CRM</Link>
                    </Button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 justify-between">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        value={entitySearch}
                        onChange={(e) => setEntitySearch(e.target.value)}
                        placeholder="Buscar entidad o RUC..."
                        className="pl-9 rounded-xl h-9"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ["all", "Todas"],
                          ["opportunity", "Oportunidad"],
                          ["at_risk", "Riesgo (>30d)"],
                          ["never_contacted", "Sin contacto"],
                        ] as Array<[EntityFilter, string]>
                      ).map(([k, label]) => (
                        <Button
                          key={k}
                          size="sm"
                          variant={entityFilter === k ? "default" : "outline"}
                          onClick={() => setEntityFilter(k)}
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
                        <TableHead>Entidad</TableHead>
                        <TableHead className="text-center">Seguimiento</TableHead>
                        <TableHead className="text-right">Cotiz. / Win</TableHead>
                        <TableHead className="text-right">Perú Compras</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredEntities.length === 0 ? (
                        <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Sin entidades para este filtro.</TableCell></TableRow>
                      ) : (
                        filteredEntities.slice(0, 30).map((e) => (
                          <TableRow key={e.entityKey}>
                            <TableCell>
                              <p className="font-medium text-sm truncate max-w-[230px]">
                                {e.entityName}
                                {e.hasMarketOpportunity && (
                                  <Badge variant="secondary" className="ml-2 text-[10px] bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200">
                                    Oportunidad
                                  </Badge>
                                )}
                              </p>
                              <p className="text-xs font-mono text-muted-foreground">{e.entityRuc}</p>
                            </TableCell>
                            <TableCell className="text-center">{followUpBadge(e.followUpStatus, e.daysSinceLastTouch)}</TableCell>
                            <TableCell className="text-right text-xs">
                              {e.totalQuotes} ({formatPct(e.winRatePct)})
                            </TableCell>
                            <TableCell className="text-right text-xs">
                              {e.openDataOrdersCount > 0 ? (
                                <>
                                  <p className="font-semibold">{formatMoney(e.openDataSpend)}</p>
                                  <p className="text-muted-foreground">{e.openDataOrdersCount} órd.</p>
                                </>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">Alertas de Marca</CardTitle>
                    <CardDescription className="text-xs">
                      {summary?.brandAlerts.pendingCount ?? 0} pend. · {summary?.brandAlerts.observedCount ?? 0} obs.
                    </CardDescription>
                  </div>
                  <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                    <Link href="/open-data/brand-alerts">Ver todas</Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2 max-h-[380px] overflow-y-auto">
                  {!summary || summary.brandAlerts.activeAlerts.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">No hay alertas de marca activas.</p>
                  ) : (
                    summary.brandAlerts.activeAlerts.map((a) => (
                      <div key={a.id} className="rounded-lg border p-2.5 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{a.brand_name || "Marca"}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {a.status === "observed" ? "Observada" : "Pendiente"}
                          </Badge>
                        </div>
                        <p className="font-mono text-muted-foreground">{a.orden_electronica || "Sin orden"}</p>
                        {a.razon_social_proveedor && (
                          <p className="truncate text-muted-foreground">{a.razon_social_proveedor}</p>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Tab 4: Market Price Benchmark */}
          <TabsContent value="benchmark" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Comparador de Precios · Perú Compras</CardTitle>
                <CardDescription className="text-xs">
                  Consulta bajo demanda por ficha/producto, marca, departamento de destino y antigüedad para calibrar tus ofertas.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <form onSubmit={handleRunBenchmark} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                  <div className="space-y-1.5 lg:col-span-2">
                    <Label htmlFor="bench-term">Producto o ficha</Label>
                    <Input
                      id="bench-term"
                      value={benchTerm}
                      onChange={(e) => setBenchTerm(e.target.value)}
                      placeholder="Ej. laptop, monitor, escritorio..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bench-brand">Marca (opcional)</Label>
                    <Input
                      id="bench-brand"
                      value={benchBrand}
                      onChange={(e) => setBenchBrand(e.target.value)}
                      placeholder="Ej. Marca Principal"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bench-dept">Departamento (opcional)</Label>
                    <Input
                      id="bench-dept"
                      value={benchDept}
                      onChange={(e) => setBenchDept(e.target.value)}
                      placeholder="Ej. LIMA"
                    />
                  </div>
                  <div className="flex gap-2 items-end">
                    <Select value={benchDays} onValueChange={setBenchDays}>
                      <SelectTrigger className="w-[95px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="90">90d</SelectItem>
                        <SelectItem value="180">180d</SelectItem>
                        <SelectItem value="365">365d</SelectItem>
                        <SelectItem value="all">Todo</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button type="submit" disabled={benchLoading} className="flex-1">
                      {benchLoading ? "Buscando..." : "Comparar"}
                    </Button>
                  </div>
                </form>

                {benchmark && (
                  <div className="space-y-4">
                    {benchmark.sampleSize === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-6 rounded-xl border border-dashed">
                        No se encontraron órdenes comparables en Perú Compras con esos filtros.
                      </p>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
                          <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Mínimo</p><p className="font-bold">{formatMoney(benchmark.min)}</p></div>
                          <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Percentil 25</p><p className="font-bold">{formatMoney(benchmark.p25)}</p></div>
                          <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 dark:border-indigo-900 dark:bg-indigo-950/30 p-3"><p className="text-xs text-primary">Mediana</p><p className="font-bold text-indigo-800 dark:text-indigo-200">{formatMoney(benchmark.median)}</p></div>
                          <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Percentil 75</p><p className="font-bold">{formatMoney(benchmark.p75)}</p></div>
                          <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Máximo</p><p className="font-bold">{formatMoney(benchmark.max)}</p></div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>Muestra: <strong>{benchmark.sampleSize}</strong> órdenes</span>
                          <span>· {benchmark.totalUnits} unidades</span>
                          <span>· {benchmark.distinctEntities} entidades</span>
                          {benchmark.oldestDate && benchmark.latestDate && (
                            <span>· Corte: {benchmark.oldestDate.slice(0, 10)} a {benchmark.latestDate.slice(0, 10)}</span>
                          )}
                          {benchmark.lowSampleWarning && (
                            <Badge variant="outline" className="border-amber-200 text-amber-800">
                              Muestra reducida (&lt;5 órdenes)
                            </Badge>
                          )}
                        </div>

                        <div className="overflow-x-auto rounded-xl border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Fecha</TableHead>
                                <TableHead>Entidad / Dep.</TableHead>
                                <TableHead>Ficha / Marca</TableHead>
                                <TableHead className="text-right">Cant.</TableHead>
                                <TableHead className="text-right">Precio Unit.</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {benchmark.comparableEntries.map((row) => (
                                <TableRow key={row.id}>
                                  <TableCell className="text-xs whitespace-nowrap">{row.fecha_publicacion?.slice(0, 10) || "—"}</TableCell>
                                  <TableCell className="text-xs">
                                    <p className="font-medium truncate max-w-[200px]">{row.razon_social_entidad || row.ruc_entidad || "—"}</p>
                                    <p className="text-muted-foreground">{row.dep_entrega || "—"}</p>
                                  </TableCell>
                                  <TableCell className="text-xs">
                                    <p className="truncate max-w-[260px]">{row.descripcion_ficha_producto || "—"}</p>
                                    <p className="text-muted-foreground">{row.marca_ficha_producto || "—"}</p>
                                  </TableCell>
                                  <TableCell className="text-right text-xs">{row.cantidad_entrega ?? 0}</TableCell>
                                  <TableCell className="text-right font-semibold text-xs">{formatMoney(row.precio_unitario)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </Workbench>
    </div>
  )
}
