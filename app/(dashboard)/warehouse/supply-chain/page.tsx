"use client"

import { Workbench } from "@/components/ui/workbench"
import { Fragment, useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  Boxes,
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FolderOpen,
  PackageCheck,
  RefreshCw,
  Search,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react"
import { toast } from "sonner"

import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { getCommercialPermissions, getDeliveryStatusLabel } from "@/lib/role-capabilities"
import {
  buildPurchasePlanExportRows,
  type DispatchOrderRow,
  type ProductAvailabilityRow,
  type SupplyChainSummary,
} from "@/lib/supply-chain"
import { readSupplyChainDataset } from "@/lib/supply-chain-reads"
import { OperationDossierDialog } from "@/components/operations/operation-dossier-dialog"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const PAGE_SIZE = 25

type StockFilter = "all" | "critical" | "low" | "reserved"
type QueueFilter = "all" | "overdue" | "due_today" | "no_delivery" | "pending_signed_guide" | "stock_risk"

function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `S/ ${value.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatDate(value?: string | null): string {
  if (!value) return "—"
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" })
}

function riskBadge(row: ProductAvailabilityRow) {
  if (row.riskLevel === "critical_shortage") {
    return (
      <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300 text-[11px]">
        Faltante ({row.netShortage})
      </Badge>
    )
  }
  if (row.riskLevel === "low_available") {
    return (
      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300 text-[11px]">
        Bajo mínimo
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300 text-[11px]">
      Disponible
    </Badge>
  )
}

function dispatchQueueBadge(row: DispatchOrderRow) {
  switch (row.queue) {
    case "overdue":
      return (
        <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300 text-[11px]">
          Atrasado ({Math.abs(row.daysUntilDeadline ?? 0)}d)
        </Badge>
      )
    case "due_today":
      return (
        <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300 text-[11px]">
          Vence hoy
        </Badge>
      )
    case "due_soon":
      return (
        <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-300 text-[11px]">
          En {row.daysUntilDeadline}d
        </Badge>
      )
    case "no_delivery":
      return (
        <Badge variant="outline" className="border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950/30 dark:text-orange-300 text-[11px]">
          Sin entrega
        </Badge>
      )
    case "pending_signed_guide":
      return (
        <Badge variant="outline" className="border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-800 dark:bg-purple-950/30 dark:text-purple-300 text-[11px]">
          Guía pendiente
        </Badge>
      )
    default:
      return (
        <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300 text-[11px]">
          En plazo
        </Badge>
      )
  }
}

export default function SupplyChainPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const { canAccessSupplyChain } = getCommercialPermissions(user?.role, user?.departments?.name)

  const companyToUse =
    user?.role === "admin"
      ? selectedCompany
      : user?.company_id
        ? { id: user.company_id, name: (user as any).company_name || selectedCompany?.name || "Tu empresa" }
        : null
  const companyId = companyToUse?.id ?? null

  const [summary, setSummary] = useState<Awaited<ReturnType<typeof readSupplyChainDataset>> | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [exporting, setExporting] = useState(false)

  const [stockSearch, setStockSearch] = useState("")
  const [stockFilter, setStockFilter] = useState<StockFilter>("all")
  const [stockPage, setStockPage] = useState(1)
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null)

  const [supplierFilter, setSupplierFilter] = useState<string>("all")
  const [expandedSupplierKey, setExpandedSupplierKey] = useState<string | null>(null)
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all")

  const [dossierSaleId, setDossierSaleId] = useState<string | null>(null)
  const [dossierOpen, setDossierOpen] = useState(false)

  const openDossier = useCallback((saleId: string) => {
    setDossierSaleId(saleId)
    setDossierOpen(true)
  }, [])

  useEffect(() => {
    if (!canAccessSupplyChain || !companyId) {
      setSummary(null)
      return
    }
    const controller = new AbortController()
    setSummary(null)
    setLoading(true)
    setError(null)
    readSupplyChainDataset(companyId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSummary(data)
      })
      .catch((err: any) => {
        if (!controller.signal.aborted) {
          console.error("Error cargando compras y logística:", err)
          setError(err?.message || "No se pudo cargar la disponibilidad y proveedores.")
          setSummary(null)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [canAccessSupplyChain, companyId, revision])

  const filteredProducts = useMemo(() => {
    if (!summary) return []
    const q = stockSearch.trim().toLowerCase()
    return summary.products.filter((row) => {
      if (stockFilter === "critical" && row.riskLevel !== "critical_shortage") return false
      if (stockFilter === "low" && row.riskLevel !== "low_available") return false
      if (stockFilter === "reserved" && row.reservedStock <= 0) return false
      if (q) {
        const hay = [row.code, row.name, row.brandName ?? "", row.lastSupplier ?? ""].join(" ").toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [summary, stockSearch, stockFilter])

  useEffect(() => {
    setStockPage(1)
  }, [stockSearch, stockFilter, companyId])

  const totalStockPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE))
  const paginatedProducts = filteredProducts.slice((stockPage - 1) * PAGE_SIZE, stockPage * PAGE_SIZE)

  const planSuppliers = useMemo(() => {
    if (!summary) return []
    return Array.from(
      new Set(summary.purchasePlan.map((p) => p.lastSupplier).filter(Boolean) as string[]),
    ).sort((a, b) => a.localeCompare(b))
  }, [summary])

  const filteredPurchasePlan = useMemo(() => {
    if (!summary) return []
    if (supplierFilter === "all") return summary.purchasePlan
    if (supplierFilter === "none") return summary.purchasePlan.filter((p) => !p.lastSupplier)
    return summary.purchasePlan.filter((p) => p.lastSupplier === supplierFilter)
  }, [summary, supplierFilter])

  const filteredDispatches = useMemo(() => {
    if (!summary) return []
    return summary.dispatches.filter((d) => {
      if (queueFilter === "all") return true
      if (queueFilter === "stock_risk") return d.hasStockShortage
      return d.queue === queueFilter
    })
  }, [summary, queueFilter])

  const handleExportPlan = async () => {
    if (!filteredPurchasePlan.length) return
    setExporting(true)
    try {
      const XLSX = await import("xlsx")
      const rows = buildPurchasePlanExportRows(filteredPurchasePlan)
      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, "Plan de Compras")
      XLSX.writeFile(wb, `plan_compras_atlas_${new Date().toISOString().slice(0, 10)}.xlsx`)
      toast.success("Plan de compras exportado a Excel")
    } catch (err: any) {
      toast.error("Error al exportar Excel: " + (err?.message || "Error inesperado"))
    } finally {
      setExporting(false)
    }
  }

  if (!canAccessSupplyChain) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-6">
        <Card className="max-w-md w-full text-center p-6">
          <CardHeader>
            <div className="mx-auto p-3 rounded-full bg-red-100 dark:bg-red-900/30 w-fit mb-2">
              <AlertTriangle className="h-7 w-7 text-red-600 dark:text-red-400" />
            </div>
            <CardTitle>Acceso restringido</CardTitle>
            <CardDescription>
              El módulo de Compras, Proveedores y Logística está disponible para Almacén, Logística, Operaciones, Administración, Contabilidad, Acuerdos Marco y Jefatura.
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
              Elige una empresa activa para consultar disponibilidad prometible, faltantes, proveedores y cola de despachos.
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
            <ShoppingCart className="h-8 w-8 text-primary" />
            Compras, Proveedores y Logística
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Stock físico vs reservado vs disponible prometible (ATP), plan de reposición por proveedor y SLA de despachos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/warehouse/inventory">
              <Boxes className="h-4 w-4 mr-2" />
              Inventario
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/sales/kanban">
              <Truck className="h-4 w-4 mr-2" />
              Kanban
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleExportPlan}
            disabled={!!summary?.restrictedSources?.length || loading || exporting || filteredPurchasePlan.length === 0}
            className="rounded-xl"
          >
            <Download className="h-4 w-4 mr-2" />
            {exporting ? "Exportando..." : "Plan Compras"}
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
      <Workbench title="Abastecimiento" mode="report" summary={
        <div className="atlas-metrics">
            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <PackageCheck className="h-3.5 w-3.5 text-emerald-600" /> Disponible Prometible
                </p>
                {loading ? <Skeleton className="h-7 w-24" /> : (
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                    {kpis?.totalAvailableUnits ?? 0} unid.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Físico: {kpis?.totalPhysicalUnits ?? 0} unid. · {kpis?.totalActiveSkus ?? 0} SKUs
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Boxes className="h-3.5 w-3.5 text-indigo-600" /> Reservado (Abiertos)
                </p>
                {loading ? <Skeleton className="h-7 w-24" /> : (
                  <p className="text-xl font-bold text-primary">
                    {kpis?.totalReservedUnits ?? 0} unid.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Lotes pend. ingreso: {kpis?.totalPendingLotUnits ?? 0} unid.
                </p>
              </CardContent>
            </Card>

            <Card className="border-red-200/80 dark:border-red-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" /> Faltantes Comprometidos
                </p>
                {loading ? <Skeleton className="h-7 w-24" /> : (
                  <p className="text-xl font-bold text-red-600 dark:text-red-400">
                    {kpis?.criticalShortageSkus ?? 0} SKUs ({kpis?.totalShortageUnits ?? 0} u.)
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Inversión sug.: {formatMoney(kpis?.estimatedRestockBudget ?? 0)}
                </p>
              </CardContent>
            </Card>

            <Card className="border-amber-200/80 dark:border-amber-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Cola Logística Crítica
                </p>
                {loading ? <Skeleton className="h-7 w-24" /> : (
                  <p className="text-xl font-bold text-amber-700 dark:text-amber-400">
                    {(kpis?.overdueDispatchesCount ?? 0) + (kpis?.dueTodayDispatchesCount ?? 0)} pedidos
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  SLA a tiempo: {kpis?.onTimeDeliveryRatePct !== null && kpis?.onTimeDeliveryRatePct !== undefined ? `${kpis.onTimeDeliveryRatePct.toFixed(1)}%` : "Sin datos"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-sky-600" /> Proveedores Activos
                </p>
                {loading ? <Skeleton className="h-7 w-24" /> : (
                  <p className="text-xl font-bold">{kpis?.activeSuppliersCount ?? 0}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Compras: {formatMoney(kpis?.totalPurchaseSpend ?? 0)}
                </p>
              </CardContent>
            </Card>
          </div>
      }>
        {/* Tabs */}
        <Tabs defaultValue="availability" className="space-y-4">
          <TabsList className="grid grid-cols-2 sm:grid-cols-4 w-full sm:w-fit rounded-xl">
            <TabsTrigger value="availability">Disponibilidad (ATP)</TabsTrigger>
            <TabsTrigger value="purchase-plan">Plan de Compras ({kpis?.recommendedPurchaseSkus ?? 0})</TabsTrigger>
            <TabsTrigger value="suppliers">Proveedores ({summary?.suppliers.length ?? 0})</TabsTrigger>
            <TabsTrigger value="dispatches">Cola Logística ({summary?.dispatches.length ?? 0})</TabsTrigger>
          </TabsList>

          {/* Tab 1: ATP */}
          <TabsContent value="availability" className="space-y-4">
            <Card>
              <CardHeader className="pb-4 space-y-3">
                <div className="flex flex-col md:flex-row gap-3 justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={stockSearch}
                      onChange={(e) => setStockSearch(e.target.value)}
                      placeholder="Buscar por código, producto, marca o proveedor..."
                      className="pl-9 rounded-xl"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["all", "Todos"],
                        ["critical", "Faltante crítico"],
                        ["low", "Bajo mínimo"],
                        ["reserved", "Con reservas"],
                      ] as Array<[StockFilter, string]>
                    ).map(([key, label]) => (
                      <Button
                        key={key}
                        size="sm"
                        variant={stockFilter === key ? "default" : "outline"}
                        onClick={() => setStockFilter(key)}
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
                      <TableHead>Producto</TableHead>
                      <TableHead className="text-right">Físico</TableHead>
                      <TableHead className="text-right">Reservado</TableHead>
                      <TableHead className="text-right">Lotes Pend.</TableHead>
                      <TableHead className="text-right">Disponible (ATP)</TableHead>
                      <TableHead className="text-right">Mínimo</TableHead>
                      <TableHead className="text-center">Estado</TableHead>
                      <TableHead>Último Proveedor</TableHead>
                      <TableHead className="text-right">Pedidos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                          Calculando disponibilidad prometible...
                        </TableCell>
                      </TableRow>
                    ) : paginatedProducts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                          No hay productos que coincidan con los filtros.
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedProducts.map((row) => (
                        <Fragment key={row.productId}>
                          <TableRow>
                            <TableCell>
                              <p className="font-medium text-sm">{row.name}</p>
                              <p className="text-xs font-mono text-muted-foreground">
                                {row.code}{row.brandName ? ` · ${row.brandName}` : ""}
                              </p>
                            </TableCell>
                            <TableCell className="text-right font-medium">{row.physicalStock}</TableCell>
                            <TableCell className="text-right text-primary font-medium">
                              {row.reservedStock}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">{row.pendingLotStock}</TableCell>
                            <TableCell className="text-right font-bold">{row.availableToPromise}</TableCell>
                            <TableCell className="text-right text-muted-foreground">{row.minimumStock}</TableCell>
                            <TableCell className="text-center">{riskBadge(row)}</TableCell>
                            <TableCell className="text-xs max-w-[160px] truncate">
                              {row.lastSupplier || "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              {row.committedSales.length > 0 ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() =>
                                    setExpandedProductId(expandedProductId === row.productId ? null : row.productId)
                                  }
                                >
                                  {row.committedSales.length}
                                  {expandedProductId === row.productId ? (
                                    <ChevronUp className="h-3.5 w-3.5 ml-1" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5 ml-1" />
                                  )}
                                </Button>
                              ) : (
                                <span className="text-xs text-muted-foreground">0</span>
                              )}
                            </TableCell>
                          </TableRow>
                          {expandedProductId === row.productId && (
                            <TableRow className="bg-muted/30">
                              <TableCell colSpan={9} className="p-3">
                                <div className="space-y-1.5 text-xs">
                                  <p className="font-semibold text-muted-foreground">
                                    Pedidos abiertos comprometiendo {row.code}:
                                  </p>
                                  {row.committedSales.map((cs) => (
                                    <div key={cs.saleId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card border px-3 py-2">
                                      <div>
                                        <span className="font-mono font-semibold mr-2">{cs.saleNumber || cs.saleId.slice(0, 8)}</span>
                                        <span>{cs.entityName}</span>
                                        <span className="ml-2 text-muted-foreground">· {cs.quantity} unid.</span>
                                        {cs.deliveryEndDate && (
                                          <span className={`ml-2 ${cs.isOverdue ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
                                            · Límite {formatDate(cs.deliveryEndDate)}
                                          </span>
                                        )}
                                      </div>
                                      <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => openDossier(cs.saleId)}>
                                        <FolderOpen className="h-3 w-3 mr-1" /> Expediente
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      ))
                    )}
                  </TableBody>
                </Table>
                {filteredProducts.length > PAGE_SIZE && (
                  <div className="flex items-center justify-between border-t px-4 py-3 text-sm">
                    <span className="text-muted-foreground">
                      {(stockPage - 1) * PAGE_SIZE + 1}–{Math.min(stockPage * PAGE_SIZE, filteredProducts.length)} de {filteredProducts.length}
                    </span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={stockPage <= 1} onClick={() => setStockPage((p) => p - 1)}>
                        Anterior
                      </Button>
                      <Button variant="outline" size="sm" disabled={stockPage >= totalStockPages} onClick={() => setStockPage((p) => p + 1)}>
                        Siguiente
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 2: Purchase Plan */}
          <TabsContent value="purchase-plan" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Plan Sugerido de Compras y Reposición</CardTitle>
                  <CardDescription className="text-xs">
                    Inversión estimada filtrada:{" "}
                    <strong>{formatMoney(filteredPurchasePlan.reduce((s, r) => s + r.estimatedRestockCost, 0))}</strong>
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                    <SelectTrigger className="w-[220px] rounded-xl">
                      <SelectValue placeholder="Filtrar proveedor" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos los proveedores</SelectItem>
                      <SelectItem value="none">Sin proveedor previo</SelectItem>
                      {planSuppliers.map((sup) => (
                        <SelectItem key={sup} value={sup}>
                          {sup}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button asChild variant="outline" size="sm" className="rounded-xl">
                    <Link href="/warehouse/inventory">Registrar Ingreso</Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead className="text-center">Prioridad</TableHead>
                      <TableHead className="text-right">Déficit</TableHead>
                      <TableHead className="text-right">Compra Sugerida</TableHead>
                      <TableHead>Último Proveedor</TableHead>
                      <TableHead className="text-right">Últ. Costo</TableHead>
                      <TableHead className="text-right">Inversión Est.</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPurchasePlan.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                          No hay SKUs que requieran compra o reposición con este filtro.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredPurchasePlan.map((row) => (
                        <TableRow key={row.productId}>
                          <TableCell>
                            <p className="font-medium text-sm">{row.name}</p>
                            <p className="text-xs font-mono text-muted-foreground">{row.code}</p>
                          </TableCell>
                          <TableCell className="text-center">{riskBadge(row)}</TableCell>
                          <TableCell className="text-right text-red-600 font-semibold">{row.netShortage}</TableCell>
                          <TableCell className="text-right font-bold">{row.recommendedPurchaseQty}</TableCell>
                          <TableCell className="text-xs">{row.lastSupplier || "Sin registro"}</TableCell>
                          <TableCell className="text-right text-xs">
                            {formatMoney(row.lastPurchasePrice ?? row.catalogCost)}
                          </TableCell>
                          <TableCell className="text-right font-semibold">{formatMoney(row.estimatedRestockCost)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: Suppliers */}
          <TabsContent value="suppliers" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Análisis de Proveedores (Entradas de Almacén)</CardTitle>
                <CardDescription className="text-xs">
                  Haz clic en un proveedor para revisar los productos comprados y la variación de precio entre sus dos últimas compras.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Proveedor</TableHead>
                      <TableHead className="text-right">Entradas</TableHead>
                      <TableHead className="text-right">O/C Únicas</TableHead>
                      <TableHead className="text-right">SKUs</TableHead>
                      <TableHead className="text-right">Unidades</TableHead>
                      <TableHead className="text-right">Gasto Total</TableHead>
                      <TableHead>Última Compra</TableHead>
                      <TableHead className="text-center">Faltantes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!summary || summary.suppliers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                          Aún no hay entradas de compra registradas en el almacén.
                        </TableCell>
                      </TableRow>
                    ) : (
                      summary.suppliers.map((sup) => (
                        <Fragment key={sup.supplierKey}>
                          <TableRow
                            className="cursor-pointer hover:bg-muted/50"
                            onClick={() =>
                              setExpandedSupplierKey(
                                expandedSupplierKey === sup.supplierKey ? null : sup.supplierKey,
                              )
                            }
                          >
                            <TableCell className="font-medium text-sm">{sup.supplierName}</TableCell>
                            <TableCell className="text-right">{sup.purchaseCount}</TableCell>
                            <TableCell className="text-right">{sup.distinctOrdersCount}</TableCell>
                            <TableCell className="text-right">{sup.distinctProductsCount}</TableCell>
                            <TableCell className="text-right">{sup.totalUnits}</TableCell>
                            <TableCell className="text-right font-semibold">{formatMoney(sup.totalSpend)}</TableCell>
                            <TableCell className="text-xs">{formatDate(sup.lastPurchaseDate)}</TableCell>
                            <TableCell className="text-center">
                              {sup.activeShortageCount > 0 ? (
                                <Badge variant="outline" className="border-red-200 text-red-700 text-[11px]">
                                  {sup.activeShortageCount}
                                </Badge>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                          </TableRow>
                          {expandedSupplierKey === sup.supplierKey && (
                            <TableRow className="bg-muted/30">
                              <TableCell colSpan={8} className="p-3">
                                <div className="space-y-1.5 text-xs">
                                  {sup.products.map((sp) => (
                                    <div key={sp.productId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card border px-3 py-2">
                                      <div>
                                        <span className="font-mono font-semibold mr-2">{sp.productCode}</span>
                                        <span>{sp.productName}</span>
                                        <span className="ml-2 text-muted-foreground">({sp.totalUnits} unid.)</span>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <span>Último: <strong>{formatMoney(sp.lastUnitPrice)}</strong></span>
                                        {sp.priceChangePct !== null && (
                                          <Badge
                                            variant="outline"
                                            className={
                                              sp.priceChangePct > 0
                                                ? "border-red-200 text-red-700 text-[10px]"
                                                : sp.priceChangePct < 0
                                                  ? "border-emerald-200 text-emerald-700 text-[10px]"
                                                  : "text-[10px]"
                                            }
                                          >
                                            {sp.priceChangePct > 0 ? "+" : ""}
                                            {sp.priceChangePct.toFixed(1)}%
                                          </Badge>
                                        )}
                                        <span className="text-muted-foreground">{formatMoney(sp.totalSpend)}</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 4: Dispatches & SLA */}
          <TabsContent value="dispatches" className="space-y-4">
            <Card>
              <CardHeader className="pb-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">Cola Logística y Riesgo de Incumplimiento</CardTitle>
                    <CardDescription className="text-xs">
                      SLA histórico a tiempo:{" "}
                      <strong>
                        {kpis?.onTimeDeliveryRatePct !== null && kpis?.onTimeDeliveryRatePct !== undefined
                          ? `${kpis.onTimeDeliveryRatePct.toFixed(1)}% (${kpis.measuredDeliveriesCount} entregas medidas)`
                          : "Sin entregas con fecha real y estimada"}
                      </strong>
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["all", "Todos"],
                        ["overdue", `Atrasados (${kpis?.overdueDispatchesCount ?? 0})`],
                        ["due_today", `Hoy (${kpis?.dueTodayDispatchesCount ?? 0})`],
                        ["no_delivery", `Sin entrega (${kpis?.noDeliveryDispatchesCount ?? 0})`],
                        ["pending_signed_guide", `Guía pend. (${kpis?.pendingSignedGuideCount ?? 0})`],
                        ["stock_risk", `Riesgo stock (${kpis?.shortageAtRiskOrdersCount ?? 0})`],
                      ] as Array<[QueueFilter, string]>
                    ).map(([key, label]) => (
                      <Button
                        key={key}
                        size="sm"
                        variant={queueFilter === key ? "default" : "outline"}
                        onClick={() => setQueueFilter(key)}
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
                      <TableHead className="text-center">Prioridad</TableHead>
                      <TableHead>Estado Entrega</TableHead>
                      <TableHead>Fecha Límite</TableHead>
                      <TableHead>Riesgo Stock</TableHead>
                      <TableHead className="text-right">Acción</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDispatches.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                          No hay despachos pendientes en esta cola.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredDispatches.slice(0, 50).map((row) => (
                        <TableRow key={row.saleId}>
                          <TableCell>
                            <p className="font-semibold text-sm">{row.saleNumber || row.saleId.slice(0, 8)}</p>
                            <p className="text-xs text-muted-foreground truncate max-w-[240px]">{row.entityName}</p>
                          </TableCell>
                          <TableCell className="text-center">{dispatchQueueBadge(row)}</TableCell>
                          <TableCell className="text-xs">
                            {row.hasDeliveryRecord ? getDeliveryStatusLabel(row.deliveryStatus) : "Sin registro en Kanban"}
                            {row.trackingNumber && (
                              <p className="font-mono text-[11px] text-muted-foreground">Guía: {row.trackingNumber}</p>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">{formatDate(row.deadlineDate)}</TableCell>
                          <TableCell className="text-xs">
                            {row.hasStockShortage ? (
                              <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700 text-[11px]">
                                Faltante: {row.shortageProducts.join(", ")}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">OK</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="outline" size="sm" className="h-8 text-xs rounded-lg" onClick={() => openDossier(row.saleId)}>
                              <FolderOpen className="h-3.5 w-3.5 mr-1 text-indigo-600" />
                              Expediente
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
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
