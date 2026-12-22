import { type NextRequest, NextResponse } from "next/server"
import puppeteer from "puppeteer-core"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"
import chromiumImport from "@sparticuz/chromium"
import type { Viewport } from "puppeteer-core"
import { generatePrivateQuotationHTML, type PrivateQuotationPDFData } from "@/lib/pdf-generator-private"

const chromium = chromiumImport as unknown as {
  args: string[]
  defaultViewport: Viewport
  executablePath: () => Promise<string>
  headless: boolean
}

export const runtime = "nodejs"

export async function POST(req: NextRequest) {
  try {
    const client = await createAuthenticatedServerClient()
    const { data: { user } } = await client.auth.getUser()
    if (!user) return NextResponse.json({ error: "Sesión requerida" }, { status: 401 })
    const { pdfData, type, quotationId } = await req.json()
    if (!pdfData || !type || typeof quotationId !== "string") {
      return NextResponse.json({ error: "Missing pdfData or type" }, { status: 400 })
    }

    if (type !== "private") {
      return NextResponse.json({ error: "Invalid PDF type" }, { status: 400 })
    }

    // Usar la sesión del solicitante para que RLS valide la cotización.
    const { data: quote, error } = await client.from("quotations")
      .select("id, quotation_number").eq("id", quotationId).maybeSingle()
    if (error || !quote || (quote.quotation_number || `#${quote.id.slice(0, 8)}`) !== pdfData.quotationNumber) {
      return NextResponse.json({ error: "Cotización no disponible" }, { status: 403 })
    }
    const htmlContent = generatePrivateQuotationHTML(pdfData as PrivateQuotationPDFData)
    const safeNumber = String(pdfData.quotationNumber || "SN").replace(/[^a-zA-Z0-9]/g, "_")
    const filenamePrefix = `Cotizacion_Privada_${safeNumber}`

    const localChrome = process.env.ATLAS_CHROME_EXECUTABLE
    const browser = await puppeteer.launch(localChrome ? { executablePath: localChrome, headless: true } : {
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    })

    let pdfBuffer: Uint8Array
    try {
      const page = await browser.newPage()
      await page.setJavaScriptEnabled(false)
      await page.setRequestInterception(true)
      const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
      page.on("request", request => {
        const url = new URL(request.url())
        const allowed =
          (request.resourceType() === "image" && (url.protocol === "data:" ||
            (url.origin === storage && url.pathname.startsWith("/storage/v1/object/public/")))) ||
          (request.resourceType() === "stylesheet" && url.origin === "https://fonts.googleapis.com") ||
          (request.resourceType() === "font" && url.origin === "https://fonts.gstatic.com")
        void (allowed ? request.continue() : request.abort()).catch(() => {})
      })
      await page.setContent(htmlContent, { waitUntil: "load" })
      await page.waitForNetworkIdle()
      pdfBuffer = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: { top: "5mm", right: "5mm", bottom: "5mm", left: "5mm" },
      })
    } finally {
      await browser.close()
    }

    return new NextResponse(Buffer.from(pdfBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filenamePrefix}.pdf"`,
      },
    })
  } catch {
    return NextResponse.json({ error: "No se pudo generar el PDF" }, { status: 500 })
  }
}
