// Recreate the ordered query for each page. Supabase ranges include both endpoints.
export async function readRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = []
  const size = 500
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + size - 1)
    if (error) throw error
    if (!data) throw new Error("Respuesta incompleta al consultar la lista")
    rows.push(...data)
    if (data.length < size) return rows
  }
}

export function countBy<T, K>(rows: readonly T[], keyOf: (row: T) => K) {
  const counts = new Map<K, number>()
  for (const row of rows) {
    const key = keyOf(row)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export function groupByKey<T, K>(rows: readonly T[], keyOf: (row: T) => K) {
  const groups = new Map<K, T[]>()
  for (const row of rows) {
    const key = keyOf(row)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return groups
}
