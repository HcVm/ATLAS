"use client"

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
            <div className="flex flex-col gap-1">
                <h1 className="tracking-tight text-foreground atlas-heading">
                    Panel de Recursos Humanos
                </h1>
                <p className="text-muted-foreground">
                    Resumen general y métricas clave de la organización.
                </p>
            </div>

            {/* Top Metrics Row */}
            <Workbench title="Personal" summary={
              <div className="atlas-metrics">
                    <Card className="border-l-4 border-l-blue-500 shadow-sm">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">Personal Activo</CardTitle>
                            <Users className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{loading ? "-" : stats.activeEmployees}</div>
                            <p className="text-xs text-muted-foreground">Colaboradores registrados</p>
                        </CardContent>
                    </Card>

                    <Card className="border-l-4 border-l-green-500 shadow-sm">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">Asistencia Hoy</CardTitle>
                            <CheckCircle className="h-4 w-4 text-green-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{loading ? "-" : stats.presentToday}</div>
                            <p className="text-xs text-muted-foreground">Empleados presentes</p>
                        </CardContent>
                    </Card>

                    <Card className="border-l-4 border-l-orange-500 shadow-sm">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">Tardanzas Hoy</CardTitle>
                            <ClockIcon className="h-4 w-4 text-orange-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{loading ? "-" : stats.lateToday}</div>
                            <p className="text-xs text-muted-foreground">Llegadas tarde registradas</p>
                        </CardContent>
                    </Card>

                    <Card className="border-l-4 border-l-purple-500 shadow-sm">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">Documentos</CardTitle>
                            <FileText className="h-4 w-4 text-purple-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{loading ? "-" : recentDocuments.length}</div>
                            <p className="text-xs text-muted-foreground">Subidos últimamente</p>
                        </CardContent>
                    </Card>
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
                                      <Bar dataKey="present" name="Presentes" fill="#22c55e" radius={[4, 4, 0, 0]} barSize={40} />
                                      <Bar dataKey="late" name="Tardanzas" fill="#f97316" radius={[4, 4, 0, 0]} barSize={40} />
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
                                                  <div className="bg-blue-50 p-2 rounded-full">
                                                      <FileText className="h-4 w-4 text-blue-600" />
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
                      <Card className="shadow-sm bg-slate-50 border-slate-200">
                          <CardHeader>
                              <CardTitle className="text-base">Accesos Directos</CardTitle>
                          </CardHeader>
                          <CardContent className="grid gap-3">
                              <Button
                                  className="w-full justify-start text-left h-auto py-3"
                                  variant="outline"
                                  onClick={() => router.push("/hr/personnel")}
                              >
                                  <div className="bg-blue-100 p-2 rounded-md mr-3">
                                      <Users className="h-5 w-5 text-blue-600" />
                                  </div>
                                  <div>
                                      <div className="font-semibold">Directorio</div>
                                      <div className="text-xs text-muted-foreground">Gestionar personal</div>
                                  </div>
                              </Button>

                              <Button
                                  className="w-full justify-start text-left h-auto py-3"
                                  variant="outline"
                                  onClick={() => router.push("/hr/attendance")}
                              >
                                  <div className="bg-green-100 p-2 rounded-md mr-3">
                                      <Clock className="h-5 w-5 text-green-600" />
                                  </div>
                                  <div>
                                      <div className="font-semibold">Asistencia</div>
                                      <div className="text-xs text-muted-foreground">Ver registros hoy</div>
                                  </div>
                              </Button>

                              <Button
                                  className="w-full justify-start text-left h-auto py-3 bg-gradient-to-r from-slate-50 to-white hover:from-slate-100 hover:to-slate-50 border-slate-200"
                                  variant="outline"
                                  onClick={() => router.push("/hr/recruitment")}
                              >
                                  <div className="bg-slate-100 p-2 rounded-md mr-3">
                                      <Briefcase className="h-5 w-5 text-slate-700" />
                                  </div>
                                  <div>
                                      <div className="font-semibold text-slate-700">Reclutamiento</div>
                                      <div className="text-xs text-muted-foreground">Gestionar vacantes</div>
                                  </div>
                              </Button>
                          </CardContent>
                      </Card>

                      {/* Quick Stats or Alerts */}
                      <Card className="shadow-sm border-l-4 border-l-red-500">
                          <CardHeader className="pb-2">
                              <div className="flex items-center gap-2">
                                  <AlertCircle className="h-5 w-5 text-red-500" />
                                  <CardTitle className="text-base">Atención Requerida</CardTitle>
                              </div>
                          </CardHeader>
                          <CardContent>
                              <ul className="space-y-3 mt-2">
                                  <li className="text-sm flex justify-between items-center">
                                      <span>Tardanzas hoy</span>
                                      <span className="font-bold text-red-600">{loading ? '-' : stats.lateToday}</span>
                                  </li>
                                  <li className="text-sm flex justify-between items-center">
                                      <span>Solicitudes pendientes</span>
                                      <span className="font-bold text-gray-800">0</span>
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
