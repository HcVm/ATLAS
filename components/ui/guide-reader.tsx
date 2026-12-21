"use client"

import { Children, type ReactNode, useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, List } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"

export function GuideReader({ titles, intro, children }: {
  titles: string[]
  intro: ReactNode
  children: ReactNode
}) {
  const [step, setStep] = useState(0)
  const [all, setAll] = useState(false)
  const reader = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function sync() {
      const index = Number(location.hash.match(/^#paso-(\d+)$/)?.[1]) - 1
      setStep(index >= 0 && index < titles.length ? index : 0)
      setAll(false)
      if (location.hash) requestAnimationFrame(() => reader.current?.scrollIntoView())
    }
    sync()
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [titles.length])

  function go(index: number) {
    setStep(index)
    setAll(false)
    history.pushState(null, "", "#paso-" + (index + 1))
    reader.current?.focus({ preventScroll: true })
    reader.current?.scrollIntoView({ block: "start" })
  }

  return (
    <div className="atlas-guide">
      <header className="atlas-guide-cover">{intro}</header>
      <aside className="atlas-chapters grid gap-3">
        <h2 className="px-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">Contenido</h2>
        <nav aria-label="En esta guía" className="grid gap-1 print:hidden">
          {titles.map((title, i) => (
            <a key={i} href={"#paso-" + (i + 1)} aria-current={!all && i === step ? "step" : undefined}
              className="flex items-center gap-3 rounded-xl p-2 text-sm font-medium hover:bg-card aria-[current=step]:bg-card aria-[current=step]:text-primary"
              onClick={event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                go(i)
              }}>
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs text-primary-foreground">{i + 1}</span>
              {title}
            </a>
          ))}
        </nav>
      </aside>
      <div ref={reader} tabIndex={-1} className="atlas-reader grid scroll-mt-24 gap-4 outline-none">
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <span role="status" className="text-sm font-semibold">{all ? "Guía completa" : "Paso " + (step + 1) + " de " + titles.length}</span>
          <Progress aria-label="Posición en la guía" value={all ? 100 : 100 * (step + 1) / titles.length} className="h-1.5 flex-1" />
          <Button variant="outline" size="sm" onClick={() => setAll(!all)}><List />{all ? "Paso a paso" : "Ver todo"}</Button>
        </div>
        {Children.toArray(children).map((child, i) => (
          <section key={i} id={"paso-" + (i + 1)} aria-label={titles[i]} className={all || step === i ? "" : "hidden print:block"}>
            {child}
          </section>
        ))}
        {!all && (
          <div className="flex justify-between gap-2 print:hidden">
            <Button disabled={!step} variant="outline" onClick={() => go(step - 1)}><ChevronLeft />Anterior</Button>
            {step + 1 < titles.length
              ? <Button onClick={() => go(step + 1)}>Siguiente<ChevronRight /></Button>
              : <Button onClick={() => setAll(true)}>Ver todo<List /></Button>}
          </div>
        )}
      </div>
    </div>
  )
}
