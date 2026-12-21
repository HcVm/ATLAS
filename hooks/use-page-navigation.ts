"use client"

import { useEffect, useRef } from "react"

// El paginador se desmonta durante la carga. Devolver el foco solo al paginar,
// sin interrumpir la escritura en el buscador ni los cambios de filtro.
export function usePageNavigation(page: number, loading: boolean, onChange: (page: number) => void) {
  const results = useRef<HTMLDivElement>(null)
  const pending = useRef(false)

  useEffect(() => {
    if (!pending.current || loading || !results.current) return
    pending.current = false
    results.current.focus({ preventScroll: true })
    results.current.scrollIntoView({ block: "start", behavior: "instant" })
  }, [page, loading])

  function goToPage(next: number) {
    if (next === page) return
    pending.current = true
    onChange(next)
  }

  return { results, goToPage }
}
