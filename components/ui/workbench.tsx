"use client"

import { type ReactNode, useId, useState, useEffect } from "react"
import { ChevronUp, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"

type Props = {
  title: string
  summary: ReactNode
  children: ReactNode
  mode?: "metrics" | "record" | "report"
}

export function Workbench({ title, summary, children, mode = "metrics" }: Props) {
  const [expanded, setExpanded] = useState(true)
  const id = useId()
  useEffect(() => {
    if (window.matchMedia("(max-width: 680px)").matches) setExpanded(false)
  }, [])
  if (!summary) return <>{children}</>
  return (
    <div className={"atlas-bench atlas-bench-" + mode} data-expanded={expanded}>
      <aside aria-label={title} className="min-w-0">
        <Button type="button" variant="ghost" size="sm" className="atlas-summary-toggle max-w-full text-muted-foreground print:hidden"
          aria-controls={id} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? <ChevronUp /> : <ChevronDown />}
          {expanded ? title : "Mostrar " + title.toLowerCase()}
        </Button>
        <div id={id} className={expanded ? "atlas-summary" : "atlas-summary hidden print:block"}>{summary}</div>
      </aside>
      <div className="min-w-0 space-y-5">{children}</div>
    </div>
  )
}
