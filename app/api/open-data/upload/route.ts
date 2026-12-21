import { NextResponse } from "next/server"
import { readSpreadsheetRows } from "@/lib/spreadsheet"
import { importSession, importSheet } from "@/lib/open-data-import"

export async function POST(request: Request) {
  const db = await importSession()
  if (!db) return NextResponse.json({ success: false, message: "Inicia sesión para importar" }, { status: 401 })
  try {
    const form = await request.formData()
    const file = form.get("file")
    const agreement = form.get("acuerdoMarco")
    if (!(file instanceof File) || typeof agreement !== "string" || !agreement.trim()) {
      return NextResponse.json({ success: false, message: "Falta el archivo o acuerdo" }, { status: 400 })
    }
    if (file.size > 50 * 1024 * 1024) return NextResponse.json({ success: false, message: "Máximo 50 MB" }, { status: 413 })
    const rows = readSpreadsheetRows(await file.arrayBuffer())
    const result = await importSheet(db, rows, agreement.trim())
    return NextResponse.json({ ...result, stats: { ...result.stats, fileName: file.name, fileSize: file.size,
      processingMethod: result.stats.chunksProcessed > 1 ? "chunked" : "single" } })
  } catch {
    return NextResponse.json({ success: false, message: "No se pudo completar la importación. Revisa el archivo y reintenta." }, { status: 500 })
  }
}
