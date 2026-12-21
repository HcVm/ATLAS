"use client"

import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect, useMemo } from "react"
import { ProgressiveList } from "@/components/progressive-list"
import { useLatestRead } from "@/lib/use-latest-read"
import { readRows } from "@/lib/list-reads"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { supabase } from "@/lib/supabase"
import { useParams, useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CheckCircle, ArrowLeft, Calendar, Target, Timer, BarChart3, ChevronDown, ChevronUp, AlertCircle, Clock } from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { TaskAssignmentModal } from "@/components/task-assignment-modal"

interface Employee {
  id: string
  full_name: string
  email: string
  role: string | null
  department_id: string | null
  avatar_url?: string | null
  created_at: string | null
  company_id: string | null
}

interface TaskBoard {
  id: string
  title: string
  description: string | null
  board_date: string
  status: string | null
  created_at: string | null
  tasks: Task[]
}

interface Task {
  id: string
  title: string
  description: string | null
  status: string | null
  priority: string | null
  due_time: string | null
  estimated_time: number | null
  actual_time: number | null
  completed_at: string | null
  created_at: string | null
}

interface TaskStats {
  totalTasks: number
  completedTasks: number
  pendingTasks: number
  overdueTasks: number
  completionRate: number
  avgCompletionTime: number
  productivityTrend: number
}

export default function EmployeeDetailPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const params = useParams()
  const router = useRouter()
  const employeeId = params.employee as string

  const [employee, setEmployee] = useState<Employee | null>(null)
  const [taskBoards, setTaskBoards] = useState<TaskBoard[]>([])

  const [stats, setStats] = useState<TaskStats | null>(null)
  const [dateRange, setDateRange] = useState("week")
  const [statusFilter, setStatusFilter] = useState("all")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false)
  const [expandedBoards, setExpandedBoards] = useState<Set<string>>(new Set())

  const beginEmployee = useLatestRead()
  useEffect(() => {
    const signal = beginEmployee()
    if (!employeeId) {
      setError("ID de empleado no proporcionado")
      setLoading(false)
      return
    }

    if (selectedCompany === null) {
      setError("No hay empresa seleccionada")
      setLoading(false)
      return
    }

    if (selectedCompany?.id) loadEmployeeData(signal)
  }, [employeeId, selectedCompany, dateRange, beginEmployee])

  const loadEmployeeData = async (signal: AbortSignal) => {
    try {
      setLoading(true)
      setError(null)

      const { data: employeeData, error: employeeError } = await supabase
        .from("profiles")
        .select(`
          id,
          full_name,
          email,
          role,
          department_id,
          avatar_url,
          created_at,
          company_id
        `)
        .eq("id", employeeId)
        .abortSignal(signal)
        .single()
      if (signal.aborted) return

      if (employeeError) {
        throw new Error(`Error cargando empleado: ${employeeError.message}`)
      }

      if (!employeeData) {
        throw new Error("Empleado no encontrado")
      }

      if (selectedCompany?.id && employeeData.company_id !== selectedCompany.id) {
        throw new Error("El empleado no pertenece a tu empresa")
      }

      setEmployee(employeeData)

      const endDate = new Date()
      const startDate = new Date()

      switch (dateRange) {
        case "week":
          startDate.setDate(endDate.getDate() - 7)
          break
        case "month":
          startDate.setDate(endDate.getDate() - 30)
          break
        case "quarter":
          startDate.setDate(endDate.getDate() - 90)
          break
        default:
          startDate.setDate(endDate.getDate() - 7)
      }

      const startDateStr = format(startDate, "yyyy-MM-dd")
      const endDateStr = format(endDate, "yyyy-MM-dd")


      const boards = await readRows((from, to) => supabase
        .from("task_boards")
        .select(`
          id,
          title,
          description,
          board_date,
          status,
          created_at,
          tasks!tasks_board_id_fkey (
            id,
            title,
            description,
            status,
            priority,
            due_time,
            estimated_time,
            actual_time,
            completed_at,
            created_at
          )
        `)
        .eq("user_id", employeeId)
        .gte("board_date", startDateStr)
        .lte("board_date", endDateStr)
        .order("board_date", { ascending: false })
        .order("id").range(from, to).abortSignal(signal))
      if (signal.aborted) return
      setTaskBoards(boards)

      calculateStats(boards)
    } catch (error: any) {
      if (!signal.aborted) setError(error.message || "Error cargando datos del empleado")
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  const calculateStats = (boards: TaskBoard[]) => {
    const allTasks = boards.flatMap((board) => board.tasks)
    const completedTasks = allTasks.filter((task) => task.status === "completed")
    const pendingTasks = allTasks.filter((task) => task.status === "pending")
    const overdueTasks = allTasks.filter((task) => {
      if (!task.created_at || !task.due_time || task.status === "completed") return false

      const now = new Date()
      const taskDate = new Date(task.created_at.split("T")[0])
      const [hours, minutes] = task.due_time.split(":").map(Number)
      taskDate.setHours(hours, minutes, 0, 0)

      return taskDate < now
    })

    const completionRate = allTasks.length > 0 ? (completedTasks.length / allTasks.length) * 100 : 0

    const avgCompletionTime =
      completedTasks.length > 0
        ? completedTasks.reduce((sum, task) => sum + (task.actual_time || task.estimated_time || 0), 0) /
        completedTasks.length
        : 0

    const midPoint = Math.floor(boards.length / 2)
    const recentBoards = boards.slice(0, midPoint)
    const olderBoards = boards.slice(midPoint)

    const rate = (group: TaskBoard[]) => {
      let total = 0
      let complete = 0
      for (const board of group) {
        for (const task of board.tasks) {
          total++
          if (task.status === "completed") complete++
        }
      }
      return total ? (complete / total) * 100 : 0
    }
    const recentCompletionRate = rate(recentBoards)
    const olderCompletionRate = rate(olderBoards)

    const productivityTrend = recentCompletionRate - olderCompletionRate

    setStats({
      totalTasks: allTasks.length,
      completedTasks: completedTasks.length,
      pendingTasks: pendingTasks.length,
      overdueTasks: overdueTasks.length,
      completionRate,
      avgCompletionTime,
      productivityTrend,
    })
  }

  const filteredBoards = useMemo(() => {
    let filtered = taskBoards

    if (statusFilter !== "all") {
      filtered = filtered.filter((board) => {
        const taskStatuses = board.tasks.map((task) => task.status)
        switch (statusFilter) {
          case "completed":
            return board.tasks.every((task) => task.status === "completed")
          case "pending":
            return taskStatuses.includes("pending")
          case "overdue":
            return board.tasks.some((task) => {
              if (!task.created_at || !task.due_time || task.status === "completed") return false

              const now = new Date()
              const taskDate = new Date(task.created_at.split("T")[0])
              const [hours, minutes] = task.due_time.split(":").map(Number)
              taskDate.setHours(hours, minutes, 0, 0)

              return taskDate < now
            })
          default:
            return true
        }
      })
    }

    return filtered
  }, [taskBoards, statusFilter])

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "urgent":
        return "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20"
      case "high":
        return "bg-destructive/10 text-destructive border-destructive/20"
      case "medium":
        return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
      case "low":
        return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
      default:
        return "bg-muted text-muted-foreground border-border"
    }
  }

  const getStatusColor = (status: string | null) => {
    switch (status) {
      case "completed":
        return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
      case "in_progress":
        return "bg-primary/10 text-primary border-primary/20"
      case "pending":
        return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
      default:
        return "bg-muted text-muted-foreground border-border"
    }
  }

  const handleAssignTask = () => {
    setIsAssignmentModalOpen(true)
  }

  const handleTaskAssigned = () => {
    loadEmployeeData(beginEmployee())
  }

  const toggleBoardExpansion = (boardId: string) => {
    const newExpanded = new Set(expandedBoards)
    if (newExpanded.has(boardId)) {
      newExpanded.delete(boardId)
    } else {
      newExpanded.add(boardId)
    }
    setExpandedBoards(newExpanded)
  }

  if (error) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="items-center text-center">
          <div className="p-3 rounded-xl bg-destructive/10 text-destructive mb-2">
            <AlertCircle className="h-6 w-6" />
          </div>
          <CardTitle>Error</CardTitle>
          <CardDescription>{error}</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button variant="outline" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (loading || !selectedCompany) {
    return (
      <div className="min-w-0 w-full space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-muted animate-pulse" />
          <div className="space-y-2 flex-1 max-w-xs">
            <div className="h-6 w-48 rounded-lg bg-muted animate-pulse" />
            <div className="h-4 w-64 rounded-lg bg-muted animate-pulse" />
          </div>
        </div>
        <div className="atlas-metrics">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="p-5">
                <div className="h-14 rounded-xl bg-muted animate-pulse" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {[1, 2].map((i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <div className="h-28 rounded-xl bg-muted animate-pulse" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (!employee) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <CardTitle>Empleado no encontrado</CardTitle>
          <CardDescription>El empleado solicitado no existe o no tienes permisos para verlo.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button variant="outline" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="min-w-0 w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3.5 min-w-0">
          <Button variant="outline" size="sm" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
          <div className="flex items-center gap-3 min-w-0">
            <Avatar className="h-12 w-12 border border-border shrink-0">
              <AvatarImage src={employee.avatar_url || "/placeholder.svg"} />
              <AvatarFallback className="bg-accent text-primary font-semibold">
                {employee.full_name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <h1 className="atlas-heading text-foreground">{employee.full_name}</h1>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-sm text-muted-foreground">
                {employee.role && <Badge variant="secondary" className="capitalize">{employee.role}</Badge>}
                <span className="break-all">{employee.email}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="week">Esta semana</SelectItem>
              <SelectItem value="month">Último mes</SelectItem>
              <SelectItem value="quarter">Último trimestre</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={handleAssignTask}>
            <Target className="h-4 w-4 mr-2" />
            Asignar Tarea
          </Button>
        </div>
      </div>

      <Workbench
        title="Rendimiento"
        mode="metrics"
        summary={
          stats && (
            <div className="atlas-metrics">
              <Card>
                <CardContent className="flex items-center gap-3.5 p-5">
                  <div className="atlas-symbol">
                    <Target className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-medium text-muted-foreground">Total de Tareas</h3>
                    <p className="text-2xl font-bold text-foreground tabular-nums">{stats.totalTasks}</p>
                    {stats.avgCompletionTime > 0 && (
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Prom. {stats.avgCompletionTime.toFixed(0)} min
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center gap-3.5 p-5">
                  <div className="atlas-symbol">
                    <CheckCircle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-medium text-muted-foreground">Completadas</h3>
                    <p className="text-2xl font-bold text-foreground tabular-nums">{stats.completedTasks}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {stats.completionRate.toFixed(0)}% de cumplimiento
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center gap-3.5 p-5">
                  <div className="atlas-symbol">
                    <Timer className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-medium text-muted-foreground">Pendientes</h3>
                    <p className="text-2xl font-bold text-foreground tabular-nums">{stats.pendingTasks}</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center gap-3.5 p-5">
                  <div className="atlas-symbol">
                    <BarChart3 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-medium text-muted-foreground">Vencidas</h3>
                    <p className="text-2xl font-bold text-foreground tabular-nums">{stats.overdueTasks}</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )
        }
      >
        <Tabs value={statusFilter} onValueChange={setStatusFilter} className="space-y-4">
          <TabsList>
            <TabsTrigger value="all">Todos ({taskBoards.length})</TabsTrigger>
            <TabsTrigger value="completed">Completados</TabsTrigger>
            <TabsTrigger value="pending">Pendientes</TabsTrigger>
            <TabsTrigger value="overdue">Vencidos</TabsTrigger>
          </TabsList>

          <TabsContent value={statusFilter} className="mt-0 space-y-4">
            {filteredBoards.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-14 px-6 text-center">
                  <div className="h-14 w-14 rounded-2xl bg-muted flex items-center justify-center mb-4">
                    <Calendar className="h-7 w-7 text-muted-foreground" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground">No se encontraron pizarrones</h3>
                  <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                    No hay pizarrones que coincidan con el período y filtro seleccionados.
                  </p>
                  <Button className="mt-5" onClick={handleAssignTask}>
                    <Target className="h-4 w-4 mr-2" />
                    Asignar Tarea
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid min-w-0 gap-4 xl:grid-cols-2">
                <ProgressiveList key={JSON.stringify([employeeId, dateRange, statusFilter])} rows={filteredBoards}>
                  {(board) => {
                    const total = board.tasks?.length || 0
                    const completed = board.tasks?.filter((t) => t.status === "completed").length || 0
                    const pending = board.tasks?.filter((t) => t.status === "pending").length || 0
                    const pct = total > 0 ? Math.round((completed / total) * 100) : 0
                    const isExpanded = expandedBoards.has(board.id)

                    return (
                      <Card key={board.id} className="transition-colors hover:border-primary/40">
                        <CardHeader className="pb-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <CardTitle className="text-base leading-snug">
                                {format(new Date(board.board_date), "dd 'de' MMMM 'de' yyyy", { locale: es })}
                              </CardTitle>
                              <CardDescription className="truncate mt-0.5">{board.title}</CardDescription>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Badge variant={board.status === "active" ? "default" : "secondary"}>
                                {board.status === "active" ? "Activo" : "Cerrado"}
                              </Badge>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => toggleBoardExpansion(board.id)}
                                aria-expanded={isExpanded}
                                aria-label={isExpanded ? "Ocultar tareas" : "Ver tareas"}
                                className="h-8 w-8"
                              >
                                {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              </Button>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                              <span>Progreso del pizarrón</span>
                              <span className="font-semibold text-foreground">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="rounded-lg bg-muted/50 p-2.5">
                              <p className="text-base font-bold text-foreground tabular-nums">{total}</p>
                              <p className="text-[11px] text-muted-foreground">Total</p>
                            </div>
                            <div className="rounded-lg bg-emerald-500/10 p-2.5">
                              <p className="text-base font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                                {completed}
                              </p>
                              <p className="text-[11px] text-muted-foreground">Completadas</p>
                            </div>
                            <div className="rounded-lg bg-amber-500/10 p-2.5">
                              <p className="text-base font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                                {pending}
                              </p>
                              <p className="text-[11px] text-muted-foreground">Pendientes</p>
                            </div>
                          </div>

                          {isExpanded && board.tasks && board.tasks.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-border">
                              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Tareas ({board.tasks.length})
                              </h4>
                              <div className="space-y-2">
                                {board.tasks.map((task) => (
                                  <div
                                    key={task.id}
                                    className="rounded-xl border border-border/60 bg-muted/40 p-3 space-y-2"
                                  >
                                    <p className="text-sm font-medium text-foreground">{task.title}</p>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <Badge variant="outline" className={`text-xs ${getStatusColor(task.status)}`}>
                                        {task.status === "pending"
                                          ? "Pendiente"
                                          : task.status === "in_progress"
                                            ? "En progreso"
                                            : "Completada"}
                                      </Badge>
                                      {task.priority && (
                                        <Badge variant="outline" className={`text-xs ${getPriorityColor(task.priority)}`}>
                                          {task.priority === "urgent"
                                            ? "Urgente"
                                            : task.priority === "high"
                                              ? "Alta"
                                              : task.priority === "medium"
                                                ? "Media"
                                                : "Baja"}
                                        </Badge>
                                      )}
                                      {task.due_time && (
                                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                                          <Clock className="h-3 w-3" />
                                          {task.due_time}
                                        </span>
                                      )}
                                      {task.estimated_time && (
                                        <span className="text-xs text-muted-foreground tabular-nums">
                                          Est. {task.estimated_time} min
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )
                  }}
                </ProgressiveList>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </Workbench>

      <TaskAssignmentModal
        isOpen={isAssignmentModalOpen}
        onClose={() => setIsAssignmentModalOpen(false)}
        selectedEmployeeId={employeeId}
        onTaskAssigned={handleTaskAssigned}
      />
    </div>
  )
}
