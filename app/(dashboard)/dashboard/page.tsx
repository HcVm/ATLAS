"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FileText, Users, ArrowRight, CalendarDays, Activity, RefreshCw, Clock, Search } from 'lucide-react'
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
            className="rounded border-amber-300/70 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300"
          >
            Pendiente
          </Badge>
        )
      case "in_progress":
        return (
          <Badge
            variant="outline"
            className="rounded border-border bg-secondary text-foreground"
          >
            En Progreso
          </Badge>
        )
      case "completed":
        return (
          <Badge
            variant="outline"
            className="rounded border-emerald-300/70 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            Completado
          </Badge>
        )
      case "cancelled":
        return (
          <Badge
            variant="outline"
            className="rounded border-red-300/70 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-300"
          >
            Cancelado
          </Badge>
        )
      default:
        return <Badge variant="outline" className="rounded">{status}</Badge>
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
      className="atlas-home w-full"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <motion.header variants={itemVariants} className="atlas-welcome">
        <div className="min-w-0">
          <p className="atlas-date">
            <CalendarDays size={14} className="text-primary" />
            {format(new Date(), "EEEE, d 'de' MMMM 'de' yyyy", { locale: es })}
          </p>
          <h1>
            {getGreeting()}, {user?.full_name?.split(" ")[0] || "Usuario"}
            <span>.</span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setDocumentSearchOpen(true)}>
            <Search className="h-4 w-4" />
            <span className="sm:hidden">Buscar</span>
            <span className="hidden sm:inline">Buscar documento</span>
          </Button>
          <Button size="sm" variant="outline" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Actualizando…" : "Actualizar"}
          </Button>
        </div>
      </motion.header>
      <motion.section variants={itemVariants} aria-label="Resumen de la jornada" className="atlas-pulse">
        {[
          { label: user?.role === "admin" ? "Documentos" : "Documentos de mi área", value: stats.totalDocuments,
            note: stats.completedDocuments + " completados · " + stats.pendingDocuments + " pendientes", icon: FileText },
          { label: "Asistencia", value: stats.presentToday, note: stats.lateToday + " tardanzas", icon: Clock },
          { label: "Actividad", value: stats.recentMovements, note: "Movimientos recientes", icon: Activity },
          ...((user?.role === "admin" || user?.role === "supervisor")
            ? [{ label: "Usuarios activos", value: stats.totalUsers, note: stats.totalDepartments + " departamentos", icon: Users }]
            : []),
        ].map(({ label, value, note, icon: Icon }, index) => (
          <Card key={label}>
            <div className="atlas-symbol"><Icon size={20} /></div>
            <h2>{label}</h2>
            <strong>{value}</strong>
            <p>{note}</p>
            {index === 0 && <Progress aria-label="Documentos completados" className="h-1"
              value={stats.totalDocuments ? Math.round(100 * stats.completedDocuments / stats.totalDocuments) : 0} />}
          </Card>
        ))}
      </motion.section>
      <div className="atlas-overview">
        <div className="atlas-agenda min-w-0 space-y-5">
          <motion.div variants={itemVariants}>
            <RoleWorkspacePanel role={user?.role} departmentName={department?.name ?? user?.departments?.name}
              companyName={selectedCompany?.name} />
          </motion.div>
          <motion.div variants={itemVariants}>
            <Card className="border-border/80 bg-card">
              <CardContent className="p-4 sm:p-6">
                <Tabs defaultValue="documents" className="w-full">
                  <TabsList className="mb-4 grid w-full grid-cols-3 bg-muted">
                    <TabsTrigger
                      value="documents"
                      className="text-sm data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                    >
                      <FileText className="mr-2 h-4 w-4" />
                      <span className="sm:hidden">Docs</span>
                      <span className="hidden sm:inline">Documentos</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="movements"
                      className="text-sm data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                    >
                      <ArrowRight className="mr-2 h-4 w-4" />
                      <span className="sm:hidden">Movs</span>
                      <span className="hidden sm:inline">Movimientos</span>
                    </TabsTrigger>
                    <TabsTrigger value="news">Noticias</TabsTrigger>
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
                      <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                        {recentDocuments.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex flex-col justify-between gap-3 bg-card px-4 py-3.5 transition-colors hover:bg-accent/35 sm:flex-row sm:items-center"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-semibold text-sm text-foreground truncate">{doc.title}</h4>
                                    <span className="shrink-0 font-mono text-[11px] text-primary">#{doc.document_number}</span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                    {getStatusBadge(doc.status)}
                                    {doc.departments && getDepartmentBadge(doc.departments)}
                                  </div>
                                </div>
                                <div className="flex flex-col sm:items-end gap-0.5 shrink-0">
                                  <p className="text-xs text-muted-foreground">
                                    {doc.profiles?.full_name || "Usuario"}
                                  </p>
                                  <p className="font-mono text-[11px] text-muted-foreground">
                                    {format(new Date(doc.created_at || new Date()), "dd MMM yyyy", { locale: es })}
                                  </p>
                                </div>
                              </div>
                            </div>
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-8 w-full sm:w-auto flex-shrink-0 bg-background text-xs"
                            >
                              <Link href={`/documents/${doc.id}`}>
                                <span className="sm:hidden">Ver</span>
                                <span className="hidden sm:inline">Abrir</span>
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
                      <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                        {recentMovements.map((movement) => (
                          <div
                            key={movement.id}
                            className="bg-card px-4 py-3.5 transition-colors hover:bg-accent/35"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1.5">
                                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                                  <h4 className="font-semibold text-sm text-foreground truncate">
                                    {movement.documents?.title || "Documento"}
                                  </h4>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                                  {movement.from_departments && (
                                    <span className="rounded border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                                      De: {movement.from_departments.name}
                                    </span>
                                  )}
                                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                                  {movement.to_departments && (
                                    <span className="rounded border border-emerald-300/70 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300">
                                      A: {movement.to_departments.name}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                  <span>{movement.profiles?.full_name || "Usuario"}</span>
                                  <span>·</span>
                                  <span className="font-mono text-[11px]">
                                    {format(new Date(movement.created_at), "dd MMM yyyy HH:mm", { locale: es })}
                                  </span>
                                </div>
                                {movement.notes && (
                                  <p className="text-xs text-muted-foreground mt-1.5 italic">"{movement.notes}"</p>
                                )}
                              </div>
                              {movement.documents && (
                                <Button
                                  asChild
                                  size="sm"
                                  variant="outline"
                                  className="h-8 w-full sm:w-auto flex-shrink-0 bg-background text-xs"
                                >
                                  <Link href={`/documents/${movement.document_id}`}>
                                    <span className="sm:hidden">Ver</span>
                                    <span className="hidden sm:inline">Abrir</span>
                                  </Link>
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                  <TabsContent value="news" className="min-w-0">
                    <NewsCarousel />
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </motion.div>
        </div>
        <aside className="atlas-personal grid min-w-0 gap-5">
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
