import Link from "next/link"
import { ArrowRight, Boxes, HandCoins, UsersRound, BriefcaseBusiness } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { AtlasLogo } from "@/components/brand/atlas-logo"

const areas = [
  { icon: BriefcaseBusiness, title: "Ventas y licitaciones", detail: "Prepara cotizaciones, compara precios de Perú Compras y convierte ofertas en pedidos." },
  { icon: Boxes, title: "Almacén y entregas", detail: "Consulta existencias y sigue cada serie desde el ingreso hasta la entrega." },
  { icon: HandCoins, title: "Finanzas y cobranzas", detail: "Compara márgenes, revisa vencimientos y distingue las deudas de los bloqueos documentales." },
  { icon: UsersRound, title: "Personas y equipos", detail: "Coordina tareas, revisa la asistencia y atiende solicitudes de tu equipo." },
]

export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-svh max-w-[1440px] flex-col px-5 sm:px-10 lg:px-16">
      <header className="flex h-20 items-center justify-between lg:h-24">
        <AtlasLogo />
        <div className="flex items-center gap-2 sm:gap-4">
          <ThemeToggle />
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/login">Iniciar sesión</Link>
          </Button>
        </div>
      </header>
      <main className="flex flex-1 flex-col justify-center">
        <section className="grid overflow-hidden rounded-[2rem] bg-[#103b38] text-white lg:grid-cols-[45%_55%]">
          <div className="flex flex-col items-start justify-center px-7 py-10 sm:p-12 xl:p-16">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#ade5cf]">
              <span className="h-0.5 w-8 bg-[#ffac60]" /> ERP multiempresa · Perú
            </p>
            <h1 className="mt-6 text-[2.65rem] font-semibold leading-[1.02] tracking-[-0.055em] sm:text-6xl lg:text-[4.5vw] xl:text-[4rem]">
              Tu empresa,<br />de principio<br />a fin<span className="text-[#ffac60]">.</span>
            </h1>
            <p className="mt-5 max-w-md leading-relaxed text-[#c6ded8] sm:text-lg">
              Conecta las ventas, el almacén y las finanzas de cada empresa en un solo espacio de trabajo.
            </p>
            <Button asChild size="lg" className="mt-8 h-12 gap-5 rounded-full bg-[#ffb673] px-6 text-[#103b38] hover:bg-[#ffcc98]">
              <Link href="/login">Entrar a ATLAS <ArrowRight /></Link>
            </Button>
          </div>
          <div aria-hidden="true" className="andes aspect-[3/2] lg:aspect-auto" />
        </section>
        <section aria-label="Áreas de trabajo" className="grid gap-7 py-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:py-12">
          {areas.map(({ icon: Icon, title, detail }) => (
            <article key={title} className="lg:px-7 lg:first:pl-1 lg:last:pr-1">
              <Icon className="mb-3 h-6 w-6 text-primary" strokeWidth={1.7} />
              <h2 className="text-lg font-bold tracking-tight">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{detail}</p>
            </article>
          ))}
        </section>
      </main>
      <footer className="flex justify-between border-t py-5 text-xs text-muted-foreground">
        <span>ATLAS · Perú</span>
        <Link className="hover:underline" href="/terms-and-conditions">Términos y condiciones</Link>
      </footer>
    </div>
  )
}
