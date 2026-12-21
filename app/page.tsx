import Link from "next/link"
import { ArrowRight, Boxes, HandCoins, UsersRound, BriefcaseBusiness, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { AtlasLogo } from "@/components/brand/atlas-logo"

const areas = [
  { icon: BriefcaseBusiness, title: "Ventas y licitaciones", detail: "Prepara cotizaciones, compara precios de Perú Compras y convierte ofertas en pedidos." },
  { icon: Boxes, title: "Almacén y entregas", detail: "Consulta existencias y sigue cada serie desde el ingreso hasta la entrega." },
  { icon: HandCoins, title: "Finanzas y cobranzas", detail: "Compara márgenes, revisa vencimientos y distingue las deudas de los bloqueos documentales." },
  { icon: UsersRound, title: "Personas y equipos", detail: "Coordina tareas, revisa la asistencia y atiende solicitudes de tu equipo." },
]

const workflowSteps = [
  { code: "01", label: "Cotización", status: "Aprobada", tone: "text-emerald-400" },
  { code: "02", label: "Pedido y OCAM", status: "Devengado", tone: "text-[#F49050]" },
  { code: "03", label: "Lotes y series", status: "Verificado", tone: "text-emerald-400" },
  { code: "04", label: "Cobranza", status: "Seguimiento", tone: "text-[#e5a94c]" },
]

export default function HomePage() {
  return (
    <div className="atlas-landing mx-auto flex min-h-svh max-w-[1440px] flex-col px-5 sm:px-10 lg:px-14">
      <header className="flex h-16 items-center justify-between border-b border-border lg:h-20">
        <AtlasLogo className="text-foreground" size="md" />
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <Button asChild variant="outline" size="sm">
            <Link href="/login">Iniciar sesión</Link>
          </Button>
        </div>
      </header>

      <main className="flex flex-1 flex-col justify-center py-8 lg:py-12">
        <section className="atlas-landing-hero grid-cols-1 lg:grid-cols-12">
          {/* Left Editorial Column */}
          <div className="flex flex-col items-start justify-center px-7 py-10 sm:p-12 lg:col-span-7 xl:p-16">
            <p className="inline-flex items-center gap-2.5 rounded border border-border bg-background px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F49050]" />
              ERP multiempresa · Perú
            </p>
            <h1 className="mt-6 text-[2.5rem] font-bold leading-[1.03] tracking-[-0.045em] text-foreground sm:text-5xl xl:text-[3.85rem]">
              Tu operación,
              <br />
              en un solo plano
              <span className="text-[#F49050]">.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
              Conecta ventas, almacén, trazabilidad y finanzas con una interfaz editorial de alta precisión para cada empresa del grupo.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="h-11 gap-3 px-6">
                <Link href="/login">
                  Entrar a ATLAS <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 px-5">
                <Link href="/terms-and-conditions">Términos de uso</Link>
              </Button>
            </div>
          </div>

          {/* Right Graphite Architectural Workbench Preview */}
          <div className="atlas-coast flex flex-col justify-between gap-6 border-t border-[#27272A] p-7 sm:p-10 lg:col-span-5 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#A1A1AA]">
              <span>Mesa de Control</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Operativo
              </span>
            </div>

            <div className="space-y-4">
              {/* Clean dark summary strip */}
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#27272A] bg-[#27272A]">
                <div className="bg-[#111113] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                    Expedientes
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#FAFAFA]">248</p>
                </div>
                <div className="bg-[#111113] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                    Cumplimiento
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#F49050]">96%</p>
                </div>
              </div>

              {/* Operational Pipeline */}
              <div className="overflow-hidden rounded-lg border border-[#27272A] bg-[#111113]">
                <div className="border-b border-[#27272A] px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                  Flujo de operación
                </div>
                <div className="divide-y divide-[#27272A]">
                  {workflowSteps.map((step) => (
                    <div
                      key={step.code}
                      className="flex items-center justify-between px-4 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[10px] text-[#71717A]">{step.code}</span>
                        <span className="font-medium text-[#FAFAFA]">{step.label}</span>
                      </div>
                      <span className={`inline-flex items-center gap-1 font-mono text-[10px] ${step.tone}`}>
                        <CheckCircle2 className="h-3 w-3" />
                        {step.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <p className="font-mono text-[11px] text-[#A1A1AA]">
              Ventas · Almacén · Finanzas · Trazabilidad por serie
            </p>
          </div>
        </section>

        <section
          aria-label="Áreas de trabajo"
          className="mt-8 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4"
        >
          {areas.map(({ icon: Icon, title, detail }) => (
            <article key={title} className="bg-card p-6 transition-colors hover:bg-accent/30">
              <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-primary">
                <Icon className="h-4 w-4" strokeWidth={1.8} />
              </div>
              <h2 className="text-base font-bold tracking-tight text-foreground">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{detail}</p>
            </article>
          ))}
        </section>
      </main>

      <footer className="flex items-center justify-between border-t border-border py-5 text-xs text-muted-foreground">
        <span className="font-mono uppercase tracking-wider">ATLAS · Perú</span>
        <Link className="hover:text-foreground hover:underline" href="/terms-and-conditions">
          Términos y condiciones
        </Link>
      </footer>
    </div>
  )
}
