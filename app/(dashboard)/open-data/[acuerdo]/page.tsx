import { Workbench } from "@/components/ui/workbench"
import { notFound } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ArrowLeft, AlertCircle, Building, Package, DollarSign, Calendar, TrendingUp } from "lucide-react"
import Link from "next/link"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"
import { OpenDataTable } from "@/components/open-data/open-data-table"
import { OpenDataFilters } from "@/components/open-data/open-data-filters"
import { ExportButtons } from "@/components/open-data/export-buttons"

// Definir los acuerdos marco válidos
const ACUERDOS_MARCO = {
  "EXT-CE-2024-11 MOBILIARIO EN GENERAL": {
    id: "EXT-CE-2024-11",
    name: "Mobiliario en General",
    description: "Datos de compras de mobiliario y equipamiento para oficinas y espacios públicos",
    color: "from-blue-500 to-cyan-500",
    bgLight: "bg-blue-50 dark:bg-blue-900/20",
    icon: "🪑",
    fullName: "EXT-CE-2024-11 MOBILIARIO EN GENERAL",
    status: "inactive",
  },
  "EXT-CE-2025-11 MOBILIARIO EN GENERAL": {
    id: "EXT-CE-2025-11",
    name: "Mobiliario en General (2025)",
    description: "Acuerdo marco para la adquisición de mobiliario en general",
    color: "from-blue-600 to-indigo-600",
    bgLight: "bg-blue-50 dark:bg-blue-900/20",
    icon: "🪑",
    status: "active",
  },
  "EXT-CE-2024-12 TUBERIAS, PINTURAS, CERAMICOS, SANITARIOS, ACCESORIOS Y COMPLEMENTOS EN GENERAL": {
    id: "EXT-CE-2024-12",
    name: "Tuberías y Acabados",
    description: "Acuerdo marco para tuberías, pinturas, cerámicos, sanitarios y complementos",
    color: "from-amber-500 to-orange-500",
    bgLight: "bg-amber-50 dark:bg-amber-900/20",
    icon: "🔧",
    status: "active",
  },
  "EXT-CE-2024-3 MATERIALES E INSUMOS DE LIMPIEZA, PAPELES PARA ASEO Y LIMPIEZA": {
    id: "EXT-CE-2024-3",
    name: "Materiales de Limpieza",
    description: "Acuerdo marco para materiales e insumos de limpieza",
    color: "from-green-500 to-emerald-600",
    bgLight: "bg-green-50 dark:bg-green-900/20",
    icon: "🧹",
    status: "active",
  },
  "EXT-CE-2024-16 ACCESORIOS DOMÉSTICOS Y BIENES PARA USOS DIVERSOS": {
    id: "EXT-CE-2024-16",
    name: "Accesorios Domésticos",
    description: "Accesorios domésticos y bienes para usos diversos en instituciones públicas",
    color: "from-teal-500 to-emerald-500",
    bgLight: "bg-teal-50 dark:bg-teal-900/20",
    icon: "🏠",
    status: "active",
  },
  "EXT-CE-2024-26 MAQUINAS, EQUIPOS Y HERRAMIENTAS PARA JARDINERIA, SILVICULTURA Y AGRICULTURA": {
    id: "EXT-CE-2024-26",
    name: "Jardinería y Agricultura",
    description: "Máquinas, equipos y herramientas para jardinería, silvicultura y agricultura",
    color: "from-orange-500 to-red-500",
    bgLight: "bg-orange-50 dark:bg-orange-900/20",
    icon: "🌱",
    status: "active",
  },
}

interface PageProps {
  params: Promise<{
    acuerdo: string
  }>
  searchParams: Promise<{
    page?: string
    search?: string
    entidad?: string
    proveedor?: string
    fecha_desde?: string
    fecha_hasta?: string
    download?: string
  }>
}

async function getAcuerdoData(acuerdoMarcoFullString: string, searchParams: any, exportAll = false) {
  const supabase = await createAuthenticatedServerClient()

  try {
    const acuerdoInfo = ACUERDOS_MARCO[acuerdoMarcoFullString as keyof typeof ACUERDOS_MARCO]
    if (!acuerdoInfo) {
      return { data: [], count: 0, error: "Acuerdo marco no válido", currentPage: 1, totalPages: 0 }
    }
    const codigoAcuerdoMarco = acuerdoInfo.id

    let query = supabase
      .from("open_data_entries")
      .select("*", { count: "exact" })
      .eq("codigo_acuerdo_marco", codigoAcuerdoMarco)
      .order("fecha_aceptacion", { ascending: false })

    if (searchParams.search && searchParams.search.trim()) {
      const searchTerm = searchParams.search.trim()
      query = query.or(
        `descripcion_ficha_producto.ilike.%${searchTerm}%,razon_social_entidad.ilike.%${searchTerm}%,razon_social_proveedor.ilike.%${searchTerm}%`,
      )
    }

    if (searchParams.entidad && searchParams.entidad.trim()) {
      query = query.ilike("razon_social_entidad", `%${searchParams.entidad.trim()}%`)
    }

    if (searchParams.proveedor && searchParams.proveedor.trim()) {
      query = query.ilike("razon_social_proveedor", `%${searchParams.proveedor.trim()}%`)
    }

    if (searchParams.fecha_desde) {
      query = query.gte("fecha_publicacion", searchParams.fecha_desde)
    }

    if (searchParams.fecha_hasta) {
      query = query.lte("fecha_publicacion", searchParams.fecha_hasta)
    }

    if (exportAll) {
      const { data, error, count } = await query

      if (error) {
        console.error("Supabase error:", error)
        return { data: [], count: 0, error: error.message }
      }

      return {
        data: data || [],
        count: count || 0,
        error: null,
        currentPage: 1,
        totalPages: 1,
      }
    }

    const page = Math.max(1, Number.parseInt(searchParams.page || "1"))
    const pageSize = 50
    const from = (page - 1) * pageSize
    const to = from + pageSize - 1

    const { data, error, count } = await query.range(from, to)

    if (error) {
      console.error("Supabase error:", error)
      return { data: [], count: 0, error: error.message }
    }

    return {
      data: data || [],
      count: count || 0,
      error: null,
      currentPage: page,
      totalPages: Math.ceil((count || 0) / pageSize),
    }
  } catch (error) {
    console.error("Error in getAcuerdoData:", error)
    return { data: [], count: 0, error: "Error interno del servidor", currentPage: 1, totalPages: 0 }
  }
}

async function getAcuerdoStats(acuerdoMarcoFullString: string) {
  const supabase = await createAuthenticatedServerClient()

  try {
    const acuerdoInfo = ACUERDOS_MARCO[acuerdoMarcoFullString as keyof typeof ACUERDOS_MARCO]
    if (!acuerdoInfo) {
      return { totalMonto: 0, totalEntidades: 0, totalProveedores: 0, ordersLastMonth: 0 }
    }
    const codigoAcuerdoMarco = acuerdoInfo.id

    const { data, error } = await supabase
      .from("open_data_entries")
      .select("monto_total_entrega, razon_social_entidad, razon_social_proveedor, fecha_aceptacion")
      .eq("codigo_acuerdo_marco", codigoAcuerdoMarco)

    if (error) {
      console.error("Error fetching stats:", error)
      return { totalMonto: 0, totalEntidades: 0, totalProveedores: 0, ordersLastMonth: 0 }
    }

    const totalMonto = data?.reduce((sum, item) => sum + (Number(item.monto_total_entrega) || 0), 0) || 0
    const entidadesUnicas = new Set(data?.map((item) => item.razon_social_entidad).filter(Boolean)).size
    const proveedoresUnicos = new Set(data?.map((item) => item.razon_social_proveedor).filter(Boolean)).size

    // Calculate orders last month (simple approximation)
    const now = new Date()
    const lastMonth = new Date(now.setMonth(now.getMonth() - 1))
    const ordersLastMonth = data?.filter(item => new Date(item.fecha_aceptacion) > lastMonth).length || 0

    return {
      totalMonto,
      totalEntidades: entidadesUnicas,
      totalProveedores: proveedoresUnicos,
      ordersLastMonth
    }
  } catch (error) {
    console.error("Error in getAcuerdoStats:", error)
    return { totalMonto: 0, totalEntidades: 0, totalProveedores: 0, ordersLastMonth: 0 }
  }
}

function formatAcuerdoMonto(amount: number): string {
  if (amount >= 1_000_000) return `S/ ${(amount / 1_000_000).toFixed(2)}M`
  return `S/ ${amount.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function StatsCards({ stats }: { stats: any }) {
  return (
    <div className="atlas-metrics">
      <Card>
        <CardContent className="flex items-center gap-3.5 p-5">
          <div className="atlas-symbol">
            <DollarSign className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-medium text-muted-foreground">Monto Total</h3>
            <p className="text-2xl font-bold text-foreground tabular-nums truncate">
              {formatAcuerdoMonto(stats.totalMonto || 0)}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-center gap-3.5 p-5">
          <div className="atlas-symbol">
            <Building className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-medium text-muted-foreground">Entidades</h3>
            <p className="text-2xl font-bold text-foreground tabular-nums">
              {(stats.totalEntidades || 0).toLocaleString("es-PE")}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-center gap-3.5 p-5">
          <div className="atlas-symbol">
            <Package className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-medium text-muted-foreground">Proveedores</h3>
            <p className="text-2xl font-bold text-foreground tabular-nums">
              {(stats.totalProveedores || 0).toLocaleString("es-PE")}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-center gap-3.5 p-5">
          <div className="atlas-symbol">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-medium text-muted-foreground">Último Mes</h3>
            <p className="text-2xl font-bold text-foreground tabular-nums">
              {(stats.ordersLastMonth || 0).toLocaleString("es-PE")}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export default async function AcuerdoMarcoPage({ params, searchParams }: PageProps) {
  const { acuerdo } = await params
  const acuerdoMarco = decodeURIComponent(acuerdo)
  const resolvedSearchParams = await searchParams

  if (!ACUERDOS_MARCO[acuerdoMarco as keyof typeof ACUERDOS_MARCO]) {
    notFound()
  }

  const acuerdoInfo = ACUERDOS_MARCO[acuerdoMarco as keyof typeof ACUERDOS_MARCO]
  const isInactive = acuerdoInfo?.status === "inactive"

  const [result, stats] = await Promise.all([
    getAcuerdoData(acuerdoMarco, resolvedSearchParams),
    getAcuerdoStats(acuerdoMarco),
  ])

  const { data, count, error, currentPage, totalPages } = result

  if (error) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="items-center text-center">
          <div className="p-3 rounded-xl bg-destructive/10 text-destructive mb-2">
            <AlertCircle className="h-7 w-7" />
          </div>
          <h1 className="atlas-heading">Error al cargar los datos</h1>
          <CardDescription>
            No se pudo consultar el acuerdo. Revisa tu sesión y vuelve a intentarlo.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild>
            <Link href="/open-data">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Datos Abiertos
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="min-w-0 w-full space-y-6">
      <section className="rounded-2xl border border-border bg-accent/55 p-5 sm:p-6 space-y-4">
        <Button asChild variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground -ml-2">
          <Link href="/open-data">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver al Catálogo
          </Link>
        </Button>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 shrink-0 rounded-2xl border border-border bg-card flex items-center justify-center text-3xl shadow-sm">
              {acuerdoInfo.icon}
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="font-mono bg-card">
                  {acuerdoInfo.id}
                </Badge>
                {isInactive ? (
                  <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25">
                    Histórico
                  </Badge>
                ) : (
                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25">
                    Activo
                  </Badge>
                )}
              </div>
              <h1 className="atlas-heading text-foreground">{acuerdoInfo.name}</h1>
              <p className="text-muted-foreground max-w-2xl leading-relaxed">{acuerdoInfo.description}</p>
            </div>
          </div>

          {!isInactive && (
            <div className="shrink-0">
              <ExportButtons
                data={data}
                acuerdoMarco={acuerdoInfo.name}
                searchParams={resolvedSearchParams}
                acuerdoMarcoFullString={acuerdoMarco}
                variant="outline"
              />
            </div>
          )}
        </div>
      </section>

      <Workbench title="Resumen del acuerdo" mode="metrics" summary={<StatsCards stats={stats} />}>
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-primary" />
                  Registro de Operaciones
                </CardTitle>
                <CardDescription className="mt-1 tabular-nums">
                  {count.toLocaleString("es-PE")} transacciones registradas en el sistema
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-5 sm:p-6 space-y-5">
            <OpenDataFilters searchParams={resolvedSearchParams} />
            <div className="rounded-xl border border-border overflow-hidden bg-card">
              <OpenDataTable data={data} currentPage={currentPage || 1} totalPages={totalPages || 1} totalRecords={count} />
            </div>
          </CardContent>
        </Card>
      </Workbench>
    </div>
  )
}
