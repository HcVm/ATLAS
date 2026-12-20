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

// Bound parallel requests and keep the input order even if pages finish out of order.
export async function fetchChunks<T, K>(
  keys: readonly K[],
  chunkSize: number,
  query: (chunk: K[], from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  firstPageOnly = false,
): Promise<T[]> {
  if (!Number.isSafeInteger(chunkSize) || chunkSize < 1) throw new RangeError("Tamaño de bloque inválido")
  const result: T[] = []
  for (let i = 0; i < keys.length; ) {
    const batch: Promise<T[]>[] = []
    for (let j = 0; j < 3 && i < keys.length; j++, i += chunkSize) {
      const chunk = keys.slice(i, i + chunkSize)
      batch.push(readRows<T>((from, to) =>
        firstPageOnly && from > 0 ? Promise.resolve({ data: [], error: null }) : query(chunk, from, to),
      ))
    }
    for (const rows of await Promise.all(batch)) {
      for (const row of rows) result.push(row)
    }
  }
  return result
}

// Optional sources can be hidden by role. Network, schema and abort errors still propagate.
export function restrictedRows(sources: string[], label: string) {
  return (error: unknown): never[] => {
    const { code, message } = (error ?? {}) as { code?: string; message?: string }
    if (code !== "42501" && !/^(RLS denied|permission denied for (table|view) )/i.test(message ?? "")) {
      throw error
    }
    sources.push(label)
    return []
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
