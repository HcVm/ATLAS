"use client"

import { useState, useEffect } from "react"
import { ClarityFilterCard } from "@/components/ui/clarity-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { AlertCircle, Layers, DollarSign, FileText, ShoppingCart } from "lucide-react"

interface CategoryRanking {
  categoria: string
  totalUnits: number
  totalAmount: number
  totalOrders: number
  totalCatalogs: number
  totalBrands: number
  totalSuppliers: number
  avgOrderValue: number
}

interface RankingsByCategoryProps {
  period: string
}

const renderGradients = () => (
  <defs>
    <linearGradient id="colorCategoryAmount" x1="0" y1="0" x2="1" y2="0">
      <stop offset="5%" stopColor="#10B981" stopOpacity={0.8} />
      <stop offset="95%" stopColor="#10B981" stopOpacity={0.1} />
    </linearGradient>
  </defs>
)

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card border border-border rounded-xl p-3 shadow-xl">
        <p className="font-semibold text-foreground text-sm mb-2">{label}</p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center gap-2 text-xs mb-1">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill }} />
            <span className="text-muted-foreground">{entry.name}:</span>
            <span className="font-bold text-slate-700 dark:text-slate-300">
               {entry.name === "Monto" ? `S/ ${entry.value}M` : entry.value.toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    )
  }
  return null
}

export function RankingsByCategory({ period }: RankingsByCategoryProps) {
  const [data, setData] = useState<{
    rankings: CategoryRanking[]
    stats: any
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch(`/api/open-data/rankings-by-category?period=${period}`)
        const result = await response.json()
        if (result.success) {
          setData(result.data)
          setError(null)
        } else {
          setError(result.error || "Error fetching data")
        }
      } catch (error) {
        console.error("[v0] Error fetching rankings by category:", error)
        setError("Error al cargar los rankings")
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [period])

  if (loading) {
    return (
       <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
          {[...Array(4)].map((_, i) => (
             <div key={i} className="h-32 bg-muted rounded-xl"></div>
          ))}
       </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center gap-3 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-400">
        <AlertCircle className="h-5 w-5" />
        <div>
          <h4 className="font-semibold">Error al cargar datos</h4>
          <p className="text-sm">{error}</p>
        </div>
      </div>
    )
  }

  if (!data || data.rankings.length === 0) {
    return (
      <Card className="bg-card border-border">
         <CardContent className="p-12 text-center text-muted-foreground">
            No hay datos disponibles para el período seleccionado
         </CardContent>
      </Card>
    )
  }

  const chartData = data.rankings.slice(0, 10).map((category) => ({
    name: category.categoria.length > 20 ? category.categoria.substring(0, 20) + "..." : category.categoria,
    fullName: category.categoria,
    amount: Math.round((category.totalAmount / 1000000) * 10) / 10,
  }))

  // Cálculo de Pareto
  const totalAmount = data.rankings.reduce((sum, item) => sum + item.totalAmount, 0)
  let cumulativeAmount = 0
  const categoriesWithShare = data.rankings.map(item => {
     cumulativeAmount += item.totalAmount
     return {
        ...item,
        share: (item.totalAmount / totalAmount) * 100,
        cumulativeShare: (cumulativeAmount / totalAmount) * 100
     }
  })

  const top80Count = categoriesWithShare.filter(c => c.cumulativeShare <= 80).length
  const paretoText = `El 80% del valor transaccionado se concentra en solo ${top80Count} categorías (de ${data.rankings.length}).`

  return (
    <div className="space-y-6">
       {/* Insight Panel */}
       <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
             <div className="space-y-1.5">
                <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Análisis de concentración (Pareto)
                </span>
                <h3 className="text-lg font-semibold text-foreground">{paretoText}</h3>
                <p className="text-sm text-muted-foreground max-w-2xl">
                   Enfocar esfuerzos en estas categorías maximizará el impacto comercial.
                </p>
             </div>
             <div className="rounded-xl border border-border bg-muted/40 px-5 py-4 min-w-[210px] text-center shrink-0">
                <div className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">{(categoriesWithShare[0]?.share || 0).toFixed(1)}%</div>
                <div className="text-[11px] text-muted-foreground uppercase tracking-wider mt-1">Share categoría líder</div>
                <div className="text-xs font-medium text-foreground mt-1 truncate max-w-[180px] mx-auto">{categoriesWithShare[0]?.categoria}</div>
             </div>
          </div>
       </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <ClarityFilterCard label="Categorías" value={data.stats.totalCategories} note="Activas en el periodo" tone="neutral" />
        <ClarityFilterCard label="Monto total" value={`S/ ${(data.stats.totalAmount / 1000000).toFixed(1)}M`} note="Valor adjudicado" tone="emerald" />
        <ClarityFilterCard label="Registros totales" value={data.stats.totalRecords.toLocaleString()} note="Líneas analizadas" tone="neutral" />
        <ClarityFilterCard label="Categorías únicas" value={data.rankings.length} note="Con transacciones" tone="coral" />
      </div>

      <Card className="bg-card border-border shadow-none rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground">Top 10 categorías por monto</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
              {renderGradients()}
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" horizontal={true} vertical={false} />
              <XAxis type="number" tick={{ fill: '#71717A', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis dataKey="name" type="category" width={180} tick={{ fill: '#71717A', fontSize: 11, fontWeight: 500 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
              <Bar dataKey="amount" name="Monto" fill="url(#colorCategoryAmount)" radius={[0, 6, 6, 0]} barSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="bg-card border-border shadow-none rounded-2xl overflow-hidden">
        <CardHeader className="border-b border-border">
          <CardTitle className="text-base font-semibold text-foreground">Detalle de categorías ({data.rankings.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-border">
            {data.rankings.map((category, index) => (
              <div key={category.categoria} className="p-5 hover:bg-muted/30 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                       <span className="text-xs font-mono text-muted-foreground tabular-nums">#{index + 1}</span>
                       <h3 className="font-semibold text-foreground text-sm">
                         {category.categoria}
                       </h3>
                       {index < top80Count && (
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25 text-[10px]">Top 80%</Badge>
                       )}
                    </div>
                    
                    {/* Barra de progreso visual del share */}
                    <div className="w-full max-w-md h-1.5 bg-muted rounded-full mb-3 overflow-hidden">
                       <div 
                          className="h-full bg-emerald-500 rounded-full" 
                          style={{ width: `${(category.totalAmount / totalAmount) * 100}%` }} 
                       />
                    </div>

                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <Badge variant="outline" className="text-xs border-border bg-muted/40 text-muted-foreground">
                        {category.totalCatalogs} catálogos
                      </Badge>
                      <Badge variant="outline" className="text-xs border-border bg-muted/40 text-muted-foreground">
                        {category.totalBrands} marcas
                      </Badge>
                      <Badge variant="outline" className="text-xs border-border bg-muted/40 text-muted-foreground">
                        {category.totalSuppliers} proveedores
                      </Badge>
                      <Badge variant="outline" className="text-xs border-border bg-muted/40 text-muted-foreground">
                        {category.totalOrders.toLocaleString()} órdenes
                      </Badge>
                      <Badge variant="secondary" className="text-xs bg-muted text-muted-foreground tabular-nums">
                         Ticket prom.: S/ {(category.totalAmount / category.totalOrders).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </Badge>
                    </div>
                  </div>
                  <div className="text-right whitespace-nowrap shrink-0">
                    <div className="text-lg font-semibold tabular-nums text-foreground">
                      S/ {(category.totalAmount / 1000000).toFixed(2)}M
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">{category.totalUnits.toLocaleString()} unidades</div>
                    <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                       {((category.totalAmount / totalAmount) * 100).toFixed(1)}% share
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
