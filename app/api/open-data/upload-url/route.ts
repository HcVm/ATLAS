import { put } from "@vercel/blob"
import { importSession } from "@/lib/open-data-import"
import { readSpreadsheetRows } from "@/lib/spreadsheet"
import { findOpenDataHeader, IMPORT_COLUMNS } from "@/lib/open-data-processing"

// Compatibilidad con importadores de catálogos públicos. El panel usa upload-chunk.
export async function POST(request: Request) {
  const { denied } = await importSession()
  if (denied) return denied
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return Response.json({ error: "Almacenamiento no configurado" }, { status: 503 })
  }
  const form = await request.formData().catch(() => null)
  const file = form?.get("file")
  const agreement = form?.get("acuerdoMarco")
  if (!(file instanceof File) || !file.size || typeof agreement !== "string" || !agreement.trim()) {
    return Response.json({ error: "Falta el archivo o acuerdo" }, { status: 400 })
  }
  if (file.size > 50 * 1024 * 1024) return Response.json({ error: "Máximo 50 MB" }, { status: 413 })
  const xlsx = /\.xlsx$/i.test(file.name) && file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  const csv = /\.csv$/i.test(file.name) && ["text/csv", "application/csv", "application/vnd.ms-excel"].includes(file.type)
  if (!xlsx && !csv) return Response.json({ error: "Se requiere XLSX o CSV" }, { status: 415 })
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (xlsx !== (bytes[0] === 0x50 && bytes[1] === 0x4b)) throw new Error()
    const rows = readSpreadsheetRows(bytes)
    const { index, columns } = findOpenDataHeader(rows)
    if (rows.length <= index + 1 || IMPORT_COLUMNS.some(key => columns[key] == null)) throw new Error()
  } catch {
    return Response.json({ error: "Catálogo de datos abiertos inválido" }, { status: 400 })
  }
  try {
    const path = `open-data/${crypto.randomUUID()}.${xlsx ? "xlsx" : "csv"}`
    const blob = await put(path, file, { access: "public", contentType: file.type })
    return Response.json({ success: true, url: blob.url, pathname: blob.pathname,
      contentType: file.type, size: file.size, originalName: file.name })
  } catch {
    return Response.json({ error: "No se pudo almacenar el catálogo" }, { status: 500 })
  }
}
