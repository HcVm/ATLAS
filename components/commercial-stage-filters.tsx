import type { StageTotals } from "@/hooks/use-commercial-page"
import { ClarityFilterCard, type ClarityTone } from "@/components/ui/clarity-header"
import { cn } from "@/lib/utils"

const money = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" })

export function CommercialStageFilters({ stages, totals, selected, onSelect, module, failed }: {
  stages: { id: string; label: string; tone: ClarityTone }[]
  totals?: StageTotals
  selected: string
  onSelect: (id: string) => void
  module: "sales" | "quotations"
  failed: boolean
}) {
  const sales = module === "sales"
  return (
    <div role="group" aria-label="Filtrar por etapa" className={cn(
      "grid grid-cols-2 gap-3 sm:grid-cols-3", sales ? "xl:grid-cols-6" : "lg:grid-cols-5",
    )}>
      {[{ id: "all", label: "Todas", tone: "neutral" as const }, ...stages].map(({ id, label, tone }) => {
        const { count, amount } = totals?.[id] ?? { count: 0, amount: 0 }
        const unit = sales ? (count === 1 ? "venta" : "ventas") : (count === 1 ? "cotización" : "cotizaciones")
        return (
          <ClarityFilterCard
            key={id}
            label={label}
            tone={tone}
            active={selected === id}
            onClick={() => onSelect(selected === id ? "all" : id)}
            className={cn("min-w-0 px-3 py-3 sm:px-4 sm:py-4", !sales && id === "all" && "col-span-2 lg:col-span-1")}
            value={<span className="block whitespace-normal text-base leading-tight [overflow-wrap:anywhere] sm:text-lg">{totals ? money.format(amount) : "—"}</span>}
            note={totals ? `${count} ${unit}` : failed ? "Sin datos" : "Cargando…"}
          />
        )
      })}
    </div>
  )
}
