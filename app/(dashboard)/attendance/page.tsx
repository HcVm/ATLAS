"use client"

import { ClarityFilterCard, ClarityPageHeader } from "@/components/ui/clarity-header"

import { downloadCsv } from "@/lib/csv"

import { useState, useEffect, useMemo } from "react"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { attendancePeriod } from "@/lib/activity-reads"
import { CommercialPagination } from "@/components/commercial-pagination"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Clock, Users, TrendingUp, MapPin, AlertCircle, CheckCircle, Search, Download } from "lucide-react"
import { format, startOfMonth, endOfMonth, parseISO } from "date-fns"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts"

interface AttendanceRecord {
  id: string
  user_id: string
  attendance_date: string
  check_in_time: string | null
  check_out_time: string | null
  lunch_start_time: string | null
  lunch_end_time: string | null
  is_late: boolean
  late_minutes: number
  worked_hours: number
  check_in_location?: string
  check_out_location?: string
  user_profile?: {
    full_name: string
    email: string
    role: string
    department_id: string
    departments: {
      name: string
    }
  }
}

interface AttendanceStats {
  totalEmployees: number
  presentToday: number
  lateToday: number
  absentToday: number
  averageWorkHours: number
  punctualityRate: number
  lunchComplianceRate: number
  averageLunchDuration: number
  onTimeLunchStart: number
  onTimeLunchReturn: number
}

interface DepartmentStats {
  department: string
  present: number
  late: number
  absent: number
  total: number
  punctualityRate: number
}

const COLORS = ["#10B981", "#F49050", "#09090B", "#71717A"]

export default function AttendancePage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  return <PeriodReport key={JSON.stringify([user?.id, selectedCompany?.id])} userId={user?.id} companyId={selectedCompany?.id} />
}

function PeriodReport({ userId, companyId }: { userId?: string; companyId?: string }) {
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [page, setPage] = useState(1)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const [stats, setStats] = useState<AttendanceStats>({
    totalEmployees: 0,
    presentToday: 0,
    lateToday: 0,
    absentToday: 0,
    averageWorkHours: 0,
    punctualityRate: 0,
    lunchComplianceRate: 0,
    averageLunchDuration: 0,
    onTimeLunchStart: 0,
    onTimeLunchReturn: 0,
  })
  const [departmentStats, setDepartmentStats] = useState<DepartmentStats[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedPeriod, setSelectedPeriod] = useState("today")
  const [selectedDepartment, setSelectedDepartment] = useState("all")
  const [searchTerm, setSearchTerm] = useState("")
  const [chartData, setChartData] = useState<any[]>([])

  useEffect(() => {
    if (!companyId || !userId) return
    const controller = new AbortController()
    setFailed(false)
    setPage(1)
    setSelectedDepartment("all")
    loadAttendanceData(companyId, controller.signal)
    return () => controller.abort()
  }, [userId, companyId, selectedPeriod, revision])

  const loadAttendanceData = async (companyId: string, signal: AbortSignal) => {
    try {
      setLoading(true)

      // Calculate date range based on selected period
      let startDate: Date
      let endDate: Date = new Date()

      switch (selectedPeriod) {
        case "today":
          startDate = new Date()
          startDate.setHours(0, 0, 0, 0)
          endDate.setHours(23, 59, 59, 999)
          break
        case "week":
          startDate = new Date()
          startDate.setDate(startDate.getDate() - 7)
          break
        case "month":
          startDate = startOfMonth(new Date())
          endDate = endOfMonth(new Date())
          break
        case "quarter":
          startDate = new Date()
          startDate.setMonth(startDate.getMonth() - 3)
          break
        default:
          startDate = new Date()
          startDate.setHours(0, 0, 0, 0)
      }

      const startDateStr = format(startDate, "yyyy-MM-dd")
      const endDateStr = format(endDate, "yyyy-MM-dd")

      const records = await attendancePeriod<AttendanceRecord & { profiles: AttendanceRecord["user_profile"] }>(
        companyId, startDateStr, endDateStr, signal,
      )
      if (signal.aborted) return
      const processedAttendanceData = records.map(({ profiles, ...record }) => ({
        ...record,
        user_profile: profiles ?? undefined,
        is_late: record.is_late || false,
        worked_hours: record.worked_hours || 0,
        late_minutes: record.late_minutes || 0,
        check_in_location: record.check_in_location || undefined,
        check_out_location: record.check_out_location || undefined,
      }))

      setAttendanceRecords(processedAttendanceData)
      calculateStats(processedAttendanceData)
      generateChartData(processedAttendanceData)
    } catch (error) {
      if (signal.aborted) return
      console.error("Error loading attendance data:", error)
      setFailed(true)
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  const calculateStats = (records: AttendanceRecord[]) => {
    const today = format(new Date(), "yyyy-MM-dd")
    const todayRecords = records.filter((record) => record.attendance_date === today)

    const totalEmployees = todayRecords.length
    const presentToday = todayRecords.filter((record) => record.check_in_time).length
    const lateToday = todayRecords.filter((record) => record.is_late).length
    const absentToday = totalEmployees - presentToday

    const totalWorkHours = records
      .filter((record) => record.worked_hours > 0)
      .reduce((sum, record) => sum + record.worked_hours, 0)
    const averageWorkHours = records.length > 0 ? totalWorkHours / records.length : 0

    const punctualRecords = records.filter((record) => record.check_in_time && !record.is_late)
    const punctualityRate = records.length > 0 ? (punctualRecords.length / records.length) * 100 : 0

    const recordsWithLunch = records.filter((record) => record.lunch_start_time && record.lunch_end_time)

    // Calculate lunch compliance (start around 1:00 PM, return around 2:00 PM)
    let onTimeLunchStart = 0
    let onTimeLunchReturn = 0
    let totalLunchDuration = 0

    recordsWithLunch.forEach((record) => {
      if (record.lunch_start_time && record.lunch_end_time) {
        try {
          const lunchStart = parseISO(record.lunch_start_time)
          const lunchEnd = parseISO(record.lunch_end_time)

          // Check if lunch started between 12:58 PM and 1:15 PM (reasonable window)
          const startHour = lunchStart.getHours()
          const startMinute = lunchStart.getMinutes()
          if ((startHour === 12 && startMinute >= 58) || (startHour === 13 && startMinute <= 15)) {
            onTimeLunchStart++
          }

          // Check if lunch ended between 1:45 PM and 2:15 PM (reasonable window)
          const endHour = lunchEnd.getHours()
          const endMinute = lunchEnd.getMinutes()
          if ((endHour === 13 && endMinute >= 45) || (endHour === 14 && endMinute <= 15)) {
            onTimeLunchReturn++
          }

          // Calculate lunch duration in minutes
          const duration = (lunchEnd.getTime() - lunchStart.getTime()) / (1000 * 60)
          totalLunchDuration += duration
        } catch (error) {
          console.error("Error parsing lunch times:", error)
        }
      }
    })

    const lunchComplianceRate =
      recordsWithLunch.length > 0 ? ((onTimeLunchStart + onTimeLunchReturn) / (recordsWithLunch.length * 2)) * 100 : 0
    const averageLunchDuration = recordsWithLunch.length > 0 ? totalLunchDuration / recordsWithLunch.length : 0

    setStats({
      totalEmployees,
      presentToday,
      lateToday,
      absentToday,
      averageWorkHours,
      punctualityRate,
      lunchComplianceRate,
      averageLunchDuration,
      onTimeLunchStart,
      onTimeLunchReturn,
    })

    // Calculate department stats
    const deptStats: { [key: string]: DepartmentStats } = {}

    todayRecords.forEach((record) => {
      const deptName = record.user_profile?.departments?.name || "Sin departamento"
      if (!deptStats[deptName]) {
        deptStats[deptName] = {
          department: deptName,
          present: 0,
          late: 0,
          absent: 0,
          total: 0,
          punctualityRate: 0,
        }
      }
      deptStats[deptName].total++
      if (record.check_in_time) {
        deptStats[deptName].present++
        if (record.is_late) {
          deptStats[deptName].late++
        }
      }
    })

    Object.values(deptStats).forEach((dept) => {
      dept.absent = dept.total - dept.present
      dept.punctualityRate = dept.present > 0 ? ((dept.present - dept.late) / dept.present) * 100 : 0
    })

    setDepartmentStats(Object.values(deptStats))
  }

  const generateChartData = (records: AttendanceRecord[]) => {
    // Generate daily attendance chart data for the last 7 days
    const days = new Map<string, { present: number; late: number }>()
    for (const record of records) {
      const day = days.get(record.attendance_date) ?? { present: 0, late: 0 }
      if (record.check_in_time) day.present++
      if (record.is_late) day.late++
      days.set(record.attendance_date, day)
    }
    const last7Days = []
    for (let i = 6; i >= 0; i--) {
      const date = new Date()
      date.setDate(date.getDate() - i)
      const dateStr = format(date, "yyyy-MM-dd")

      const { present, late } = days.get(dateStr) ?? { present: 0, late: 0 }
      const onTime = present - late

      last7Days.push({
        date: format(date, "dd/MM"),
        "A tiempo": onTime,
        Tarde: late,
        Ausente: records.length - present,
      })
    }

    setChartData(last7Days)
  }

  const filteredRecords = useMemo(() => {
    const term = searchTerm.toLowerCase()
    return attendanceRecords.filter(({ user_profile: profile }) => {
      const department = profile?.departments?.name || "Sin departamento"
      return (selectedDepartment === "all" || department === selectedDepartment) &&
        (!term || profile?.full_name?.toLowerCase().includes(term) || profile?.email?.toLowerCase().includes(term))
    })
  }, [attendanceRecords, selectedDepartment, searchTerm])
  const departments = useMemo(() => Array.from(new Set(attendanceRecords.map(row =>
    row.user_profile?.departments?.name || "Sin departamento"))).sort(), [attendanceRecords])

  const formatTime = (timeString: string | null) => {
    if (!timeString) return "--:--"
    try {
      return format(parseISO(timeString), "HH:mm")
    } catch {
      return "--:--"
    }
  }

  const formatLunchDuration = (record: AttendanceRecord) => {
    if (!record.lunch_start_time || !record.lunch_end_time) return "--"
    try {
      const start = parseISO(record.lunch_start_time)
      const end = parseISO(record.lunch_end_time)
      const duration = (end.getTime() - start.getTime()) / (1000 * 60) // minutes
      const hours = Math.floor(duration / 60)
      const minutes = Math.floor(duration % 60)
      return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
    } catch {
      return "--"
    }
  }

  const exportData = () => {
    downloadCsv([
      [
        "Empleado",
        "Fecha",
        "Entrada",
        "Salida",
        "Inicio Almuerzo",
        "Regreso Almuerzo",
        "Duración Almuerzo",
        "Horas Trabajadas",
        "Tardanza",
        "Departamento",
      ],
      ...attendanceRecords.map((record) =>
        [
          record.user_profile?.full_name || "",
          record.attendance_date,
          formatTime(record.check_in_time),
          formatTime(record.check_out_time),
          formatTime(record.lunch_start_time),
          formatTime(record.lunch_end_time),
          formatLunchDuration(record),
          record.worked_hours?.toFixed(2) ?? "",
          record.is_late ? `${record.late_minutes} min` : "No",
          record.user_profile?.departments?.name || "",
        ],
      ),
    ], `asistencia_${format(new Date(), "yyyy-MM-dd")}.csv`)
  }

  if (!companyId || !userId) return <p className="p-6">Selecciona una empresa para ver la asistencia.</p>
  if (failed) return <div role="alert" className="p-6">No se pudo cargar el período.
    <Button onClick={() => setRevision(n => n + 1)}>Reintentar</Button></div>
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#F49050]"></div>
      </div>
    )
  }

  return (
    <div className="min-w-0 w-full space-y-6">
      <div className="flex flex-col space-y-4">
        <ClarityPageHeader
          eyebrow="Equipo"
          title="Asistencia"
          description="Monitorea y analiza la asistencia de los empleados"
          actions={
            <Badge variant="outline" className="h-9 rounded-full px-3.5 text-xs gap-1.5 font-normal tabular-nums">
              <Clock className="h-3.5 w-3.5 text-[#F49050]" />
              {format(new Date(), "dd/MM/yyyy HH:mm")}
            </Badge>
          }
        />

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="Período" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Hoy</SelectItem>
              <SelectItem value="week">Última semana</SelectItem>
              <SelectItem value="month">Este mes</SelectItem>
              <SelectItem value="quarter">Último trimestre</SelectItem>
            </SelectContent>
          </Select>

          <Select value={selectedDepartment} onValueChange={value => { setSelectedDepartment(value); setPage(1) }}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="Departamento" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los departamentos</SelectItem>
              {departments.map(name => (
                  <SelectItem key={name} value={name}>
                    {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Buscar empleado..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPage(1) }}
                className="pl-10"
              />
            </div>
          </div>

          <Button onClick={exportData} variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Exportar período
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Resumen</TabsTrigger>
          <TabsTrigger value="charts">Gráficos</TabsTrigger>
          <TabsTrigger value="departments">Departamentos</TabsTrigger>
          <TabsTrigger value="records">Registros</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5">
          {/* Primary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <ClarityFilterCard
              label="Empleados totales"
              value={stats.totalEmployees}
              note="Personal activo"
              tone="neutral"
            />
            <ClarityFilterCard
              label="Presentes hoy"
              value={stats.presentToday}
              note={`${stats.totalEmployees > 0 ? ((stats.presentToday / stats.totalEmployees) * 100).toFixed(1) : 0}% del total`}
              tone="emerald"
            />
            <ClarityFilterCard
              label="Tardanzas hoy"
              value={stats.lateToday}
              note={`${stats.presentToday > 0 ? ((stats.lateToday / stats.presentToday) * 100).toFixed(1) : 0}% de presentes`}
              tone="coral"
            />
            <ClarityFilterCard
              label="Puntualidad"
              value={`${stats.punctualityRate.toFixed(1)}%`}
              note="Promedio general"
              tone="emerald"
            />
          </div>

          {/* Lunch Metrics Compact Strip */}
          <div className="rounded-2xl border border-border bg-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-muted-foreground">Cumplimiento almuerzo</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-foreground">
                {stats.lunchComplianceRate.toFixed(1)}%
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Horarios apropiados</p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-muted-foreground">Duración promedio</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-foreground">
                {Math.round(stats.averageLunchDuration)}m
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Tiempo de almuerzo</p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-muted-foreground">Salidas a tiempo</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-foreground">
                {stats.onTimeLunchStart}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Cerca de la 1:00 PM</p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-muted-foreground">Regresos a tiempo</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-foreground">
                {stats.onTimeLunchReturn}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Cerca de las 2:00 PM</p>
            </div>
          </div>

          {/* Quick Charts */}
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Asistencia por Departamento</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={departmentStats.map((dept) => ({
                        name: dept.department,
                        value: dept.present,
                        total: dept.total,
                      }))}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                      label={({ name, value, payload }: any) => `${name}: ${value}/${payload.total}`}
                    >
                      {departmentStats.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tendencia Semanal</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Line type="monotone" dataKey="A tiempo" stroke="#10b981" strokeWidth={2} />
                    <Line type="monotone" dataKey="Tarde" stroke="#f59e0b" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="charts" className="space-y-6">
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Asistencia Diaria (Últimos 7 días)</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="A tiempo" stackId="a" fill="#10b981" />
                    <Bar dataKey="Tarde" stackId="a" fill="#f59e0b" />
                    <Bar dataKey="Ausente" stackId="a" fill="#ef4444" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Distribución de Puntualidad</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: "A tiempo", value: stats.presentToday - stats.lateToday },
                        { name: "Tarde", value: stats.lateToday },
                        { name: "Ausente", value: stats.absentToday },
                      ]}
                      cx="50%"
                      cy="50%"
                      outerRadius={120}
                      fill="#8884d8"
                      dataKey="value"
                      label={({ name, value, percent }: any) => `${name}: ${value} (${((percent || 0) * 100).toFixed(0)}%)`}
                    >
                      <Cell fill="#10b981" />
                      <Cell fill="#f59e0b" />
                      <Cell fill="#ef4444" />
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="departments" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {departmentStats.map((dept) => (
              <Card key={dept.department} className="rounded-2xl border border-border bg-card shadow-none">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-base font-semibold text-foreground">{dept.department}</CardTitle>
                      <CardDescription>{dept.total} empleados</CardDescription>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xl font-semibold tabular-nums text-foreground">
                        {dept.punctualityRate.toFixed(1)}%
                      </div>
                      <div className="text-[11px] text-muted-foreground">Puntualidad</div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div className="text-center p-2.5 bg-muted/40 border border-border rounded-xl">
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Presentes
                      </div>
                      <div className="mt-0.5 font-semibold tabular-nums text-foreground">{dept.present}</div>
                    </div>
                    <div className="text-center p-2.5 bg-muted/40 border border-border rounded-xl">
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#F49050]" />
                        Tarde
                      </div>
                      <div className="mt-0.5 font-semibold tabular-nums text-foreground">{dept.late}</div>
                    </div>
                    <div className="text-center p-2.5 bg-muted/40 border border-border rounded-xl">
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                        Ausentes
                      </div>
                      <div className="mt-0.5 font-semibold tabular-nums text-foreground">{dept.absent}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="records" className="space-y-6">
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div>
                <h2 className="text-base font-semibold text-foreground">Registros de asistencia</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{filteredRecords.length} registros encontrados</p>
              </div>
            </div>
            <div className="divide-y divide-border">
              {filteredRecords.slice((page - 1) * 25, page * 25).map((record) => (
                <div
                  key={record.id}
                  className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_auto] gap-4 items-center px-5 py-4 hover:bg-muted/30 transition-colors"
                >
                  {/* Column 1: Employee / Dept / Date */}
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarFallback className="text-xs bg-muted text-foreground">
                        {record.user_profile?.full_name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-foreground truncate">
                        {record.user_profile?.full_name}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {record.user_profile?.departments?.name} · {record.attendance_date}
                      </div>
                    </div>
                  </div>

                  {/* Column 2: Compact schedule times */}
                  <div className="grid grid-cols-5 gap-2 text-center sm:text-left">
                    <div>
                      <div className="text-[11px] text-muted-foreground">Entrada</div>
                      <div className="text-xs font-medium tabular-nums text-foreground">
                        {formatTime(record.check_in_time)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Salida</div>
                      <div className="text-xs font-medium tabular-nums text-foreground">
                        {formatTime(record.check_out_time)}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-[11px] text-muted-foreground">Almuerzo</div>
                      <div className="text-xs font-medium tabular-nums text-foreground">
                        {record.lunch_start_time ? formatTime(record.lunch_start_time) : "--:--"}
                        {" – "}
                        {record.lunch_end_time ? formatTime(record.lunch_end_time) : "--:--"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Horas</div>
                      <div className="text-xs font-semibold tabular-nums text-foreground">
                        {record.worked_hours.toFixed(1)}h
                      </div>
                    </div>
                  </div>

                  {/* Column 3: Status badges */}
                  <div className="flex flex-wrap lg:flex-col items-center lg:items-end gap-1.5">
                    {record.is_late ? (
                      <Badge variant="destructive" className="text-[11px] tabular-nums">
                        {record.late_minutes} min tarde
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[11px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25">
                        Puntual
                      </Badge>
                    )}
                    {record.lunch_start_time && record.lunch_end_time && (
                      <Badge variant="secondary" className="text-[11px]">
                        {(() => {
                          try {
                            const start = parseISO(record.lunch_start_time!)
                            const end = parseISO(record.lunch_end_time!)
                            const startHour = start.getHours()
                            const startMinute = start.getMinutes()
                            const endHour = end.getHours()
                            const endMinute = end.getMinutes()

                            const onTimeStart =
                              (startHour === 12 && startMinute >= 58) || (startHour === 13 && startMinute <= 15)
                            const onTimeEnd =
                              (endHour === 13 && endMinute >= 45) || (endHour === 14 && endMinute <= 15)

                            if (onTimeStart && onTimeEnd) return `Almuerzo OK (${formatLunchDuration(record)})`
                            if (onTimeStart) return "Salida OK"
                            if (onTimeEnd) return "Regreso OK"
                            return "Fuera de horario"
                          } catch {
                            return "Error"
                          }
                        })()}
                      </Badge>
                    )}
                    {record.check_in_location && (
                      <span className="inline-flex items-center text-[11px] text-muted-foreground">
                        <MapPin className="h-3 w-3 mr-1" />
                        Ubicación
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-border">
              <CommercialPagination page={page} total={filteredRecords.length} onChange={setPage} label="registros" />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
