"use client"

import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"

const STEP = 24

// Apply after filtering so counts, search results and exports include every record.
export function ProgressiveList<T>({ rows, children }: {
  rows: readonly T[]
  children: (item: T, index: number) => ReactNode
}) {
  const [limit, setLimit] = useState(STEP)
  return (
    <>
      {rows.slice(0, limit).map(children)}
      {limit < rows.length && (
        <Button type="button" variant="outline" className="col-span-full justify-self-center"
          onClick={() => setLimit(value => value + STEP)}>
          Mostrar más ({limit} de {rows.length})
        </Button>
      )}
    </>
  )
}
