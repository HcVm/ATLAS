import * as XLSX from "xlsx"
import { importSession, importSheet } from "@/lib/open-data-import"

export async function POST(request: Request) {
  const db = await importSession()
  if (!db) return Response.json({ success: false, message: "Inicia sesión para importar" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const agreement = typeof body?.acuerdoMarco === "string" && body.acuerdoMarco.trim()
  const url = typeof body?.blobUrl === "string" && URL.canParse(body.blobUrl) ? new URL(body.blobUrl) : null
  if (!url || url.protocol !== "https:" || !url.hostname.endsWith(".public.blob.vercel-storage.com") || !agreement) {
    return Response.json({ success: false, message: "Archivo o acuerdo incorrecto" }, { status: 400 })
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      const send = (event: object) => controller.enqueue(encoder.encode("data: " + JSON.stringify(event) + "\n\n"))
      try {
        const response = await fetch(url, { redirect: "error" })
        if (!response.ok) throw new Error("Descarga fallida")
        const buffer = await response.arrayBuffer()
        const book = XLSX.read(buffer)
        const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, defval: null })
        const result = await importSheet(db, rows, agreement, progress =>
          send({ type: "progress", progress, message: "Procesando archivo" }))
        send({ type: "complete", ...result, stats: { ...result.stats, fileName: body.fileName,
          fileSize: buffer.byteLength, processingMethod: result.stats.chunksProcessed > 1 ? "chunked" : "single" } })
      } catch {
        send({ type: "error", message: "No se pudo completar la importación. Revisa el archivo y reintenta." })
      } finally {
        controller.close()
      }
    },
  })
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } })
}
