import { NextResponse } from "next/server"
import { importSession, saveLines, validEntry } from "@/lib/open-data-import"

export async function POST(request: Request) {
  const db = await importSession()
  if (!db) return NextResponse.json({ message: "Inicia sesión para importar" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const entries = body?.entries
  if (!Array.isArray(entries) || !entries.length || entries.length > 500 || !entries.every(validEntry)) {
    return NextResponse.json({ message: "El lote debe contener entre 1 y 500 filas válidas" }, { status: 400 })
  }
  try {
    return NextResponse.json({ success: true, ...await saveLines(db, entries) })
  } catch {
    return NextResponse.json({ message: "No se pudo completar el lote. Revisa los datos y vuelve a intentarlo." }, { status: 500 })
  }
}
