"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DollarSign, ShoppingCart, Package, Building2, Users, TrendingUp, Calendar, Award } from "lucide-react"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts"

type MarketStats = Awaited<ReturnType<typeof import("@/lib/open-data").getMarketStats>>

export function MarketStatsDashboard({ initialStats }: { initialStats?: MarketStats }) {
  const [retryStats, setRetryStats] = useState<MarketStats>(null)
  const [loading, setLoading] = useState(!initialStats)
  const stats = initialStats ?? retryStats

  useEffect(() => {
    if (initialStats) return
    const controller = new AbortController()
    const { signal } = controller
    const loadStats = async () => {
      setLoading(true)
      try {
        const period = new URLSearchParams(window.location.search).get("period") || "6months"
        const response = await fetch(`/api/open-data/market-stats?period=${encodeURIComponent(period)}`, { signal })
        const result = await response.json()
        if (result.success && !signal.aborted) setRetryStats(result.data)
      } catch (error) {
        if (!signal.aborted) console.error("Error loading market stats:", error)
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    loadStats()
    return () => controller.abort()
  }, [initialStats])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: "PEN",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("es-PE").format(num)
  }

  const formatPercentage = (num: number) => {
    return `${num > 0 ? "+" : ""}${num.toFixed(1)}%`
  }

  if (loading && !initialStats) {
    return <div className="h-[400px] flex items-center justify-center"><div className="animate-spin h-8 w-8 border-2 border-[#F49050] rounded-full border-t-transparent"></div></div>
  }

  if (!stats) {
    return <div className="text-center p-4">No data available</div>
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center justify-between gap-3 mb-3">
          <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-[#F49050]" />
            Monto total
          </span>
          <DollarSign className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
          {formatCurrency(stats.totalAmount)}
        </div>
        <div className="mt-2.5 flex items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums ${
              stats.growthRate >= 0
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "bg-destructive/10 text-destructive"
            }`}
          >
            <TrendingUp className="h-3 w-3" />
            {formatPercentage(stats.growthRate)}
          </span>
          <span className="text-muted-foreground">vs periodo anterior</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-muted-foreground text-[11px] mb-1 uppercase font-medium tracking-wider">Órdenes</div>
          <div className="text-xl font-semibold tabular-nums text-foreground">{formatNumber(stats.totalOrders)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-muted-foreground text-[11px] mb-1 uppercase font-medium tracking-wider">Proveedores</div>
          <div className="text-xl font-semibold tabular-nums text-foreground">{formatNumber(stats.totalSuppliers)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-muted-foreground text-[11px] mb-1 uppercase font-medium tracking-wider">Entidades</div>
          <div className="text-xl font-semibold tabular-nums text-foreground">{formatNumber(stats.totalEntities)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-muted-foreground text-[11px] mb-1 uppercase font-medium tracking-wider">Ticket prom.</div>
          <div className="text-xl font-semibold tabular-nums text-foreground">{formatCurrency(stats.avgOrderValue)}</div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">Top 5 categorías</h3>
        </div>
        <div className="divide-y divide-border">
          {stats.topCategories && stats.topCategories.slice(0, 5).map((cat: any, i: number) => (
            <div key={i} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs font-mono text-muted-foreground tabular-nums">{i + 1}</span>
                <span className="truncate text-foreground" title={cat.category}>{cat.category}</span>
              </div>
              <span className="font-semibold tabular-nums text-foreground shrink-0">{formatCurrency(cat.amount)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
