type Batch<T> = { total: number; page: number; rows: T[] }

// Si el listado cambia durante la exportación no generar un informe parcial.
export async function collectWarehouseRows<T extends { id: string }>(
  read: (page: number) => Promise<Batch<T>>,
) {
  const rows: T[] = []
  const seen = new Set<string>()
  let total: number | undefined
  for (let page = 1; ; page++) {
    const batch = await read(page)
    total ??= batch.total
    if (!Number.isSafeInteger(total) || batch.total !== total || batch.page !== page ||
        batch.rows.length !== Math.min(250, total - rows.length)) {
      throw new Error("El listado cambió. Vuelve a exportarlo.")
    }
    for (const row of batch.rows) {
      if (seen.has(row.id)) throw new Error("El listado cambió. Vuelve a exportarlo.")
      seen.add(row.id)
      rows.push(row)
    }
    if (rows.length === total) return rows
  }
}

// movement_date es timestamp sin zona. Usar la misma hora local que muestra la tabla.
export function movementRange(period: string, start: string, end: string, now = new Date()) {
  const local = (value: Date) => new Date(value.getTime() - value.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 23)
  const midnight = (value: string) => new Date(value + "T00:00:00")
  if (start || end || period === "today") {
    const today = local(now).slice(0, 10)
    const first = start || (end ? "" : today)
    const last = end || (start ? "" : today)
    const next = last ? midnight(last) : null
    if (next) next.setDate(next.getDate() + 1)
    return { from: first || null, until: next ? local(next) : null }
  }
  const days = period === "week" ? 7 : period === "month" ? 30 : 0
  return { from: days ? local(new Date(now.getTime() - days * 86400000)) : null, until: null }
}
