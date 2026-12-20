import { type NextRequest, NextResponse } from "next/server"
import puppeteer from "puppeteer-core"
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
    const { pdfData, type } = await req.json()
    if (!pdfData || !type) {
      return NextResponse.json({ error: "Missing pdfData or type" }, { status: 400 })
    }

    if (type !== "private") {
      return NextResponse.json({ error: "Invalid PDF type" }, { status: 400 })
    }

    const htmlContent = generatePrivateQuotationHTML(pdfData as PrivateQuotationPDFData)
    const safeNumber = String(pdfData.quotationNumber || "SN").replace(/[^a-zA-Z0-9]/g, "_")
    const filenamePrefix = `Cotizacion_Privada_${safeNumber}`

    const browser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    })

    const page = await browser.newPage()
    await page.setContent(htmlContent, { waitUntil: "networkidle0" })

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "5mm", right: "5mm", bottom: "5mm", left: "5mm" },
    })

    await browser.close()

    return new NextResponse(Buffer.from(pdfBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filenamePrefix}.pdf"`,
      },
    })
  } catch (err: any) {
    console.error("PDF generation error:", err)
    return NextResponse.json({ error: err.message || "Failed to generate PDF" }, { status: 500 })
  }
}
