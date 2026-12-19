"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle, CheckCircle, XCircle, Clock, TrendingUp, Calendar } from "lucide-react"

interface BrandAlert {
  id: string
  orden_electronica: string
  acuerdo_marco: string
  brand_name: string
  status: "pending" | "attended" | "observed"
  notes: string | null
  created_at: string
  updated_at: string
}

interface StatsData {
  totalAlerts: number
  pendingAlerts: number
  attendedAlerts: number
  observedAlerts: number
  recentAlerts: number
  brandCounts: Record<string, number>
}

function getBrandBadge(brandName: string) {
  const colors = {
    WORLDLIFE: "bg-blue-500 text-white",
    "HOPE LIFE": "bg-green-500 text-white",
    ZEUS: "bg-purple-500 text-white",
    VALHALLA: "bg-orange-500 text-white",
  }

  return <Badge className={colors[brandName as keyof typeof colors] || "bg-gray-500 text-white"}>{brandName}</Badge>
}

interface BrandAlertsStatsProps {
  refreshTrigger?: number
}

export function BrandAlertsStats({ refreshTrigger }: BrandAlertsStatsProps) {
  const [stats, setStats] = useState<StatsData>({
    totalAlerts: 0,
    pendingAlerts: 0,
    attendedAlerts: 0,
    observedAlerts: 0,
    recentAlerts: 0,
    brandCounts: {},
  })
  const [loading, setLoading] = useState(true)

  const fetchStats = async (signal: AbortSignal) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ""}/api/brand-alerts`, {
        cache: "no-store",
        signal,
      })
      const result = await response.json()

      if (!response.ok) {
        console.error("Error fetching brand alerts from API:", result.error)
        return
      }

      const alerts: BrandAlert[] = result.data || []
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
      const summary: StatsData = {
        totalAlerts: alerts.length, pendingAlerts: 0, attendedAlerts: 0,
        observedAlerts: 0, recentAlerts: 0, brandCounts: Object.create(null),
      }
      for (const alert of alerts) {
        if (alert.status === "pending") summary.pendingAlerts++
        if (alert.status === "attended") summary.attendedAlerts++
        if (alert.status === "observed") summary.observedAlerts++
        if (Date.parse(alert.created_at) >= cutoff) summary.recentAlerts++
        summary.brandCounts[alert.brand_name] = (summary.brandCounts[alert.brand_name] ?? 0) + 1
      }
      if (!signal.aborted) setStats(summary)
    } catch (error) {
      if (!signal.aborted) console.error("Error in fetchStats:", error)
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    fetchStats(controller.signal)
    return () => controller.abort()
  }, [refreshTrigger])

  if (loading) {
    return <div>Cargando estadísticas...</div>
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {/* Total de alertas */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Alertas</CardTitle>
          <AlertTriangle className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalAlerts}</div>
          <p className="text-xs text-muted-foreground">Alertas detectadas</p>
        </CardContent>
      </Card>

      {/* Alertas pendientes */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Pendientes</CardTitle>
          <Clock className="h-4 w-4 text-yellow-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-yellow-600">{stats.pendingAlerts}</div>
          <p className="text-xs text-muted-foreground">Requieren atención</p>
        </CardContent>
      </Card>

      {/* Alertas atendidas */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Atendidas</CardTitle>
          <CheckCircle className="h-4 w-4 text-green-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-green-600">{stats.attendedAlerts}</div>
          <p className="text-xs text-muted-foreground">Procesadas correctamente</p>
        </CardContent>
      </Card>

      {/* Alertas observadas */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Observadas</CardTitle>
          <XCircle className="h-4 w-4 text-orange-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-orange-600">{stats.observedAlerts}</div>
          <p className="text-xs text-muted-foreground">Requieren observación</p>
        </CardContent>
      </Card>

      {/* Distribución por marca */}
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            Distribución por Marca
          </CardTitle>
          <CardDescription>Número de alertas por cada marca monitoreada</CardDescription>
        </CardHeader>
        <CardContent>
          {Object.keys(stats.brandCounts).length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay alertas por marca disponibles</p>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {Object.entries(stats.brandCounts).map(([brand, count]) => (
                <div key={brand} className="flex items-center justify-between">
                  {getBrandBadge(brand)}
                  <span className="text-lg font-bold">{count}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Actividad reciente */}
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Actividad Reciente
          </CardTitle>
          <CardDescription>Alertas detectadas recientemente</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold">{stats.recentAlerts}</div>
          <p className="text-sm text-muted-foreground">
            {stats.recentAlerts === 0
              ? "No hay alertas nuevas"
              : `${stats.recentAlerts} alerta${stats.recentAlerts > 1 ? "s" : ""} detectada${
                  stats.recentAlerts > 1 ? "s" : ""
                }`}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
