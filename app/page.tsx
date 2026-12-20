import Link from "next/link"
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  PackageCheck,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { AtlasLogo } from "@/components/brand/atlas-logo"

const CAPABILITIES = [
  {
    title: "Comercial y Licitaciones",
    description:
      "Cotizaciones con margen neto, conversión directa a venta, CRM y monitoreo de precios referenciales de Perú Compras.",
    icon: Briefcase,
    tone: "bg-primary/10 text-primary",
  },
  {
    title: "Almacén y Trazabilidad",
    description:
      "Inventario multi-almacén, lotes, series, disponibilidad ATP, compras sugeridas y control logístico de entregas.",
    icon: PackageCheck,
    tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  {
    title: "Finanzas y Cobranzas",
    description:
      "Rentabilidad real vs cotizada, aging, DSO y distinción exacta entre bloqueo documental y deuda vencida.",
    icon: Wallet,
    tone: "bg-primary/10 text-primary",
  },
  {
    title: "Operaciones y Talento",
    description:
      "Gestión documental, asistencia, solicitudes con aprobación, soporte técnico por serie y supervisión diaria.",
    icon: Users,
    tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
] as const

const PREVIEW_METRICS = [
  { label: "Margen neto ponderado", value: "22.4%", delta: "Real vs cotizado", accent: "text-emerald-600 dark:text-emerald-400" },
  { label: "Disponible ATP", value: "1,482 u", delta: "0 faltantes críticos", accent: "text-foreground" },
  { label: "Bloqueo documental", value: "S/ 48,200", delta: "Separado de mora", accent: "text-amber-600 dark:text-amber-400" },
  { label: "Series trazables", value: "100%", delta: "Lote → Entrega → Soporte", accent: "text-primary" },
] as const

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
            <AtlasLogo size="md" showSubtitle subtitle="ERP · Operaciones Perú" />
          </Link>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Button asChild size="sm" className="font-semibold">
              <Link href="/login">
                Iniciar sesión
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border/80">
          <div className="pointer-events-none absolute inset-0 bg-atlas-grid opacity-70" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-background to-transparent" />

          <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Plataforma Multi-Empresa · Perú</span>
                </div>

                <h1 className="text-4xl font-extrabold tracking-[-0.03em] text-foreground sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08] text-balance">
                  Control operativo y financiero para empresas en el Perú.
                </h1>

                <p className="max-w-xl text-base text-muted-foreground leading-relaxed sm:text-lg">
                  Unifica ventas, contrataciones con el Estado y sector privado, almacén, trazabilidad por serie, cobranzas y gestión de equipos en un solo entorno auditable y listo para operar múltiples razones sociales.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button asChild size="lg" className="h-11 px-6 font-semibold shadow-sm">
                    <Link href="/login">
                      Ingresar a la plataforma
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <div className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-card/80 px-3.5 py-2.5 text-xs font-medium text-muted-foreground">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Aislamiento de datos por empresa (RLS)</span>
                  </div>
                </div>

                <p className="pt-2 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                  Multi-RUC · Perú Compras · Trazabilidad por serie · Finanzas
                </p>
              </div>

              {/* Command Preview Card */}
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_12px_40px_-16px_rgba(15,23,42,0.18)] dark:shadow-[0_16px_48px_-16px_rgba(0,0,0,0.6)]">
                  <div className="flex items-center justify-between border-b border-border/80 bg-muted/40 px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-primary" />
                      <span className="text-xs font-semibold tracking-tight text-foreground">
                        Resumen Ejecutivo · Vista Previa
                      </span>
                    </div>
                    <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      En línea
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-px bg-border/80">
                    {PREVIEW_METRICS.map((metric) => (
                      <div key={metric.label} className="bg-card p-5 space-y-1.5">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          {metric.label}
                        </p>
                        <p className={`font-mono text-2xl font-semibold tabular-nums tracking-tight ${metric.accent}`}>
                          {metric.value}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {metric.delta}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-border/80 bg-muted/20 px-5 py-3.5 flex items-center justify-between gap-3">
                    <span className="text-xs text-muted-foreground">
                      Búsqueda global de expedientes y series
                    </span>
                    <kbd className="rounded border border-border bg-background px-2 py-0.5 font-mono text-[10px] font-medium text-foreground">
                      Ctrl K
                    </kbd>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                Arquitectura modular
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                Diseñado para la operación real de principio a fin
              </h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Desde la cotización hasta la cobranza y posventa.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-border/80 bg-card p-5 transition-colors hover:border-primary/35"
                >
                  <div className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${item.tone}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              )
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/80 bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <p className="font-medium">
            ATLAS · Plataforma Operativa Multi-Empresa
          </p>
          <div className="flex items-center gap-4">
            <span className="font-mono text-[11px]">Acceso autorizado</span>
            <Link
              href="/terms-and-conditions"
              className="hover:text-foreground transition-colors underline-offset-4 hover:underline"
            >
              Términos y condiciones
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
