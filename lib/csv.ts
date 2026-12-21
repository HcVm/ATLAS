function field(value: unknown): string {
  if (value == null) return ""
  if (typeof value === "number") return String(value)
  const text = String(value)
  // Los números conservan su signo. Las fórmulas recibidas como texto no deben ejecutarse.
  const safe = /^\s*[=+@-](?!$)|^[\t\r\n]/.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function csvText(rows: unknown[][]): string {
  return rows.map(row => row.map(field).join(",")).join("\r\n")
}

export function csvRecords(records: Record<string, unknown>[]): unknown[][] {
  const keys = [...new Set(records.flatMap(row => Object.keys(row)))]
  return [keys, ...records.map(row => keys.map(key => row[key]))]
}

export function downloadCsv(rows: unknown[][], filename: string) {
  const blob = new Blob(["\uFEFF", csvText(rows)], { type: "text/csv;charset=utf-8" })
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = filename
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
}
