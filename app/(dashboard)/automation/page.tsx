"use client"

import { Workbench } from "@/components/ui/workbench"
import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FolderOpen,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { toast } from "sonner"

import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { fiscalYear, fiscalYears } from "@/lib/fiscal-year"
import { usePersistedState } from "@/hooks/use-persisted-state"
import { getCommercialPermissions } from "@/lib/role-capabilities"
import { readFinanceDataset } from "@/lib/finance-reads"
import {
  computeOperationProfitability,
  DEFAULT_FINANCIAL_ASSUMPTIONS,
  summarizeFinancialPortfolio,
} from "@/lib/profitability"
import { readSupplyChainDataset } from "@/lib/supply-chain-reads"
import { readCommercialIntelligenceDataset } from "@/lib/commercial-intelligence-reads"
import {
  answerCopilotQuestion,
  buildActionQueueExportRows,
  buildExecutiveActionQueue,
  SCHEDULED_AUTOMATION_JOBS,
  type ActionCategory,
  type ActionSeverity,
  type CopilotAnswer,
  type OperationalSnapshot,
} from "@/lib/automation-engine"
import { OperationDossierDialog } from "@/components/operations/operation-dossier-dialog"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type ChatEntry = {
  id: string
  role: "user" | "assistant"
  text: string
  meta?: CopilotAnswer
}

const SUGGESTED_QUESTIONS = [
  "¿Qué es lo más urgente hoy?",
  "¿Cómo está la cartera vencida vs bloqueo documental?",
  "¿Cuál es nuestra rentabilidad y margen neto?",
  "¿Qué productos tienen faltante comprometido?",
  "¿Hay despachos atrasados o sin entrega?",
  "¿Cuál es el win rate y qué cotizaciones faltan cerrar?",
]

function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `S/ ${value.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function severityBadge(severity: ActionSeverity) {
  switch (severity) {
    case "critical":
      return (
        <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300 text-[11px]">
          Crítica
        </Badge>
      )
    case "high":
      return (
        <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300 text-[11px]">
          Alta
        </Badge>
      )
    default:
      return (
        <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-300 text-[11px]">
          Media
        </Badge>
      )
  }
}

export default function AutomationPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const { canAccessAutomation } = getCommercialPermissions(user?.role, user?.departments?.name)

  const companyToUse =
    user?.role === "admin"
      ? selectedCompany
      : user?.company_id
        ? { id: user.company_id, name: (user as any).company_name || selectedCompany?.name || "Tu empresa" }
        : null
  const companyId = companyToUse?.id ?? null
  const companyName = companyToUse?.name || "Tu empresa"

  const validYears = fiscalYears()
  const [persistedYear, setSelectedYear] = usePersistedState<string>(
    "automation.year",
    fiscalYear(),
    user?.id,
    companyId,
  )
  const selectedYear =
    persistedYear === "all" || validYears.includes(persistedYear) ? persistedYear : fiscalYear()

  const [failedSources, setFailedSources] = useState<string[]>([])
  const [snapshot, setSnapshot] = useState<OperationalSnapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)
  const [exporting, setExporting] = useState(false)

  const [severityFilter, setSeverityFilter] = useState<"all" | ActionSeverity>("all")
  const [categoryFilter, setCategoryFilter] = useState<"all" | ActionCategory>("all")

  const [dossierSaleId, setDossierSaleId] = useState<string | null>(null)
  const [dossierOpen, setDossierOpen] = useState(false)

  const [chatInput, setChatInput] = useState("")
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([])

  const [checkingTasks, setCheckingTasks] = useState(false)
  const [taskCheckResult, setTaskCheckResult] = useState<{
    companyId: string
    pendingMigrations: number
    currentDate: string
  } | null>(null)

  const openDossier = useCallback((saleId: string) => {
    setDossierSaleId(saleId)
    setDossierOpen(true)
  }, [])

  useEffect(() => {
    setSnapshot(null)
    setChatHistory([])
    setChatInput("")
    setFailedSources([])
    if (!canAccessAutomation || !companyId) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)

    Promise.allSettled([
      readFinanceDataset(companyId, selectedYear, controller.signal),
      readSupplyChainDataset(companyId, controller.signal),
      readCommercialIntelligenceDataset(companyId, selectedYear, controller.signal),
    ])
      .then(([finRes, supRes, ciRes]) => {
        if (controller.signal.aborted) return
        setFailedSources(["Finanzas", "Compras", "Inteligencia comercial"].filter(
          (_, index) => {
            const result = [finRes, supRes, ciRes][index]
            return result.status === "rejected" || !!result.value.restrictedSources?.length
          },
        ))
        const finance =
          finRes.status === "fulfilled" && !finRes.value.restrictedSources?.length
            ? summarizeFinancialPortfolio(
                finRes.value.records.map((r) =>
                  computeOperationProfitability(r, DEFAULT_FINANCIAL_ASSUMPTIONS),
                ),
                DEFAULT_FINANCIAL_ASSUMPTIONS,
              )
            : null
        const supply = supRes.status === "fulfilled" && !supRes.value.restrictedSources?.length ? supRes.value : null
        const intelligence = ciRes.status === "fulfilled" && !ciRes.value.restrictedSources?.length ? ciRes.value : null
        setSnapshot({
          companyName,
          finance,
          supply,
          intelligence,
          generatedAt: new Date().toISOString(),
        })
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [canAccessAutomation, companyId, companyName, selectedYear, revision])

  const actionQueue = useMemo(
    () => (snapshot ? buildExecutiveActionQueue(snapshot) : []),
    [snapshot],
  )

  const filteredActions = useMemo(
    () =>
      actionQueue.filter((item) => {
        if (severityFilter !== "all" && item.severity !== severityFilter) return false
        if (categoryFilter !== "all" && item.category !== categoryFilter) return false
        return true
      }),
    [actionQueue, severityFilter, categoryFilter],
  )

  const criticalCount = actionQueue.filter((a) => a.severity === "critical").length
  const highCount = actionQueue.filter((a) => a.severity === "high").length
  const totalImpact = actionQueue.reduce((s, a) => s + (a.impactAmount ?? 0), 0)

  const handleAskCopilot = (rawQuestion: string) => {
    const question = rawQuestion.trim()
    if (!question || !snapshot) return
    const reply = answerCopilotQuestion(question, snapshot)
    setChatHistory((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: question },
      { id: `a-${Date.now() + 1}`, role: "assistant", text: reply.answer, meta: reply },
    ])
    setChatInput("")
  }

  const handleExportQueue = async () => {
    if (filteredActions.length === 0) return
    setExporting(true)
    try {
      const XLSX = await import("xlsx")
      const rows = buildActionQueueExportRows(filteredActions)
      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, "Acciones Prioritarias")
      XLSX.writeFile(wb, `acciones_atlas_${selectedYear}_${new Date().toISOString().slice(0, 10)}.xlsx`)
      toast.success("Plan de acciones exportado a Excel")
    } catch (err: any) {
      toast.error("Error al exportar Excel: " + (err?.message || "Error inesperado"))
    } finally {
      setExporting(false)
    }
  }

  const handleCheckPendingTasks = async () => {
    if (!companyId) return
    setTaskCheckResult(null)
    setCheckingTasks(true)
    try {
      const res = await fetch(`/api/migrate-pending-tasks?companyId=${encodeURIComponent(companyId)}`, { method: "GET" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setTaskCheckResult({
        companyId,
        pendingMigrations: data.pendingMigrations,
        currentDate: data.currentDate || "",
      })
      toast.success("Verificación de solo lectura completada")
    } catch {
      toast.error("No se pudo verificar el estado de tareas pendientes")
    } finally {
      setCheckingTasks(false)
    }
  }

  if (!canAccessAutomation) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-6">
        <Card className="max-w-md w-full text-center p-6">
          <CardHeader>
            <div className="mx-auto p-3 rounded-full bg-red-100 dark:bg-red-900/30 w-fit mb-2">
              <AlertTriangle className="h-7 w-7 text-red-600 dark:text-red-400" />
            </div>
            <CardTitle>Acceso restringido</CardTitle>
            <CardDescription>
              El Centro de Automatización e IA está disponible para Gerencia, Administración, Operaciones, Jefatura de Ventas, Contabilidad y Logística.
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
              Elige una empresa activa para generar acciones prioritarias y consultar el Copiloto Operativo ATLAS.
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
            <Sparkles className="h-8 w-8 text-primary" />
            Automatización e Inteligencia Artificial
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Bandeja ejecutiva unificada, Copiloto Operativo ATLAS sobre datos reales y monitor de cron jobs seguros.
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
            onClick={handleExportQueue}
            disabled={loading || failedSources.length > 0 || exporting || filteredActions.length === 0}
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

      {failedSources.length > 0 && (
        <p role="alert" className="rounded-xl border border-amber-500 p-4">
          Datos incompletos. No se pudo cargar {failedSources.join(", ")}. Verifica tus permisos o pulsa Actualizar para volver a intentar.
          La exportación y el copiloto estarán disponibles cuando se carguen todas las áreas.
        </p>
      )}

      {/* KPIs */}
      <Workbench title="Automatizaciones" summary={
        <div className="atlas-metrics">
            <Card className="border-red-200/80 dark:border-red-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" /> Acciones Críticas
                </p>
                {loading ? <Skeleton className="h-7 w-16" /> : (
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400">{criticalCount}</p>
                )}
                <p className="text-xs text-muted-foreground">Mora, faltantes y atrasos</p>
              </CardContent>
            </Card>

            <Card className="border-amber-200/80 dark:border-amber-900/50">
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Acciones Altas
                </p>
                {loading ? <Skeleton className="h-7 w-16" /> : (
                  <p className="text-2xl font-bold text-amber-700 dark:text-amber-400">{highCount}</p>
                )}
                <p className="text-xs text-muted-foreground">Bloq. documental, margen y cierres</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-indigo-600" /> Impacto Priorizado
                </p>
                {loading ? <Skeleton className="h-7 w-28" /> : (
                  <p className="text-2xl font-bold">{formatMoney(totalImpact)}</p>
                )}
                <p className="text-xs text-muted-foreground">{actionQueue.length} recomendaciones activas</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Jobs Programados
                </p>
                <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                  {SCHEDULED_AUTOMATION_JOBS.length}
                </p>
                <p className="text-xs text-muted-foreground">Con horario Lima e idempotencia</p>
              </CardContent>
            </Card>
          </div>
      }>
        {/* Tabs */}
        <Tabs defaultValue="actions" className="space-y-4">
          <TabsList className="grid grid-cols-3 w-full sm:w-fit rounded-xl">
            <TabsTrigger value="actions">Acciones Prioritarias</TabsTrigger>
            <TabsTrigger value="copilot">Copiloto ATLAS</TabsTrigger>
            <TabsTrigger value="jobs">Automatizaciones</TabsTrigger>
          </TabsList>

          {/* Tab 1: Executive Action Queue */}
          <TabsContent value="actions" className="space-y-4">
            <div className="flex flex-wrap gap-2 items-center justify-between">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", "Todas"],
                    ["critical", "Crítica"],
                    ["high", "Alta"],
                    ["medium", "Media"],
                  ] as Array<["all" | ActionSeverity, string]>
                ).map(([k, label]) => (
                  <Button
                    key={k}
                    size="sm"
                    variant={severityFilter === k ? "default" : "outline"}
                    onClick={() => setSeverityFilter(k)}
                    className="rounded-full text-xs h-8"
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", "Todas áreas"],
                    ["finanzas", "Finanzas"],
                    ["logistica", "Logística"],
                    ["compras", "Compras"],
                    ["comercial", "Comercial"],
                  ] as Array<["all" | ActionCategory, string]>
                ).map(([k, label]) => (
                  <Button
                    key={k}
                    size="sm"
                    variant={categoryFilter === k ? "secondary" : "ghost"}
                    onClick={() => setCategoryFilter(k)}
                    className="rounded-full text-xs h-8"
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            ) : filteredActions.length === 0 ? (
              <Card className="p-10 text-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
                <p className="font-semibold">{failedSources.length ? "No hay acciones visibles en las áreas disponibles" : "Sin acciones pendientes para este filtro"}</p>
                <p className="text-sm text-muted-foreground mt-1">
                  La operación seleccionada no presenta excepciones activas.
                </p>
              </Card>
            ) : (
              <div className="grid gap-3">
                {filteredActions.map((item) => (
                  <Card key={item.id} className="hover:border-indigo-300 dark:hover:border-indigo-800 transition-colors">
                    <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {severityBadge(item.severity)}
                          <Badge variant="secondary" className="text-[11px] capitalize">
                            {item.category}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            Responsable: <strong>{item.ownerArea}</strong>
                          </span>
                          {item.impactAmount !== null && item.impactAmount > 0 && (
                            <span className="text-xs font-semibold text-foreground">
                              · {formatMoney(item.impactAmount)}
                            </span>
                          )}
                        </div>
                        <h3 className="font-semibold text-sm sm:text-base">{item.title}</h3>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                        <p className="text-xs text-primary pt-0.5">
                          <strong>Acción recomendada:</strong> {item.playbook}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.saleId && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="rounded-xl text-xs"
                            onClick={() => openDossier(item.saleId!)}
                          >
                            <FolderOpen className="h-3.5 w-3.5 mr-1 text-indigo-600" />
                            Expediente
                          </Button>
                        )}
                        <Button asChild size="sm" className="rounded-xl text-xs">
                          <Link href={item.href}>
                            Abrir <ArrowRight className="h-3.5 w-3.5 ml-1" />
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Tab 2: Deterministic Copilot */}
          <TabsContent value="copilot" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Bot className="h-5 w-5 text-indigo-600" /> Copiloto Operativo ATLAS
                </CardTitle>
                <CardDescription className="text-xs">
                  Responde al instante sobre las cifras reales de {companyName} sin enviar datos a terceros ni requerir claves externas.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <Button
                      key={q}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!snapshot || failedSources.length > 0 || loading}
                      onClick={() => handleAskCopilot(q)}
                      className="rounded-full text-xs h-8"
                    >
                      {q}
                    </Button>
                  ))}
                </div>

                <div className="min-h-[240px] max-h-[420px] overflow-y-auto rounded-xl border bg-muted p-4 space-y-3">
                  {chatHistory.length === 0 ? (
                    <div className="text-center text-sm text-muted-foreground py-10">
                      Selecciona una pregunta sugerida o escribe tu consulta sobre cartera, margen, stock, despachos o cotizaciones.
                    </div>
                  ) : (
                    chatHistory.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl p-3 text-sm ${
                          msg.role === "user"
                            ? "ml-auto max-w-[85%] bg-indigo-600 text-white"
                            : "mr-auto max-w-[92%] bg-white dark:bg-slate-900 border space-y-3"
                        }`}
                      >
                        <p>{msg.text}</p>
                        {msg.meta && msg.meta.highlights.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {msg.meta.highlights.map((h) => (
                              <div key={h.label} className="rounded-lg bg-muted p-2 text-xs">
                                <p className="text-muted-foreground">{h.label}</p>
                                <p className="font-bold">{h.value}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        {msg.meta && msg.meta.suggestedLinks.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {msg.meta.suggestedLinks.map((lnk) => (
                              <Button key={lnk.href} asChild variant="outline" size="sm" className="h-7 text-xs">
                                <Link href={lnk.href}>
                                  {lnk.label} <ArrowRight className="h-3 w-3 ml-1" />
                                </Link>
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleAskCopilot(chatInput)
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Pregunta al Copiloto ATLAS (ej. ¿Qué facturas tienen bloqueo documental?)"
                    disabled={!snapshot || failedSources.length > 0 || loading}
                    className="rounded-xl"
                  />
                  <Button type="submit" disabled={!snapshot || failedSources.length > 0 || loading || !chatInput.trim()} className="rounded-xl">
                    <Send className="h-4 w-4 mr-1.5" /> Preguntar
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: Scheduled Automation Jobs */}
          <TabsContent value="jobs" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Tareas Programadas (Cron Consolidado)</CardTitle>
                  <CardDescription className="text-xs">
                    Horarios de vercel.json expresados en hora de Lima. El despliegue y las ejecuciones se verifican en Vercel.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCheckPendingTasks}
                  disabled={checkingTasks}
                  className="rounded-xl"
                >
                  <RefreshCw className={`h-3.5 w-3.5 mr-2 ${checkingTasks ? "animate-spin" : ""}`} />
                  Verificar tareas pendientes (solo lectura)
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {taskCheckResult?.companyId === companyId && (
                  <div role="status" className="rounded-xl border border-indigo-200 bg-indigo-50/70 dark:border-indigo-900 dark:bg-indigo-950/30 p-3 text-xs">
                    Fecha Perú: <strong>{taskCheckResult.currentDate}</strong> · Tareas pendientes de migración:{" "}
                    <strong>{taskCheckResult.pendingMigrations}</strong>.
                  </div>
                )}
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Automatización</TableHead>
                        <TableHead>Ruta API</TableHead>
                        <TableHead>Horario Lima (UTC)</TableHead>
                        <TableHead>Protección</TableHead>
                        <TableHead>Idempotencia</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {SCHEDULED_AUTOMATION_JOBS.map((job) => (
                        <TableRow key={job.id}>
                          <TableCell>
                            <p className="font-medium text-sm">{job.name}</p>
                            <p className="text-xs text-muted-foreground">{job.description}</p>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{job.path}</TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            <p className="font-semibold">{job.scheduleLima}</p>
                            <p className="font-mono text-muted-foreground">{job.cronUtc}</p>
                          </TableCell>
                          <TableCell className="text-xs">{job.protection}</TableCell>
                          <TableCell className="text-xs max-w-[260px]">{job.idempotency}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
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
