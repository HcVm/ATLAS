"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from "recharts"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FileText, Users, TrendingUp, ArrowRight, Activity, RefreshCw, Clock, Search } from 'lucide-react'
import Link from "next/link"
import { format } from "date-fns"
import { es } from "date-fns/locale"

import { useSummary } from "@/hooks/use-warehouse-data"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { NewsCarousel } from "@/components/news/news-carousel"
import { AttendanceWidget } from "@/components/attendance/attendance-widget"
import { UpcomingEventsWidget } from "@/components/calendar/upcoming-events-widget"
import { DocumentSearchDialog } from "@/components/documents/document-search-dialog"
import { PhotocheckCard } from "@/components/dashboard/photocheck-card"
import { RoleWorkspacePanel } from "@/components/dashboard/role-workspace-panel"

export default function DashboardPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [documentSearchOpen, setDocumentSearchOpen] = useState(false)
  const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id
  const { data, loading, refreshing, failed, refresh: handleRefresh } = useSummary<{
    stats: {
      totalDocuments: number; totalUsers: number; totalDepartments: number
      pendingDocuments: number; completedDocuments: number; recentMovements: number
      presentToday: number; lateToday: number
    }
    department: { name: string } | null
    recentDocuments: {
      id: string; title: string; document_number: string; status: string; created_at: string
      profiles: { full_name: string }; departments: { name: string; color: string } | null
    }[]
    recentMovements: {
      id: string; document_id: string; created_at: string; notes: string | null
      documents: { title: string }; profiles: { full_name: string }
      from_departments: { name: string } | null; to_departments: { name: string } | null
    }[]
  }>("atlas_dashboard_summary", user?.id, companyId)

  if (failed) return (
    <Card className="m-6 p-6 text-center" role="alert">
      No se pudo cargar el resumen.
      <Button variant="outline" className="ml-3" onClick={handleRefresh}>Reintentar</Button>
    </Card>
  )
  if (loading || !data) {
    return (
      <div className="min-h-screen p-4 sm:p-6">
        <div className="flex items-center justify-center py-20">
          <div className="flex flex-col items-center gap-4">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-600 dark:border-slate-400"></div>
            <p className="text-slate-600 dark:text-slate-300">Cargando dashboard...</p>
          </div>
        </div>
      </div>
    )
  }

  const { stats, recentDocuments, recentMovements, department } = data

  // Datos para el gráfico
  const chartData = [
    { name: "Pendientes", value: stats.pendingDocuments, color: "#d97706" },
    { name: "Completados", value: stats.completedDocuments, color: "#059669" },
  ]

  // Saludo basado en la hora
  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return "Buenos días"
    if (hour < 18) return "Buenas tardes"
    return "Buenas noches"
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  }

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: {
        type: "spring" as const,
        stiffness: 100
      }
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge
            variant="outline"
            className="bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950/50 dark:to-yellow-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 shadow-sm"
          >
            Pendiente
          </Badge>
        )
      case "in_progress":
        return (
          <Badge
            variant="outline"
            className="bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900/50 dark:to-slate-800/50 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 shadow-sm"
          >
            En Progreso
          </Badge>
        )
      case "completed":
        return (
          <Badge
            variant="outline"
            className="bg-gradient-to-r from-emerald-50 to-green-50 dark:from-emerald-950/50 dark:to-green-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 shadow-sm"
          >
            Completado
          </Badge>
        )
      case "cancelled":
        return (
          <Badge
            variant="outline"
            className="bg-gradient-to-r from-red-50 to-rose-50 dark:from-red-950/50 dark:to-rose-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800 shadow-sm"
          >
            Cancelado
          </Badge>
        )
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getDepartmentBadge = (department: any) => {
    if (!department) return null
    return (
      <span
        className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium shadow-sm"
        style={{
          backgroundColor: department.color ? `${department.color}20` : "#f1f5f9",
          color: department.color || "#475569",
          borderColor: department.color || "#cbd5e1",
        }}
      >
        {department.name}
      </span>
    )
  }

  return (
    <motion.div
      className="space-y-6 w-full"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <motion.div
        variants={itemVariants}
        className="flex flex-col gap-4 rounded-xl border border-border/80 bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground sm:text-3xl">
            {getGreeting()}, {user?.full_name?.split(" ")[0] || "Usuario"}
          </h1>
          <p className="mt-1.5 flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            {format(new Date(), "EEEE, d 'de' MMMM 'de' yyyy", { locale: es })}
          </p>
        </div>
        <div className="flex w-full gap-2.5 sm:w-auto">
          <Button
            onClick={() => setDocumentSearchOpen(true)}
            className="flex-1 sm:flex-none"
          >
            <Search className="h-4 w-4" />
            <span className="sm:hidden">Buscar</span>
            <span className="hidden sm:inline">Buscar Documento</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex-1 sm:flex-none"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            <span className="sm:hidden">{refreshing ? "..." : "Act"}</span>
            <span className="hidden sm:inline">{refreshing ? "Actualizando..." : "Actualizar"}</span>
          </Button>
        </div>
      </motion.div>

      <motion.div variants={itemVariants}>
        <RoleWorkspacePanel
          role={user?.role}
          departmentName={department?.name ?? user?.departments?.name}
          companyName={selectedCompany?.name}
        />
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div variants={itemVariants} className="lg:col-span-2 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card className="relative overflow-hidden border-border/80 bg-card">
              <div className="absolute inset-x-0 top-0 h-0.5 bg-primary" />
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {user?.role === "admin" ? "Total Documentos" : "Documentos de mi Área"}
                </CardTitle>
                <div className="rounded-lg bg-primary/10 p-2 text-primary">
                  <FileText className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-3xl font-bold tabular-nums tracking-tight text-foreground">
                  {stats.totalDocuments}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {stats.pendingDocuments} pendientes por atender
                </p>
              </CardContent>
            </Card>

            {(user?.role === "admin" || user?.role === "supervisor") && (
              <Card className="relative overflow-hidden border-border/80 bg-card">
                <div className="absolute inset-x-0 top-0 h-0.5 bg-emerald-500" />
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Usuarios Activos
                  </CardTitle>
                  <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-700 dark:text-emerald-400">
                    <Users className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="font-mono text-3xl font-bold tabular-nums tracking-tight text-foreground">
                    {stats.totalUsers}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    En {stats.totalDepartments} departamentos
                  </p>
                </CardContent>
              </Card>
            )}

            <Card className="relative overflow-hidden border-border/80 bg-card">
              <div className="absolute inset-x-0 top-0 h-0.5 bg-amber-500" />
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Actividad
                </CardTitle>
                <div className="rounded-lg bg-amber-500/10 p-2 text-amber-700 dark:text-amber-400">
                  <Activity className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-3xl font-bold tabular-nums tracking-tight text-foreground">
                  {stats.recentMovements}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Movimientos recientes
                </p>
              </CardContent>
            </Card>

            {/* Mini Stats Row */}
            <Card className="sm:col-span-2 lg:col-span-3 grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 border-border/80 bg-card">
              <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/40 p-3">
                <div className="rounded-lg bg-primary/10 p-2 text-primary">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Pendientes</p>
                  <p className="font-mono text-lg font-bold tabular-nums text-foreground">{stats.pendingDocuments}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/40 p-3">
                <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-700 dark:text-emerald-400">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Completados</p>
                  <p className="font-mono text-lg font-bold tabular-nums text-foreground">{stats.completedDocuments}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/40 p-3">
                <div className="rounded-lg bg-primary/10 p-2 text-primary">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Asistencia</p>
                  <p className="font-mono text-lg font-bold tabular-nums text-foreground">{stats.presentToday}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/40 p-3">
                <div className="rounded-lg bg-amber-500/10 p-2 text-amber-700 dark:text-amber-400">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Tardanzas</p>
                  <p className="font-mono text-lg font-bold tabular-nums text-foreground">{stats.lateToday}</p>
                </div>
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden border-border/80 bg-card">
            <CardHeader className="border-b border-border/80 bg-muted/30 p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold text-foreground">
                      Noticias Corporativas
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Mantente informado con las últimas actualizaciones
                    </CardDescription>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <NewsCarousel />
            </CardContent>
          </Card>

          <UpcomingEventsWidget />
        </motion.div>

        <motion.div variants={itemVariants} className="lg:col-span-1 space-y-6">
          <AttendanceWidget />

          {/* Identity Card */}
          <PhotocheckCard
            user={user}
            profile={{
              full_name: user?.full_name || "",
              email: user?.email || "",
              avatar_url: user?.avatar_url || "",
            }}
            department={department}
            selectedCompany={selectedCompany}
            className="shadow-lg border-0"
            compact={true}
          />

          {/* Chart Widget */}
          <Card className="border-border/80 bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-foreground">
                Estado de Documentos
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex justify-center">
                <PieChart width={300} height={200}>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: "rgba(255, 255, 255, 0.9)",
                      borderRadius: "8px",
                      border: "none",
                      boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                    }}
                  />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      <motion.div variants={itemVariants}>
        <Card className="border-border/80 bg-card">
          <CardContent className="p-4 sm:p-6">
            <Tabs defaultValue="documents" className="w-full">
              <TabsList className="mb-6 grid w-full grid-cols-2 bg-muted">
                <TabsTrigger
                  value="documents"
                  className="text-sm data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                >
                  <FileText className="mr-2 h-4 w-4" />
                  <span className="sm:hidden">Docs</span>
                  <span className="hidden sm:inline">Documentos Recientes</span>
                </TabsTrigger>
                <TabsTrigger
                  value="movements"
                  className="text-sm data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                >
                  <ArrowRight className="mr-2 h-4 w-4" />
                  <span className="sm:hidden">Movs</span>
                  <span className="hidden sm:inline">Movimientos</span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="documents" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-200">Documentos Recientes</h3>
                  <Button asChild size="sm" variant="outline" className="w-full sm:w-auto bg-slate-50 dark:bg-slate-800">
                    <Link href="/documents">
                      <span className="sm:hidden">Ver todos</span>
                      <span className="hidden sm:inline">Ver todos los documentos</span>
                    </Link>
                  </Button>
                </div>
                {recentDocuments.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="flex flex-col items-center gap-4">
                      <div className="p-4 rounded-full bg-slate-100 dark:bg-slate-800">
                        <FileText className="h-8 w-8 text-slate-400 dark:text-slate-500" />
                      </div>
                      <div>
                        <p className="text-slate-600 dark:text-slate-300 font-medium">No hay documentos recientes</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                          Los documentos que crees o que pasen por tu departamento aparecerán aquí
                        </p>
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <Link href="/documents/new">Crear documento</Link>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentDocuments.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-gradient-to-r from-slate-50/50 to-white dark:from-slate-800/50 dark:to-slate-900/50 hover:shadow-md transition-all duration-200"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                            <div className="flex-1 min-w-0">
                              <h4 className="font-medium text-foreground truncate">{doc.title}</h4>
                              <p className="font-mono text-xs text-muted-foreground mt-1">#{doc.document_number}</p>
                              <div className="flex flex-wrap items-center gap-2 mt-2">
                                {getStatusBadge(doc.status)}
                                {doc.departments && getDepartmentBadge(doc.departments)}
                              </div>
                            </div>
                            <div className="flex flex-col sm:items-end gap-1">
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Creado por {doc.profiles?.full_name || "Usuario"}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {format(new Date(doc.created_at || new Date()), "dd MMM yyyy", { locale: es })}
                              </p>
                            </div>
                          </div>
                        </div>
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="w-full sm:w-auto flex-shrink-0 bg-transparent"
                        >
                          <Link href={`/documents/${doc.id}`}>
                            <span className="sm:hidden">Ver</span>
                            <span className="hidden sm:inline">Ver documento</span>
                          </Link>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="movements" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-200">Movimientos Recientes</h3>
                  <Button asChild size="sm" variant="outline" className="w-full sm:w-auto bg-slate-50 dark:bg-slate-800">
                    <Link href="/movements">
                      <span className="sm:hidden">Ver todos</span>
                      <span className="hidden sm:inline">Ver todos los movimientos</span>
                    </Link>
                  </Button>
                </div>
                {recentMovements.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="flex flex-col items-center gap-4">
                      <div className="p-4 rounded-full bg-slate-100 dark:bg-slate-800">
                        <ArrowRight className="h-8 w-8 text-slate-400 dark:text-slate-500" />
                      </div>
                      <div>
                        <p className="text-slate-600 dark:text-slate-300 font-medium">No hay movimientos recientes</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                          Los movimientos de documentos aparecerán aquí
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentMovements.map((movement) => (
                      <div
                        key={movement.id}
                        className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-gradient-to-r from-slate-50/50 to-white dark:from-slate-800/50 dark:to-slate-900/50 hover:shadow-md transition-all duration-200"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <ArrowRight className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                              <h4 className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                {movement.documents?.title || "Documento"}
                              </h4>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              {movement.from_departments && (
                                <span className="text-xs px-2 py-1 rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300">
                                  De: {movement.from_departments.name}
                                </span>
                              )}
                              <ArrowRight className="h-3 w-3 text-slate-400" />
                              {movement.to_departments && (
                                <span className="text-xs px-2 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300">
                                  A: {movement.to_departments.name}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span>Por: {movement.profiles?.full_name || "Usuario"}</span>
                              <span className="hidden sm:inline">•</span>
                              <span>{format(new Date(movement.created_at), "dd MMM yyyy HH:mm", { locale: es })}</span>
                            </div>
                            {movement.notes && (
                              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 italic">"{movement.notes}"</p>
                            )}
                          </div>
                          {movement.documents && (
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="w-full sm:w-auto flex-shrink-0 bg-transparent"
                            >
                              <Link href={`/documents/${movement.document_id}`}>
                                <span className="sm:hidden">Ver</span>
                                <span className="hidden sm:inline">Ver documento</span>
                              </Link>
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </motion.div>

      <DocumentSearchDialog open={documentSearchOpen} onOpenChange={setDocumentSearchOpen} />
    </motion.div>
  )
}
