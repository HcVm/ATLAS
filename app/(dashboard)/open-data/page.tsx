import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"
import { Suspense } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Database, FileText, Eye, Calendar, AlertTriangle, TrendingUp, ArrowUpRight, FileSpreadsheet, CheckCircle2 } from "lucide-react"
import Link from "next/link"
import { createServerClient } from "@/lib/supabase-server"
import { getAuthenticatedActor } from "@/lib/server-auth"
import { BrandAlertsPreview } from "@/components/open-data/brand-alerts-preview"
import { SettingsDialog } from "./_components/settings-dialog"
import { OpenDataCatalog } from "@/types/open-data"

export const dynamic = "force-dynamic"

// Fallback data in case DB is empty
const DEFAULT_ACUERDOS_MARCO: OpenDataCatalog[] = [
  {
    id: "EXT-CE-2024-11",
    name: "Mobiliario en General",
    description: "Datos de compras de mobiliario y equipamiento para oficinas y espacios públicos",
    color: "from-blue-500 to-cyan-500",
    icon: "🪑",
    full_name: "EXT-CE-2024-11 MOBILIARIO EN GENERAL",
    status: "inactive",
  },
  {
    id: "EXT-CE-2025-11",
    name: "Mobiliario en General",
    description: "Acuerdo marco reemplazante para mobiliario en general (vigente 2025)",
    color: "from-blue-600 to-indigo-600",
    icon: "🪑",
    full_name: "EXT-CE-2025-11 MOBILIARIO EN GENERAL",
    status: "active",
  },
  {
    id: "EXT-CE-2024-12",
    name: "Tuberías y Acabados",
    description: "Acuerdo marco para materiales de construcción y acabados",
    color: "from-amber-500 to-orange-500",
    icon: "🔧",
    full_name: "EXT-CE-2024-12 TUBERIAS, PINTURAS, CERAMICOS, SANITARIOS, ACCESORIOS Y COMPLEMENTOS EN GENERAL",
    status: "active",
  },
  {
    id: "EXT-CE-2024-3",
    name: "Materiales de Limpieza",
    description: "Acuerdo marco para materiales e insumos de limpieza, papeles para aseo y limpieza",
    color: "from-emerald-500 to-green-600",
    icon: "🧹",
    full_name: "EXT-CE-2024-3 MATERIALES E INSUMOS DE LIMPIEZA, PAPELES PARA ASEO Y LIMPIEZA",
    status: "active",
  },
  {
    id: "EXT-CE-2024-16",
    name: "Accesorios Domésticos",
    description: "Accesorios domésticos y bienes para usos diversos en instituciones públicas",
    color: "from-teal-500 to-emerald-500",
    icon: "🏠",
    full_name: "EXT-CE-2024-16 ACCESORIOS DOMÉSTICOS Y BIENES PARA USOS DIVERSOS",
    status: "active",
  },
  {
    id: "EXT-CE-2024-26",
    name: "Jardinería y Agricultura",
    description: "Máquinas, equipos y herramientas para jardinería, silvicultura y agricultura",
    color: "from-orange-500 to-red-500",
    icon: "🌱",
    full_name: "EXT-CE-2024-26 MAQUINAS, EQUIPOS Y HERRAMIENTAS PARA JARDINERIA, SILVICULTURA Y AGRICULTURA",
    status: "active",
  },
]

async function getOpenDataStats() {
  const supabase = createServerClient()

  try {
    const [{ count: totalCount }, { data: yearData }, { data: dbCatalogs }] = await Promise.all([
      supabase.from("open_data_entries").select("*", { count: "exact", head: true }),
      supabase.from("system_config").select("value").eq("key", "current_fiscal_year").single(),
      supabase.from("open_data_catalogs").select("*").order("created_at", { ascending: false }),
    ])

    // Use DB data or Fallback
    const currentYear = yearData?.value || "2026"
    const catalogs = (dbCatalogs && dbCatalogs.length > 0)
      ? dbCatalogs as OpenDataCatalog[]
      : DEFAULT_ACUERDOS_MARCO

    // 4. Calculate stats for each catalog
    const agreementsPromises = catalogs.map(async (acuerdo) => {
      const { count } = await supabase
        .from("open_data_entries")
        .select("*", { count: "exact", head: true })
        .eq("codigo_acuerdo_marco", acuerdo.id)

      return {
        id: acuerdo.id,
        count: count || 0
      }
    })

    const results = await Promise.all(agreementsPromises)
    const acuerdosCount: Record<string, number> = {}
    results.forEach(r => acuerdosCount[r.id] = r.count)

    return {
      totalRecords: totalCount || 0,
      acuerdosCount,
      catalogs,
      currentYear
    }

  } catch (error) {
    console.warn("Error fetching open data stats, using fallback", error)
    return {
      totalRecords: 0,
      acuerdosCount: {},
      catalogs: DEFAULT_ACUERDOS_MARCO,
      currentYear: "2026"
    }
  }
}

function OpenDataStatsCard({ stats, totalRecords, year, totalCatalogs }: { stats: any, totalRecords: number, year: string, totalCatalogs: number }) {
  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
      <ClarityFilterCard label="Total de Registros" value={totalRecords.toLocaleString()} note="Órdenes procesadas" tone="neutral" />
      <ClarityFilterCard label="Acuerdos Marco" value={totalCatalogs} note="Catálogos configurados" tone="coral" />
      <ClarityFilterCard label="Año Vigente" value={year} note="Ejercicio fiscal activo" tone="emerald" />
    </div>
  )
}

function AcuerdoMarcoCard({ acuerdo, count }: { acuerdo: OpenDataCatalog; count: number }) {
  const isActive = acuerdo.status === "active"

  return (
    <Link href={`/open-data/${encodeURIComponent(acuerdo.full_name)}`} className="block h-full">
      <div
        className={`flex h-full flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-foreground/35 ${
          !isActive ? "opacity-75 hover:opacity-100" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/50 text-lg">
            {acuerdo.icon}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-[11px] font-medium text-foreground/85">
            <span className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-zinc-400"}`} />
            {isActive ? "Activo" : "Histórico"}
          </span>
        </div>

        <h3 className="mt-4 text-base font-semibold text-foreground">{acuerdo.name}</h3>
        <p className="mt-1 line-clamp-2 flex-1 text-xs leading-relaxed text-muted-foreground">
          {acuerdo.description}
        </p>

        <div className="mt-4 flex items-center justify-between border-t border-border pt-3.5">
          <div>
            <p className="text-[11px] text-muted-foreground">Registros</p>
            <p className="text-base font-bold tabular-nums text-foreground">{count.toLocaleString()}</p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
            {isActive ? "Ver datos" : "Consultar"}
            <ArrowUpRight className="h-3.5 w-3.5 text-coral-ink" />
          </span>
        </div>
        <p className="mt-2 truncate font-mono text-[10px] text-muted-foreground">{acuerdo.id}</p>
      </div>
    </Link>
  )
}

export default async function OpenDataPage() {
  const [{ catalogs, currentYear, totalRecords, acuerdosCount }, actor] = await Promise.all([
    getOpenDataStats(), getAuthenticatedActor(),
  ])

  return (
    <div className="min-w-0 w-full space-y-5">
      {/* Header Section */}
      <ClarityPageHeader
        eyebrow={`Perú Compras · ${currentYear}`}
        title="Datos Abiertos"
        description="Transparencia y análisis de los Acuerdos Marco"
        actions={
          <>
            <SettingsDialog initialConfig={{ year: currentYear, catalogs }} />
            {actor?.isAdmin && (
              <Button asChild size="sm" className="h-9 px-4">
                <Link href="/open-data/upload">
                  <Database className="h-4 w-4 mr-1.5" />
                  Subir dataset
                </Link>
              </Button>
            )}
          </>
        }
      />

      <Suspense
        fallback={
          <Card className="mb-6 bg-white/50 backdrop-blur-sm">
            <CardContent className="p-6">
              <div className="animate-pulse space-y-4">
                <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
                <div className="grid grid-cols-3 gap-6">
                  <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
                  <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
                  <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
                </div>
              </div>
            </CardContent>
          </Card>
        }
      >
        <OpenDataStatsCard
          stats={acuerdosCount}
          totalRecords={totalRecords}
          year={currentYear}
          totalCatalogs={catalogs.length}
        />
      </Suspense>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Catálogo de Acuerdos</h2>
          <span className="h-1.5 w-1.5 rounded-full bg-coral" />
        </div>
        <div className="atlas-directory">
          {catalogs.map((acuerdo) => (
            <AcuerdoMarcoCard key={acuerdo.id} acuerdo={acuerdo} count={acuerdosCount[acuerdo.id] || 0} />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-12">
        {/* Brand Alerts Section */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                <AlertTriangle className="h-6 w-6 text-amber-500" />
                Alertas de Marca
              </h2>
              <p className="text-sm text-muted-foreground">
                Monitoreo en tiempo real de marcas estratégicas
              </p>
            </div>
            <Button variant="outline" asChild className="hover:bg-amber-50 dark:hover:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400">
              <Link href="/open-data/brand-alerts">
                Ver Todo
              </Link>
            </Button>
          </div>
          <div className="bg-card rounded-2xl border border-border p-4 backdrop-blur-sm">
            <Suspense fallback={<div className="p-4 text-center text-slate-500">Cargando alertas...</div>}>
              <BrandAlertsPreview />
            </Suspense>
          </div>
        </div>

        {/* Rankings Section */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                <TrendingUp className="h-6 w-6 text-purple-500" />
                Rankings de Mercado
              </h2>
              <p className="text-sm text-muted-foreground">
                Análisis de tendencias y competidores
              </p>
            </div>
            <Button variant="outline" asChild>
              <Link href="/open-data/rankings">
                Explorar
              </Link>
            </Button>
          </div>

          <Card className="border-border bg-card">
            <CardContent className="p-5">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { href: "/open-data/rankings?tab=products", icon: "🏆", title: "Productos Top", note: "Más vendidos por monto" },
                  { href: "/open-data/rankings?tab=suppliers", icon: "🏢", title: "Proveedores", note: "Líderes del mercado" },
                  { href: "/open-data/rankings?tab=entities", icon: "🏛️", title: "Entidades", note: "Mayores compradores" },
                  { href: "/open-data/rankings?tab=trends", icon: "📈", title: "Tendencias", note: "Análisis mensual" },
                ].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="rounded-xl border border-border bg-background p-4 transition-colors hover:border-foreground/35"
                  >
                    <div className="mb-1.5 text-xl">{item.icon}</div>
                    <div className="text-sm font-semibold text-foreground">{item.title}</div>
                    <div className="text-xs text-muted-foreground">{item.note}</div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-8">
        <Card className="border-border bg-card">
          <CardContent className="p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl border border-border bg-muted/50 p-2.5">
                  <FileSpreadsheet className="h-6 w-6 text-coral-ink" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">Análisis Semanal de Ventas</h3>
                  <p className="text-xs text-muted-foreground">Módulo de inteligencia de negocios</p>
                </div>
              </div>
              <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                Genera informes automáticos subiendo archivos Excel/CSV de ventas. Analiza participación de mercado, competidores y evolución de precios semana a semana.
              </p>
            </div>
            <Button size="lg" className="whitespace-nowrap rounded-xl px-6" asChild>
              <Link href="/open-data/weekly-analysis">
                Comenzar análisis
                <ArrowUpRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-muted border-border mt-12">
        <CardContent className="p-8">
          <div className="flex flex-col md:flex-row gap-8 items-start">
            <div className="flex-1 space-y-4">
              <h3 className="text-xl font-bold text-foreground">Sobre los Acuerdos Marco</h3>
              <p className="text-muted-foreground leading-relaxed">
                Los Acuerdos Marco son una modalidad de contratación que permite a las entidades públicas adquirir bienes y servicios de manera ágil y eficiente. A través de este portal de Datos Abiertos, ATLAS proporciona transparencia total sobre las transacciones realizadas, permitiendo a proveedores y ciudadanos analizar el comportamiento del mercado público.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Badge variant="outline" className="bg-card">Transparencia</Badge>
                <Badge variant="outline" className="bg-card">Eficiencia</Badge>
                <Badge variant="outline" className="bg-card">Datos en Tiempo Real</Badge>
              </div>
            </div>
            <div className="w-full md:w-1/3 bg-card p-6 rounded-xl border border-border shadow-sm">
              <h4 className="font-semibold mb-4 text-foreground">Enlaces Rápidos</h4>
              <ul className="space-y-3 text-sm">
                <li>
                  <Link href="https://www.perucompras.gob.pe" target="_blank" className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-2">
                    <ArrowUpRight className="h-3 w-3" /> Perú Compras Oficial
                  </Link>
                </li>
                <li>
                  <Link href="/documentation" className="text-muted-foreground hover:text-blue-600 transition-colors flex items-center gap-2">
                    <FileText className="h-3 w-3" /> Documentación API
                  </Link>
                </li>
                <li>
                  <Link href="/support" className="text-muted-foreground hover:text-blue-600 transition-colors flex items-center gap-2">
                    <Eye className="h-3 w-3" /> Reportar Incidencia
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
