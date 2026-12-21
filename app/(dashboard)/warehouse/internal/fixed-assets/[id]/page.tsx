"use client"

import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth-context"
import { Edit, Building2, Calendar, FileText, MapPin, TrendingDown, ArrowLeft, Loader2, DollarSign } from "lucide-react"
import Link from "next/link"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { motion } from "framer-motion"

interface DepreciationRecord {
  id: string
  year: number
  month: number
  opening_balance: number
  depreciation_amount: number
  accumulated_depreciation: number
  closing_balance: number
  calculated_at: string
}

interface FixedAsset {
  id: string
  code: string
  name: string
  description: string | null
  acquisition_date: string
  acquisition_cost: number
  initial_balance: number
  purchases: number
  salvage_value: number
  depreciation_rate: number
  depreciation_method: string
  accumulated_depreciation: number
  book_value: number
  status: string
  current_location: string | null
  invoice_number: string | null
  supplier_ruc: string | null
  supplier_name: string | null
  fixed_asset_accounts: {
    id: string
    code: string
    name: string
    depreciation_rate: number
    useful_life_years: number
  }
  departments: { id: string; name: string } | null
  depreciation_records: DepreciationRecord[]
}

const statusLabels: Record<string, { label: string; color: string }> = {
  active: { label: "Activo", color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800" },
  retired: { label: "Retirado", color: "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700" },
  sold: { label: "Vendido", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800" },
  damaged: { label: "Dañado", color: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300 border-rose-200 dark:border-rose-800" },
}

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4 },
  },
}

export default function FixedAssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const router = useRouter()
  const { user } = useAuth()
  const [asset, setAsset] = useState<FixedAsset | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchAsset()
  }, [resolvedParams.id])

  const fetchAsset = async () => {
    try {
      setLoading(true)
      const response = await fetch(`/api/fixed-assets/${resolvedParams.id}`)
      if (response.ok) {
        const data = await response.json()
        setAsset(data)
      } else {
        toast.error("Error al cargar el activo fijo")
        router.push("/warehouse/internal/fixed-assets")
      }
    } catch (error) {
      console.error("Error fetching asset:", error)
      toast.error("Error al cargar el activo fijo")
    } finally {
      setLoading(false)
    }
  }

  // Agrupar registros de depreciación por año
  const groupedRecords =
    asset?.depreciation_records?.reduce(
      (acc, record) => {
        if (!acc[record.year]) {
          acc[record.year] = []
        }
        acc[record.year].push(record)
        return acc
      },
      {} as Record<number, DepreciationRecord[]>,
    ) || {}

  if (loading) {
    return (
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando activo fijo...</p>
        </CardContent>
      </Card>
    )
  }

  if (!asset) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <CardTitle>Activo no encontrado</CardTitle>
          <CardDescription>El activo fijo solicitado no existe o no tienes acceso.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild>
            <Link href="/warehouse/internal/fixed-assets">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Activos Fijos
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const depreciableBase = asset.acquisition_cost - (asset.salvage_value || 0)
  const depreciationPct = depreciableBase > 0 ? Math.min(100, Math.max(0, Math.round((asset.accumulated_depreciation / depreciableBase) * 100))) : 0

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 max-w-6xl mx-auto space-y-6"
    >
      <motion.div variants={itemVariants} className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground -ml-2">
            <Link href="/warehouse/internal/fixed-assets">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Activos Fijos
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="atlas-heading text-foreground">{asset.name}</h1>
            <Badge variant="outline" className={statusLabels[asset.status]?.color}>
              {statusLabels[asset.status]?.label || asset.status}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono bg-muted px-2 py-0.5 rounded-md border border-border text-foreground">
              {asset.code}
            </span>
            {asset.fixed_asset_accounts?.code && (
              <span>Cuenta {asset.fixed_asset_accounts.code} · {asset.fixed_asset_accounts.name}</span>
            )}
          </div>
        </div>
        <Button asChild className="shrink-0">
          <Link href={`/warehouse/internal/fixed-assets/edit/${asset.id}`}>
            <Edit className="h-4 w-4 mr-2" />
            Editar Activo
          </Link>
        </Button>
      </motion.div>

      <motion.div variants={itemVariants} className="atlas-metrics">
        <Card>
          <CardContent className="flex items-center gap-3.5 p-5">
            <div className="atlas-symbol">
              <DollarSign className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-medium text-muted-foreground">Costo Total</h3>
              <p className="text-xl font-bold text-foreground font-mono tabular-nums truncate">
                S/ {asset.acquisition_cost.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3.5 p-5">
            <div className="atlas-symbol">
              <TrendingDown className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-medium text-muted-foreground">Depre. Acumulada</h3>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums truncate">
                S/ {asset.accumulated_depreciation.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3.5 p-5">
            <div className="atlas-symbol">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-medium text-muted-foreground">Valor en Libros</h3>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums truncate">
                S/ {asset.book_value.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Depreciado</span>
              <span className="font-bold text-foreground tabular-nums">{depreciationPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${depreciationPct}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              Tasa {asset.depreciation_rate}% · Vida útil {asset.fixed_asset_accounts?.useful_life_years ?? "—"} años
            </p>
          </CardContent>
        </Card>
      </motion.div>

      <div className="atlas-editor">
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
              <CardTitle>Información del Activo</CardTitle>
              <CardDescription>Clasificación, ubicación y datos de adquisición</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {asset.description && (
                <p className="rounded-xl border border-border bg-muted/50 p-4 text-sm text-foreground/90 leading-relaxed">
                  {asset.description}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Clasificación y ubicación
                  </h3>
                  <dl className="space-y-3.5">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-accent text-primary rounded-lg shrink-0">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Cuenta Contable</dt>
                        <dd className="text-sm font-semibold text-foreground">{asset.fixed_asset_accounts?.code}</dd>
                        <dd className="text-xs text-muted-foreground">{asset.fixed_asset_accounts?.name}</dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-accent text-primary rounded-lg shrink-0">
                        <MapPin className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Ubicación</dt>
                        <dd className="text-sm font-semibold text-foreground">{asset.current_location || "Sin ubicación"}</dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-accent text-primary rounded-lg shrink-0">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Departamento</dt>
                        <dd className="text-sm font-semibold text-foreground">{asset.departments?.name || "Sin asignar"}</dd>
                      </div>
                    </div>
                  </dl>
                </div>

                <div className="space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Adquisición y depreciación
                  </h3>
                  <dl className="space-y-3.5">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-accent text-primary rounded-lg shrink-0">
                        <Calendar className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Fecha de Adquisición</dt>
                        <dd className="text-sm font-semibold text-foreground capitalize">
                          {format(new Date(asset.acquisition_date), "dd 'de' MMMM, yyyy", { locale: es })}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-accent text-primary rounded-lg shrink-0">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Factura / Proveedor</dt>
                        <dd className="text-sm font-semibold text-foreground">{asset.invoice_number || "Sin factura"}</dd>
                        {asset.supplier_name && <dd className="text-xs text-muted-foreground">{asset.supplier_name}</dd>}
                        {asset.supplier_ruc && <dd className="text-xs font-mono text-muted-foreground">{asset.supplier_ruc}</dd>}
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-accent text-primary rounded-lg shrink-0">
                        <TrendingDown className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Método de Depreciación</dt>
                        <dd className="text-sm font-semibold text-foreground">
                          {asset.depreciation_method === "linear" ? "Línea Recta" : asset.depreciation_method}
                        </dd>
                      </div>
                    </div>
                  </dl>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.aside variants={itemVariants}>
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle className="text-base">Desglose Contable</CardTitle>
              <CardDescription>Composición del valor en libros</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between items-center py-2 border-b border-border/60">
                <span className="text-muted-foreground">Saldos Iniciales</span>
                <span className="font-mono text-foreground tabular-nums">
                  S/ {(asset.initial_balance || 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border/60">
                <span className="text-muted-foreground">Compras</span>
                <span className="font-mono text-foreground tabular-nums">
                  S/ {(asset.purchases || 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center py-2.5 px-3 rounded-xl bg-accent/60 border border-primary/20">
                <span className="font-semibold text-foreground">Costo Total</span>
                <span className="font-mono font-bold text-primary tabular-nums">
                  S/ {asset.acquisition_cost.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border/60">
                <span className="text-muted-foreground">Valor Residual</span>
                <span className="font-mono text-foreground tabular-nums">
                  S/ {(asset.salvage_value || 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border/60">
                <span className="text-muted-foreground">Depre. Acumulada</span>
                <span className="font-mono font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                  - S/ {asset.accumulated_depreciation.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center py-2.5 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <span className="font-semibold text-foreground">Valor en Libros</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  S/ {asset.book_value.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </CardContent>
          </Card>
        </motion.aside>
      </div>

      {/* Historial de depreciación */}
      <motion.div variants={itemVariants}>
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Historial de Depreciación</CardTitle>
            <CardDescription>Registro mensual de la depreciación del activo</CardDescription>
          </CardHeader>
          <CardContent>
            {Object.keys(groupedRecords).length > 0 ? (
              <div className="space-y-6">
                {Object.entries(groupedRecords)
                  .sort(([a], [b]) => Number.parseInt(b) - Number.parseInt(a))
                  .map(([year, records]) => {
                    const yearTotal = records.reduce((sum, r) => sum + r.depreciation_amount, 0)
                    return (
                      <div key={year} className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/60 px-4 py-2.5 rounded-xl border border-border">
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-primary" />
                            <h4 className="font-semibold text-foreground">Año {year}</h4>
                          </div>
                          <Badge variant="outline" className="bg-card font-mono tabular-nums">
                            Total: S/ {yearTotal.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          </Badge>
                        </div>
                        <div className="atlas-table overflow-x-auto rounded-xl border border-border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-[100px]">Mes</TableHead>
                                <TableHead className="text-right">Saldo Inicial</TableHead>
                                <TableHead className="text-right">Depreciación</TableHead>
                                <TableHead className="text-right">Depre. Acumulada</TableHead>
                                <TableHead className="text-right">Saldo Final</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {records
                                .sort((a, b) => a.month - b.month)
                                .map((record) => (
                                  <TableRow key={record.id}>
                                    <TableCell className="font-medium">{MONTHS[record.month - 1]}</TableCell>
                                    <TableCell className="text-right font-mono text-muted-foreground tabular-nums">
                                      S/ {record.opening_balance.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                                    </TableCell>
                                    <TableCell className="text-right font-mono font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 tabular-nums">
                                      S/ {record.depreciation_amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-muted-foreground tabular-nums">
                                      S/{" "}
                                      {record.accumulated_depreciation.toLocaleString("es-PE", {
                                        minimumFractionDigits: 2,
                                      })}
                                    </TableCell>
                                    <TableCell className="text-right font-mono font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                                      S/ {record.closing_balance.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    )
                  })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 px-6 text-center border border-dashed border-border rounded-xl bg-muted/30">
                <div className="bg-muted p-3.5 rounded-2xl mb-3">
                  <TrendingDown className="h-7 w-7 text-muted-foreground" />
                </div>
                <h3 className="text-base font-semibold text-foreground">No hay registros de depreciación</h3>
                <p className="text-sm text-muted-foreground max-w-sm mt-1 mb-5">
                  Este activo aún no tiene cálculos de depreciación registrados. Utiliza la herramienta de cálculo para generarlos.
                </p>
                <Button asChild variant="outline">
                  <Link href="/warehouse/internal/fixed-assets/depreciation">Ir a Cálculo de Depreciación</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  )
}
