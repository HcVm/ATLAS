"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FileText, Users, ArrowRight, Activity, RefreshCw, Clock, Search } from 'lucide-react'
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
            <p className="text-muted-foreground">Cargando dashboard...</p>
          </div>
        </div>
      </div>
    )
  }

  const { stats, recentDocuments, recentMovements, department } = data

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
            className="bg-muted text-slate-700 dark:text-slate-300 border-border shadow-sm"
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
        className="relative isolate flex flex-col items-start gap-4 overflow-hidden rounded-3xl bg-[#103b38] p-5 sm:p-6"
      >
        <div aria-hidden="true" className="andes absolute inset-y-0 right-0 -z-10 hidden w-[52%] bg-top sm:block">
          <div className="h-full bg-gradient-to-r from-[#103b38] via-transparent" />
        </div>
        <div className="min-w-0 flex-1 sm:max-w-[55%]">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
            {getGreeting()}, {user?.full_name?.split(" ")[0] || "Usuario"}
          </h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-[#bde6da]">
            <Clock className="h-4 w-4" />
            {format(new Date(), "EEEE, d 'de' MMMM 'de' yyyy", { locale: es })}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
          <Button
            onClick={() => setDocumentSearchOpen(true)}
            className="flex-1 rounded-full bg-[#ffb673] text-[#103b38] hover:bg-[#ffcc98] sm:flex-none"
          >
            <Search className="h-4 w-4" />
            <span className="sm:hidden">Buscar</span>
            <span className="hidden sm:inline">Buscar documento</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex-1 rounded-full border-white/40 bg-[#103b38] text-white hover:bg-white/15 hover:text-white sm:flex-none"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            <span className="sm:hidden">{refreshing ? "..." : "Actualizar"}</span>
            <span className="hidden sm:inline">{refreshing ? "Actualizando..." : "Actualizar"}</span>
          </Button>
        </div>
      </motion.div>

      <motion.section variants={itemVariants} aria-label="Resumen de la jornada"
        className={user?.role === "admin" || user?.role === "supervisor"
          ? "grid grid-cols-2 gap-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr] max-lg:[&>*:last-child]:col-span-2"
          : "grid grid-cols-2 gap-3 lg:grid-cols-[1.6fr_1fr_1fr]"}>
        <Card className="col-span-2 flex flex-col justify-center gap-3 p-5 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{user?.role === "admin" ? "Documentos" : "Documentos de mi área"}</span>
            <span className="text-2xl font-bold tabular-nums">{stats.totalDocuments}</span>
          </div>
          <Progress aria-label="Documentos completados" className="h-2"
            value={stats.totalDocuments ? Math.round(100 * stats.completedDocuments / stats.totalDocuments) : 0} />
          <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
            <span>{stats.completedDocuments} completados</span>
            <span>{stats.pendingDocuments} pendientes</span>
          </div>
        </Card>
        {[
          { label: "Asistencia", value: stats.presentToday, note: stats.lateToday + " tardanzas", icon: Clock },
          { label: "Actividad", value: stats.recentMovements, note: "Movimientos recientes", icon: Activity },
          ...((user?.role === "admin" || user?.role === "supervisor")
            ? [{ label: "Usuarios activos", value: stats.totalUsers, note: stats.totalDepartments + " departamentos", icon: Users }]
            : []),
        ].map(({ label, value, note, icon: Icon }) => (
          <Card key={label} className="min-w-0 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-1 text-sm font-semibold">
              {label}<Icon className="h-4 w-4 shrink-0 text-primary" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums">{value}</p>
            <p className="text-xs text-muted-foreground">{note}</p>
          </Card>
        ))}
      </motion.section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,30%)]">
        <div className="min-w-0 space-y-5">
          <motion.div variants={itemVariants}>
            <RoleWorkspacePanel
              role={user?.role}
              departmentName={department?.name ?? user?.departments?.name}
              companyName={selectedCompany?.name}
            />
          </motion.div>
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
                      <h3 className="text-lg font-semibold text-foreground">Documentos Recientes</h3>
                      <Button asChild size="sm" variant="outline" className="w-full sm:w-auto bg-muted">
                        <Link href="/documents">
                          <span className="sm:hidden">Ver todos</span>
                          <span className="hidden sm:inline">Ver todos los documentos</span>
                        </Link>
                      </Button>
                    </div>
                    {recentDocuments.length === 0 ? (
                      <div className="text-center py-8">
                        <div className="flex flex-col items-center gap-4">
                          <div className="p-4 rounded-full bg-muted">
                            <FileText className="h-8 w-8 text-slate-400 dark:text-slate-500" />
                          </div>
                          <div>
                            <p className="text-muted-foreground font-medium">No hay documentos recientes</p>
                            <p className="text-sm text-muted-foreground mt-1">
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
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-border bg-card hover:bg-accent/50 transition-all duration-200"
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
                                  <p className="text-xs text-muted-foreground">
                                    Creado por {doc.profiles?.full_name || "Usuario"}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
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
                      <h3 className="text-lg font-semibold text-foreground">Movimientos Recientes</h3>
                      <Button asChild size="sm" variant="outline" className="w-full sm:w-auto bg-muted">
                        <Link href="/movements">
                          <span className="sm:hidden">Ver todos</span>
                          <span className="hidden sm:inline">Ver todos los movimientos</span>
                        </Link>
                      </Button>
                    </div>
                    {recentMovements.length === 0 ? (
                      <div className="text-center py-8">
                        <div className="flex flex-col items-center gap-4">
                          <div className="p-4 rounded-full bg-muted">
                            <ArrowRight className="h-8 w-8 text-slate-400 dark:text-slate-500" />
                          </div>
                          <div>
                            <p className="text-muted-foreground font-medium">No hay movimientos recientes</p>
                            <p className="text-sm text-muted-foreground mt-1">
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
                            className="p-4 rounded-lg border border-border bg-card hover:bg-accent/50 transition-all duration-200"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-2">
                                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                                  <h4 className="font-medium text-foreground truncate">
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
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs text-muted-foreground">
                                  <span>Por: {movement.profiles?.full_name || "Usuario"}</span>
                                  <span className="hidden sm:inline">•</span>
                                  <span>{format(new Date(movement.created_at), "dd MMM yyyy HH:mm", { locale: es })}</span>
                                </div>
                                {movement.notes && (
                                  <p className="text-sm text-muted-foreground mt-2 italic">"{movement.notes}"</p>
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
        </div>
        <aside className="grid min-w-0 gap-5 sm:grid-cols-2 xl:grid-cols-1">
          <AttendanceWidget />
          <UpcomingEventsWidget />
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
            className="shadow-sm"
            compact={true}
          />
        </aside>
      </div>

      <DocumentSearchDialog open={documentSearchOpen} onOpenChange={setDocumentSearchOpen} />
    </motion.div>
  )
}
