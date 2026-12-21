"use client"

import { ClarityPageHeader } from "@/components/ui/clarity-header"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Clock, Download, Filter, CalendarCheck, AlertCircle, ChevronLeft, ChevronRight, Calculator, Calendar as CalendarIcon, User } from "lucide-react"
import { useEffect, useState, useMemo } from "react"
import { attendancePeriod } from "@/lib/activity-reads"
import { format, parseISO, startOfWeek, endOfWeek, addDays, isSameDay, subWeeks, addWeeks, startOfDay, endOfDay } from "date-fns"
import { es } from "date-fns/locale"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"

type AttendanceRecord = {
    id: string
    user_id: string
    attendance_date: string
    check_in_time: string | null
    check_out_time: string | null
    lunch_start_time: string | null
    lunch_end_time: string | null
    worked_hours: number | null
    is_late: boolean | null
    late_minutes: number | null
    notes: string | null
    profiles?: {
        full_name: string
        avatar_url: string | null
        email: string
    } | null
}

export default function AttendancePage() {
    const [attendance, setAttendance] = useState<AttendanceRecord[]>([])
    const [loading, setLoading] = useState(true)
    const [currentDate, setCurrentDate] = useState(new Date())
    const [selectedDay, setSelectedDay] = useState<Date | null>(new Date()) // Default to today

    // Calculate start and end of the currently viewed week
    const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 }) // Monday
    const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 })   // Sunday

    const start = format(weekStart, "yyyy-MM-dd")
    const end = format(weekEnd, "yyyy-MM-dd")
    const [failed, setFailed] = useState(false)
    const [revision, setRevision] = useState(0)
    useEffect(() => {
        const controller = new AbortController()
        setLoading(true)
        setFailed(false)
        setAttendance([])
        attendancePeriod<AttendanceRecord>(null, start, end, controller.signal).then(rows => {
            if (!controller.signal.aborted) {
                setAttendance(rows.sort((a, b) => (a.check_in_time ?? "~").localeCompare(b.check_in_time ?? "~")))
            }
        }).catch(() => {
            if (!controller.signal.aborted) setFailed(true)
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false)
        })
        return () => controller.abort()
    }, [start, end, revision])

    const formatTime = (timeString: string | null) => {
        if (!timeString) return "--:--"
        try {
            return format(parseISO(timeString), "HH:mm")
        } catch {
            return "--:--"
        }
    }

    // Generate array of 7 days for the cards
    const weekDays = Array.from({ length: 7 }).map((_, i) => addDays(weekStart, i))

    // Filter attendance for the list view (either selected day or all week)
    const byDay = useMemo(() => {
        const days = new Map<string, AttendanceRecord[]>()
        for (const row of attendance) {
            const list = days.get(row.attendance_date) ?? []
            list.push(row)
            days.set(row.attendance_date, list)
        }
        return days
    }, [attendance])
    if (failed) return <div role="alert">No se pudo cargar la semana.
        <Button onClick={() => setRevision(n => n + 1)}>Reintentar</Button></div>
    const filteredAttendance = selectedDay ? byDay.get(format(selectedDay, "yyyy-MM-dd")) ?? [] : attendance
    const getDayStats = (date: Date) => {
        const records = byDay.get(format(date, "yyyy-MM-dd")) ?? []
        const total = records.length
        const late = records.filter(r => r.is_late).length
        const onTime = total - late
        // Explicitly cast to number to fix type error if records is empty or calculated values are NaN
        const punctuality = total > 0 ? Math.round((onTime / total) * 100) : 0

        return { total, late, onTime, punctuality }
    }

    return (
        <div className="space-y-6">
            {/* Header Section */}
            <ClarityPageHeader
                eyebrow="Recursos Humanos"
                title="Asistencia"
                description={`Semana del ${format(weekStart, "d 'de' MMMM", { locale: es })} al ${format(weekEnd, "d 'de' MMMM", { locale: es })}`}
                actions={
                    <div className="flex items-center gap-1 bg-muted p-0.5 rounded-lg border border-border">
                        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Semana anterior" onClick={() => setCurrentDate(subWeeks(currentDate, 1))}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setCurrentDate(new Date())} className="h-8 text-xs font-medium">
                            Hoy
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Semana siguiente" onClick={() => setCurrentDate(addWeeks(currentDate, 1))}>
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                }
            />

            {/* Week Grid Cards */}
            <div className="grid grid-cols-7 gap-1 lg:gap-2">
                {weekDays.map((date) => {
                    const stats = getDayStats(date)
                    const isSelected = selectedDay && isSameDay(date, selectedDay)
                    const isToday = isSameDay(date, new Date())

                    return (
                        <Button
                            type="button"
                            variant="ghost"
                            aria-pressed={!!isSelected}
                            aria-label={format(date, "EEEE d MMMM", { locale: es }) + ", " + stats.total + " registros"}
                            key={date.toISOString()}
                            onClick={() => setSelectedDay(isSelected ? null : date)}
                            className={cn(
                                "relative flex h-auto min-w-0 flex-col items-stretch justify-start gap-1 rounded-xl border px-0 py-2 xl:p-3",
                                isSelected
                                    ? "bg-primary text-primary-foreground border-primary shadow-sm hover:bg-primary/90 hover:text-primary-foreground"
                                    : "bg-card text-card-foreground hover:bg-accent/50",
                                isToday && !isSelected && "border-primary ring-1 ring-primary/20"
                            )}
                        >
                            {/* Day Header */}
                            <span className="flex flex-col items-center gap-1 xl:flex-row xl:items-start xl:justify-between">
                                <span className="flex flex-col">
                                    <span className={cn("text-xs font-medium uppercase", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                                        {format(date, "EEE", { locale: es })}
                                    </span>
                                    <span className="text-lg font-bold">
                                        {format(date, "d")}
                                    </span>
                                </span>
                                {stats.total > 0 && (
                                    <span className={cn("text-xs font-bold px-1.5 py-0.5 rounded-full",
                                        isSelected ? "bg-white/20" : "bg-primary/10 text-primary"
                                    )}>
                                        {stats.total}
                                    </span>
                                )}
                            </span>

                            {/* Day Stats (only if data exists) */}
                            {stats.total > 0 ? (
                                <span className="mt-auto hidden space-y-1.5 xl:block">
                                    <span className="flex justify-between text-[10px]">
                                        <span>Puntualidad</span>
                                        <span>{stats.punctuality}%</span>
                                    </span>
                                    <Progress value={stats.punctuality} className={cn("h-1", isSelected ? "bg-black/20" : "")} indicatorClassName={cn(isSelected ? "bg-white" : "bg-green-500")} />

                                    <span className="flex gap-2 text-[10px] mt-2 pt-2 border-t border-dashed border-gray-400/20">
                                        <span className={cn("flex items-center gap-1", isSelected ? "text-primary-foreground" : "text-emerald-700 dark:text-emerald-400")}>
                                            <Clock className="w-3 h-3" /> {stats.onTime}
                                        </span>
                                        {stats.late > 0 && (
                                            <span className={cn("flex items-center gap-1", isSelected ? "text-primary-foreground" : "text-red-500")}>
                                                <AlertCircle className="w-3 h-3" /> {stats.late}
                                            </span>
                                        )}
                                    </span>
                                </span>
                            ) : (
                                <span className="mt-auto hidden pt-4 text-center xl:block">
                                    <span className={cn("text-[10px] italic", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                                        Sin registros
                                    </span>
                                </span>
                            )}
                        </Button>
                    )
                })}
            </div>

            {/* Detail Table */}
            <Card className="border-none shadow-sm bg-transparent">
                <div className="flex items-center justify-between mb-4 px-1">
                    <div>
                        <h2 className="text-lg font-semibold flex items-center gap-2">
                            {selectedDay
                                ? `Registros del ${format(selectedDay, "EEEE d 'de' MMMM", { locale: es })}`
                                : "Todos los registros de la semana"}
                        </h2>
                    </div>

                    <div className="flex gap-2">
                        {/* Add actions here if needed */}
                    </div>
                </div>

                <div className="rounded-xl border bg-card">
                    {loading ? (
                        <div className="h-[300px] flex items-center justify-center">
                            <div className="flex flex-col items-center gap-2">
                                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                                <p className="text-sm text-muted-foreground">Cargando asistencia...</p>
                            </div>
                        </div>
                    ) : filteredAttendance.length === 0 ? (
                        <div className="h-[300px] flex flex-col items-center justify-center p-8 text-center">
                            <div className="h-16 w-16 bg-muted/30 rounded-full flex items-center justify-center mb-4">
                                <CalendarIcon className="h-8 w-8 text-muted-foreground/50" />
                            </div>
                            <h3 className="text-lg font-medium text-foreground">No hay registros</h3>
                            <p className="text-muted-foreground max-w-sm mt-1">
                                {selectedDay
                                    ? "No se encontraron marcaciones para el día seleccionado."
                                    : "No hay registros de asistencia para esta semana."}
                            </p>
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[300px]">Colaborador</TableHead>
                                    <TableHead>Hora Entrada</TableHead>
                                    <TableHead>Inicio Almuerzo</TableHead>
                                    <TableHead>Fin Almuerzo</TableHead>
                                    <TableHead>Hora Salida</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Horas Trabajadas</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredAttendance.map((record) => (
                                    <TableRow key={record.id} className="hover:bg-muted/50 transition-colors">
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <Avatar className="h-9 w-9 border">
                                                    <AvatarImage src={record.profiles?.avatar_url || ""} />
                                                    <AvatarFallback className="bg-primary/10 text-primary font-medium">
                                                        {record.profiles?.full_name?.substring(0, 2).toUpperCase() || "U"}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div className="flex flex-col">
                                                    <span className="font-medium text-sm">{record.profiles?.full_name || "Usuario Desconocido"}</span>
                                                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                                                        <User className="w-3 h-3" />
                                                        {record.profiles?.email}
                                                    </span>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <div className="p-1.5 bg-green-500/10 text-green-600 rounded-md">
                                                    <Clock className="w-4 h-4" />
                                                </div>
                                                <span className="font-mono text-sm font-medium">
                                                    {formatTime(record.check_in_time)}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <span className="font-mono text-sm text-muted-foreground">
                                                {formatTime(record.lunch_start_time || null)}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <span className="font-mono text-sm text-muted-foreground">
                                                {formatTime(record.lunch_end_time || null)}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <div className="p-1.5 bg-orange-500/10 text-orange-600 rounded-md">
                                                    <Clock className="w-4 h-4" />
                                                </div>
                                                <span className="font-mono text-sm font-medium text-muted-foreground">
                                                    {formatTime(record.check_out_time)}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            {record.is_late ? (
                                                <Badge variant="destructive" className="pl-1 pr-2 py-0.5 h-6 gap-1 font-normal">
                                                    <AlertCircle className="w-3 h-3 fill-current" />
                                                    <span>Tardanza ({record.late_minutes}m)</span>
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline" className="pl-1 pr-2 py-0.5 h-6 gap-1 font-normal bg-green-50 text-green-700 border-green-200 hover:bg-green-50 hover:text-green-800">
                                                    <CalendarCheck className="w-3 h-3" />
                                                    <span>Puntual</span>
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="inline-flex items-center gap-2 justify-end">
                                                <span className="font-bold text-sm tabular-nums">{record.worked_hours || "0.00"}</span>
                                                <span className="text-xs text-muted-foreground">hrs</span>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </div>
            </Card>
        </div>
    )
}
