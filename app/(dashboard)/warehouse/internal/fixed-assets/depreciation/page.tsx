"use client"

import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import {
  ChevronLeft,
  Calculator,
  Building2,
  CheckCircle,
  AlertCircle,
  FileSpreadsheet,
  Info,
  Loader2,
} from "lucide-react"
import Link from "next/link"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"

interface FixedAssetAccount {
  id: string
  code: string
  name: string
  depreciation_rate: number
}

const MONTHS = [
  { value: 1, label: "Enero", days: 31 },
  { value: 2, label: "Febrero", days: 28 },
  { value: 3, label: "Marzo", days: 31 },
  { value: 4, label: "Abril", days: 30 },
  { value: 5, label: "Mayo", days: 31 },
  { value: 6, label: "Junio", days: 30 },
  { value: 7, label: "Julio", days: 31 },
  { value: 8, label: "Agosto", days: 31 },
  { value: 9, label: "Septiembre", days: 30 },
  { value: 10, label: "Octubre", days: 31 },
  { value: 11, label: "Noviembre", days: 30 },
  { value: 12, label: "Diciembre", days: 31 },
]

const CALCULATION_METHODS = [
  {
    value: "monthly",
    label: "Mensual (÷12)",
    description: "Depreciación anual dividida entre 12 meses",
  },
  {
    value: "daily",
    label: "Diaria (÷días del mes)",
    description: "Depreciación anual ÷ días del año × días del mes",
  },
]

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

const containerVariants: any = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
}

const itemVariants: any = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 100,
    },
  },
}

export default function DepreciationCalculatorPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [accounts, setAccounts] = useState<FixedAssetAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [calculating, setCalculating] = useState(false)
  const [results, setResults] = useState<any>(null)

  const currentDate = new Date()
  const [selectedYear, setSelectedYear] = useState<string>(currentDate.getFullYear().toString())
  const [selectedMonth, setSelectedMonth] = useState<string>(currentDate.getMonth().toString())
  const [selectedAccount, setSelectedAccount] = useState<string>("all")
  const [calculationMethod, setCalculationMethod] = useState<string>("monthly")

  const companyId = useMemo(() => {
    return user?.role === "admin" ? selectedCompany?.id : user?.company_id
  }, [user, selectedCompany])

  const availableYears = useMemo(() => {
    const current = new Date().getFullYear()
    return Array.from({ length: 10 }, (_, i) => (current - i).toString())
  }, [])

  const daysInSelectedMonth = useMemo(() => {
    const year = Number.parseInt(selectedYear)
    const month = Number.parseInt(selectedMonth) + 1
    return getDaysInMonth(year, month)
  }, [selectedYear, selectedMonth])

  const daysInSelectedYear = useMemo(() => {
    return isLeapYear(Number.parseInt(selectedYear)) ? 366 : 365
  }, [selectedYear])

  useEffect(() => {
    if (!companyId) return
    const controller = new AbortController()
    fetchAccounts(controller.signal)
    return () => controller.abort()
  }, [companyId])

  const fetchAccounts = async (signal: AbortSignal) => {
    try {
      setLoading(true)
      const response = await fetch(`/api/fixed-assets/accounts?companyId=${companyId}`, { signal })
      if (response.ok) {
        const data = await response.json()
        if (!signal.aborted) setAccounts(data)
      }
    } catch (error) {
      if (signal.aborted) return
      console.error("Error fetching accounts:", error)
      toast.error("Error al cargar las cuentas")
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  const handleCalculateDepreciation = async () => {
    if (!companyId) {
      toast.error("No hay empresa seleccionada")
      return
    }

    setCalculating(true)
    setResults(null)

    try {
      const response = await fetch("/api/fixed-assets/depreciation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: companyId,
          year: Number.parseInt(selectedYear),
          month: Number.parseInt(selectedMonth) + 1,
          calculation_method: calculationMethod,
          account_id: selectedAccount !== "all" ? selectedAccount : null,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Error al calcular depreciación")
      }

      setResults(data)

      if (data.processed > 0) {
        toast.success(`Depreciación calculada para ${data.processed} activo(s)`)
      }

      if (data.errors > 0) {
        toast.warning(`${data.errors} activo(s) con errores`)
      }
    } catch (error: any) {
      console.error("Error calculating depreciation:", error)
      toast.error(error.message || "Error al calcular la depreciación")
    } finally {
      setCalculating(false)
    }
  }

  const totalDepreciation = useMemo(() => {
    if (!results?.results) return 0
    return results.results.reduce((sum: number, r: any) => sum + r.depreciation_amount, 0)
  }, [results])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="min-w-0 space-y-6 w-full"
    >
      <motion.div variants={itemVariants} className="space-y-3">
        <Button variant="ghost" size="sm" asChild className="w-fit -ml-2 text-muted-foreground hover:text-foreground">
          <Link href="/warehouse/internal/fixed-assets">
            <ChevronLeft className="h-4 w-4 mr-1.5" />
            Volver a Activos Fijos
          </Link>
        </Button>
        <ClarityPageHeader
          eyebrow="Activos Fijos"
          title="Depreciación"
          description="Cálculo mensual y acumulado por ejercicio"
        />
      </motion.div>

      {/* Configuración */}
      <motion.div variants={itemVariants}>
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="px-6 py-4 border-b border-border">
            <h2 className="text-base font-semibold text-foreground">Configuración del cálculo</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Selecciona el período y método para calcular la depreciación mensual de los activos fijos.
            </p>
          </div>
          <div className="space-y-5 p-6">
            <div className="flex flex-wrap gap-4 items-end">
              <div className="space-y-1.5">
                <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Año</label>
                <Select value={selectedYear} onValueChange={setSelectedYear}>
                  <SelectTrigger className="w-[120px]">
                    <SelectValue placeholder="Año" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableYears.map((year) => (
                      <SelectItem key={year} value={year}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Mes</label>
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder="Mes" />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((month, index) => (
                      <SelectItem key={month.value} value={index.toString()}>
                        {month.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cuenta (opcional)</label>
                <Select value={selectedAccount} onValueChange={setSelectedAccount}>
                  <SelectTrigger className="w-[260px]">
                    <SelectValue placeholder="Todas las cuentas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las cuentas</SelectItem>
                    {accounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.code} - {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 flex-1 min-w-[240px] max-w-sm">
                <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Método de cálculo</label>
                <Select value={calculationMethod} onValueChange={setCalculationMethod}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecciona método" />
                  </SelectTrigger>
                  <SelectContent>
                    {CALCULATION_METHODS.map((method) => (
                      <SelectItem key={method.value} value={method.value}>
                        <div className="flex flex-col">
                          <span>{method.label}</span>
                          <span className="text-xs text-muted-foreground">{method.description}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm text-foreground">
                <Info className="h-4 w-4 text-[#F49050] shrink-0" />
                {calculationMethod === "monthly" ? (
                  <span>
                    <strong className="font-semibold">Fórmula:</strong> Depreciación anual ÷ 12 meses
                  </span>
                ) : (
                  <span>
                    <strong className="font-semibold">Fórmula:</strong> Depreciación anual ÷ {daysInSelectedYear} días ×{" "}
                    <Badge variant="outline" className="mx-1 font-mono tabular-nums">
                      {daysInSelectedMonth} días
                    </Badge>
                    ({MONTHS[Number.parseInt(selectedMonth)].label} {selectedYear})
                  </span>
                )}
              </div>
              <Button onClick={handleCalculateDepreciation} disabled={calculating} className="shrink-0">
                {calculating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Calculando...
                  </>
                ) : (
                  <>
                    <Calculator className="h-4 w-4 mr-2" />
                    Calcular depreciación
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Información */}
      <motion.div variants={itemVariants}>
        <Alert className="bg-card border-border">
          <FileSpreadsheet className="h-4 w-4 text-[#F49050]" />
          <AlertTitle className="font-semibold text-foreground">Métodos de depreciación</AlertTitle>
          <AlertDescription className="space-y-1.5 text-muted-foreground">
            <p>
              <strong className="text-foreground">Mensual (÷12):</strong> Divide la depreciación anual entre 12 meses iguales. Es el método más común
              y simplificado.
            </p>
            <p>
              <strong className="text-foreground">Diaria (÷días):</strong> Calcula la depreciación diaria (anual ÷ 365 o 366) y la multiplica por
              los días del mes. Proporciona mayor precisión considerando meses con diferente cantidad de días.
            </p>
          </AlertDescription>
        </Alert>
      </motion.div>

      {/* Resultados */}
      {results && (
        <motion.div variants={containerVariants} className="space-y-5">
          {/* Resumen */}
          <motion.div variants={itemVariants} className={`grid grid-cols-1 gap-3 ${results.skipped > 0 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"}`}>
            <ClarityFilterCard
              label="Procesados"
              value={results.processed}
              note="Activos calculados"
              tone="emerald"
            />
            <ClarityFilterCard
              label="Errores"
              value={results.errors}
              note="Con incidencias"
              tone={results.errors > 0 ? "coral" : "neutral"}
            />
            {results.skipped > 0 && (
              <ClarityFilterCard
                label="Omitidos"
                value={results.skipped}
                note="Fuera del período"
                tone="neutral"
              />
            )}
            <ClarityFilterCard
              label="Total depreciación"
              value={`S/ ${totalDepreciation.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`}
              note={`${MONTHS[Number.parseInt(selectedMonth)].label} ${selectedYear}`}
              tone="coral"
            />
          </motion.div>

          {results.calculation_info && (
            <motion.div variants={itemVariants}>
              <Alert className="bg-muted/30 border-border">
                <Info className="h-4 w-4 text-[#F49050]" />
                <AlertDescription className="text-foreground">
                  Período: {MONTHS[results.calculation_info.month - 1]?.label} {results.calculation_info.year} · Días
                  del mes: {results.calculation_info.days_in_month} · Días del año:{" "}
                  {results.calculation_info.days_in_year}
                  {results.calculation_info.account_filter && results.calculation_info.account_filter !== "all" && (
                    <>
                      {" "}
                      · Cuenta filtrada:{" "}
                      <span className="font-mono">
                        {accounts.find((a) => a.id === results.calculation_info.account_filter)?.code ||
                          results.calculation_info.account_filter}
                      </span>
                    </>
                  )}
                </AlertDescription>
              </Alert>
            </motion.div>
          )}

          {/* Tabla de resultados */}
          {results.results && results.results.length > 0 && (
            <motion.div variants={itemVariants}>
              <div className="rounded-2xl border border-border bg-card overflow-hidden">
                <div className="px-6 py-4 border-b border-border">
                  <h3 className="text-base font-semibold text-foreground">Detalle de depreciación</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {MONTHS[Number.parseInt(selectedMonth)].label} {selectedYear}
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent border-border">
                        <TableHead className="font-medium text-muted-foreground">Activo</TableHead>
                        <TableHead className="font-medium text-muted-foreground">Método</TableHead>
                        <TableHead className="text-right font-medium text-muted-foreground">Depreciación mensual</TableHead>
                        <TableHead className="text-right font-medium text-muted-foreground">Depre. acumulada</TableHead>
                        <TableHead className="text-right font-medium text-muted-foreground">Saldo neto</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {results.results.map((result: any) => (
                        <TableRow key={result.asset_id} className="hover:bg-muted/30 transition-colors border-border">
                          <TableCell className="font-medium text-foreground">
                            {result.asset_name}
                            {result.is_first_month && (
                              <Badge variant="outline" className="ml-2 text-[11px] font-medium border-[#F49050]/40 text-foreground">
                                1er mes
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[11px] text-muted-foreground">
                              {result.calculation_method === "daily"
                                ? result.is_first_month
                                  ? `Diario (${result.days_in_month}/${result.total_days_in_month}d)`
                                  : `Diario (${result.days_in_month}d)`
                                : result.is_first_month
                                  ? `Mensual (${result.days_in_month}/${result.total_days_in_month}d)`
                                  : "Mensual"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums font-medium text-foreground">
                            S/ {result.depreciation_amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums text-muted-foreground">
                            S/ {result.accumulated_depreciation.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                            S/ {result.closing_balance.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-muted/40 font-semibold border-t border-border">
                        <TableCell>TOTAL</TableCell>
                        <TableCell />
                        <TableCell className="text-right font-mono tabular-nums text-foreground">
                          S/ {totalDepreciation.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">-</TableCell>
                        <TableCell className="text-right text-muted-foreground">-</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
            </motion.div>
          )}

          {/* Activos Omitidos */}
          {results.skippedDetails && results.skippedDetails.length > 0 && (
            <motion.div variants={itemVariants}>
              <Card className="bg-card border-yellow-200 dark:border-yellow-900/50 shadow-sm">
                <CardHeader className="bg-yellow-50/30 dark:bg-yellow-900/10 border-b border-yellow-100 dark:border-yellow-900/30">
                  <CardTitle className="text-yellow-700 dark:text-yellow-500">Activos Omitidos</CardTitle>
                  <CardDescription className="text-yellow-600/80 dark:text-yellow-500/80">
                    Activos que no se depreciaron porque fueron adquiridos después del período seleccionado
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="space-y-2">
                    {results.skippedDetails.map((item: any, index: number) => (
                      <Alert key={index} className="border-yellow-200 dark:border-yellow-900/50 bg-yellow-50 dark:bg-yellow-900/20">
                        <Info className="h-4 w-4 text-yellow-600 dark:text-yellow-500" />
                        <AlertDescription className="text-yellow-800 dark:text-yellow-200">
                          <strong>{item.asset_name}:</strong> {item.reason}
                        </AlertDescription>
                      </Alert>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Errores */}
          {results.errorDetails && results.errorDetails.length > 0 && (
            <motion.div variants={itemVariants}>
              <Card className="bg-card border-red-200 dark:border-red-900/50 shadow-sm">
                <CardHeader className="bg-red-50/30 dark:bg-red-900/10 border-b border-red-100 dark:border-red-900/30">
                  <CardTitle className="text-red-700 dark:text-red-500">Errores en el Proceso</CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="space-y-2">
                    {results.errorDetails.map((err: any, index: number) => (
                      <Alert key={index} variant="destructive" className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-900/50">
                        <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                        <AlertDescription className="text-red-800 dark:text-red-200">
                          <strong>{err.asset_name}:</strong> {err.error}
                        </AlertDescription>
                      </Alert>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </motion.div>
      )}
    </motion.div>
  )
}
