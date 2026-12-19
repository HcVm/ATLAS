"use client"

import { Button } from "@/components/ui/button"

type Props = { page: number; total: number; onChange: (page: number) => void; label: string }

export function CommercialPagination({ page, total, onChange, label }: Props) {
  const size = 25
  if (!total) return null
  return (
    <nav aria-label={`Páginas de ${label}`} className="flex flex-wrap items-center justify-between gap-3 pt-4 text-sm">
      <span aria-live="polite">
        {(page - 1) * size + 1}–{Math.min(page * size, total)} de {total} {label}
      </span>
      {total > size && (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</Button>
          <span>{page} / {Math.ceil(total / size)}</span>
          <Button size="sm" variant="outline" disabled={page * size >= total} onClick={() => onChange(page + 1)}>Siguiente</Button>
        </div>
      )}
    </nav>
  )
}
