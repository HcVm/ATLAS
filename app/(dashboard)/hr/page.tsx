"use client"

import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"

import { Workbench } from "@/components/ui/workbench"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Users, FileText, Calendar, Clock, Briefcase, ArrowRight, Upload, UserPlus, AlertCircle, CheckCircle, Clock as ClockIcon } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { useHrSummary } from "@/hooks/use-people"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
// Recharts imports for visual data
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';


export default function HumanResourcesPage() {
    const router = useRouter()
    const { user } = useAuth()
    const { data, loading, failed, refresh } = useHrSummary(user?.id)
    const recentDocuments = data?.documents ?? []
    const attendanceData = (data?.days ?? []).map(day => ({
        ...day, name: format(parseISO(day.date), "EEE", { locale: es }),
    }))
    const today = attendanceData[attendanceData.length - 1]
    const stats = {
        activeEmployees: data?.activeEmployees ?? 0,
        presentToday: today?.present ?? 0,
        lateToday: today?.late ?? 0,
    }
    if (failed) return <div className="p-6" role="alert">No se pudo cargar el panel.
        <Button onClick={refresh}>Reintentar</Button></div>

    return (
        <div className="min-w-0 space-y-6 max-w-[1600px]">
            {/* Title Section */}
            <ClarityPageHeader
                eyebrow="Organización"
                title="Recursos Humanos"
                description="Resumen general y métricas clave de la plantilla"
            />

            {/* Top Metrics Row */}
            <Workbench title="Personal" summary={
              <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <ClarityFilterCard
                  label="Personal activo"
                  value={loading ? "—" : stats.activeEmployees}
                  note="Colaboradores registrados"
                  tone="neutral"
                />
                <ClarityFilterCard
                  label="Asistencia hoy"
                  value={loading ? "—" : stats.presentToday}
                  note="Empleados presentes"
                  tone="emerald"
                />
                <ClarityFilterCard
                  label="Tardanzas hoy"
                  value={loading ? "—" : stats.lateToday}
                  note="Llegadas tarde"
                  tone="coral"
                />
                <ClarityFilterCard
                  label="Documentos"
                  value={loading ? "—" : recentDocuments.length}
                  note="Subidos últimamente"
                  tone="neutral"
                />
              </div>
            }>
              {/* Main Content Areas */}
              <div className="grid gap-6 md:grid-cols-7">

                  {/* Left Column: Visuals & Lists (Span 5) */}
                  <div className="md:col-span-5 space-y-6">

                      {/* Attendance Chart */}
                      <Card className="shadow-sm">
                          <CardHeader>
                              <CardTitle>Tendencia de Asistencia (Últimos 5 días)</CardTitle>
                              <CardDescription>Comparativa de asistencia total vs tardanzas.</CardDescription>
                          </CardHeader>
                          <CardContent className="h-[300px]">
                              <ResponsiveContainer width="100%" height="100%">
                                  <BarChart data={attendanceData}>
                                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                      <XAxis dataKey="name" axisLine={false} tickLine={false} />
                                      <YAxis axisLine={false} tickLine={false} />
                                      <Tooltip
                                          contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                          cursor={{ fill: 'transparent' }}
                                      />
                                      <Bar dataKey="present" name="Presentes" fill="#10B981" radius={[6, 6, 0, 0]} barSize={36} />
                                      <Bar dataKey="late" name="Tardanzas" fill="#F49050" radius={[6, 6, 0, 0]} barSize={36} />
                                  </BarChart>
                              </ResponsiveContainer>
                          </CardContent>
                      </Card>

                      {/* Recent Documents Table */}
                      <Card className="shadow-sm">
                          <CardHeader>
                              <CardTitle>Documentos Recientes</CardTitle>
                              <CardDescription>Últimos archivos subidos al sistema.</CardDescription>
                          </CardHeader>
                          <CardContent>
                              <div className="space-y-4">
                                  {recentDocuments.length === 0 ? (
                                      <p className="text-sm text-muted-foreground text-center py-4">No hay actividad reciente.</p>
                                  ) : (
                                      recentDocuments.map((doc) => (
                                          <div key={doc.id} className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
                                              <div className="flex items-center gap-4">
                                                  <div className="rounded-lg border border-border bg-muted/50 p-2">
                                                      <FileText className="h-4 w-4 text-muted-foreground" />
                                                  </div>
                                                  <div>
                                                      <p className="text-sm font-medium">{doc.name}</p>
                                                      <p className="text-xs text-muted-foreground">
                                                          De: {doc.profiles?.full_name || "Desconocido"}
                                                      </p>
                                                  </div>
                                              </div>
                                              <div className="text-right">
                                                  <p className="text-xs text-muted-foreground">
                                                      {doc.created_at ? format(new Date(doc.created_at), "d MMM, p", { locale: es }) : '-'}
                                                  </p>
                                              </div>
                                          </div>
                                      ))
                                  )}
                              </div>
                          </CardContent>
                      </Card>
                  </div>

                  {/* Right Column: Quick Actions & Navigation (Span 2) */}
                  <div className="md:col-span-2 space-y-6">

                      {/* Module Interaction */}
                      <Card className="border-border bg-card">
                          <CardHeader>
                              <CardTitle className="text-base">Accesos directos</CardTitle>
                          </CardHeader>
                          <CardContent className="grid gap-2.5">
                              <Button
                                  className="w-full justify-start text-left h-auto py-3 rounded-xl"
                                  variant="outline"
                                  onClick={() => router.push("/hr/personnel")}
                              >
                                  <Users className="mr-3 h-4 w-4 text-muted-foreground" />
                                  <div>
                                      <div className="font-semibold text-foreground">Directorio</div>
                                      <div className="text-xs font-normal text-muted-foreground">Gestionar personal</div>
                                  </div>
                              </Button>

                              <Button
                                  className="w-full justify-start text-left h-auto py-3 rounded-xl"
                                  variant="outline"
                                  onClick={() => router.push("/hr/attendance")}
                              >
                                  <Clock className="mr-3 h-4 w-4 text-muted-foreground" />
                                  <div>
                                      <div className="font-semibold text-foreground">Asistencia</div>
                                      <div className="text-xs font-normal text-muted-foreground">Ver registros hoy</div>
                                  </div>
                              </Button>

                              <Button
                                  className="w-full justify-start text-left h-auto py-3 rounded-xl"
                                  variant="outline"
                                  onClick={() => router.push("/hr/recruitment")}
                              >
                                  <Briefcase className="mr-3 h-4 w-4 text-muted-foreground" />
                                  <div>
                                      <div className="font-semibold text-foreground">Reclutamiento</div>
                                      <div className="text-xs font-normal text-muted-foreground">Gestionar vacantes</div>
                                  </div>
                              </Button>
                          </CardContent>
                      </Card>

                      {/* Attention Summary */}
                      <Card className="border-border bg-card">
                          <CardHeader className="pb-2">
                              <div className="flex items-center gap-2">
                                  <span className="h-2 w-2 rounded-full bg-[#F49050]" />
                                  <CardTitle className="text-base">Atención requerida</CardTitle>
                              </div>
                          </CardHeader>
                          <CardContent>
                              <ul className="space-y-3 mt-2">
                                  <li className="text-sm flex justify-between items-center">
                                      <span className="text-muted-foreground">Tardanzas hoy</span>
                                      <span className="font-bold tabular-nums text-[#C2410C] dark:text-[#FDBA74]">{loading ? "—" : stats.lateToday}</span>
                                  </li>
                                  <li className="text-sm flex justify-between items-center">
                                      <span className="text-muted-foreground">Solicitudes pendientes</span>
                                      <span className="font-bold tabular-nums text-foreground">0</span>
                                  </li>
                              </ul>
                          </CardContent>
                      </Card>

                  </div>
              </div>
            </Workbench>
        </div>
    )
}
