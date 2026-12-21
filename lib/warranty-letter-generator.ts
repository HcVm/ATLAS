import { loadLetterSignature } from "./letter-signature"
import jsPDF from "jspdf"
import html2canvas from "html2canvas"
import { profileToBankingInfo, type CompanyOperationalProfile } from "./company-config"
import { fetchCompanyOperationalProfile } from "./company-config-reads"
import type { BankingInfo } from "./company-banking-info"
import { supabase } from "./supabase"

export interface WarrantyLetterData {
  companyId?: string
  companyName: string
  companyRuc: string
  companyCode: string
  companyLogoUrl?: string
  bankingInfo?: BankingInfo

  letterNumber: string

  clientName: string
  clientRuc: string
  clientAddress: string
  clientFiscalAddress?: string

  products: Array<{
    quantity: number
    description: string
    modelo?: string
    brand: string
    code: string
  }>

  warrantyMonths: number
  createdBy: string
  linkedWarrantyNumber?: string
  customDate?: Date
}

function escapeHtml(raw: string | null | undefined): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

const getProductDisplayText = (product: WarrantyLetterData["products"][0]): string => {
  return product.modelo?.trim() || product.description?.trim() || "PRODUCTO"
}

async function fetchBrandOwnership(
  brandName: string,
): Promise<{
  companyId: string | null
  companyCode: string | null
  companyName: string | null
  letterheadUrl: string | null
}> {
  // ilike interpreta % y _ como comodines. La marca debe coincidir por nombre completo.
  const exact = brandName.trim().replace(/[\\%_]/g, char => "\\" + char)
  const { data, error } = await supabase
    .from("brands")
    .select("name, company_id, letterhead_url, companies(id, code, name)")
    .ilike("name", exact)
    .maybeSingle()

  if (error || (data?.company_id && !data.companies?.name)) {
    throw new Error("No se pudo verificar el titular de la marca " + brandName + ". Revisa la ficha antes de emitir la garantía.")
  }
  return {
    companyId: data?.company_id ?? null,
    companyCode: data?.companies?.code ?? null,
    companyName: data?.companies?.name ?? null,
    letterheadUrl: data?.letterhead_url ?? null,
  }
}

export const generateWarrantyLetters = async (data: WarrantyLetterData): Promise<void> => {
  const productsByBrand = (data.products || []).reduce(
    (acc, product) => {
      const brand = (product.brand?.trim() || "GENERICO").toUpperCase()
      if (!acc[brand]) acc[brand] = []
      acc[brand].push(product)
      return acc
    },
    Object.create(null) as Record<string, typeof data.products>,
  )

  for (const [brand, products] of Object.entries(productsByBrand)) {
    await generateSingleWarrantyLetter({ ...data, products }, brand)
  }
}

const generateSingleWarrantyLetter = async (data: WarrantyLetterData, brand: string): Promise<void> => {
  const [{ profile: sellerProfile }, brandOwner] = await Promise.all([
    fetchCompanyOperationalProfile(supabase, {
      id: data.companyId || null,
      code: data.companyCode || null,
    }),
    fetchBrandOwnership(brand),
  ])

  const effectiveSellerId = data.companyId || sellerProfile?.id || null
  const effectiveSellerName = data.companyName || sellerProfile?.name || "Empresa"
  const effectiveSellerRuc = data.companyRuc || sellerProfile?.ruc || "N/A"
  if (!data.bankingInfo && sellerProfile) {
    data.bankingInfo = profileToBankingInfo(sellerProfile) || undefined
  }

  const isReseller = Boolean(
    brandOwner.companyId && effectiveSellerId && brandOwner.companyId !== effectiveSellerId,
  )
  const ownerName = brandOwner.companyName || effectiveSellerName

  // El membrete identifica la marca del grupo. La firma corresponde a la empresa que vende.
  const letterheadUrl = brandOwner.letterheadUrl || sellerProfile?.letterhead_url || undefined

  const signedProfile = sellerProfile ? { ...sellerProfile, signatureUrl: await loadLetterSignature(sellerProfile.signatureUrl) } : null
  const htmlContent = isReseller
    ? createSupplierWarrantyLetterHTML(
        { ...data, companyName: effectiveSellerName, companyRuc: effectiveSellerRuc },
        signedProfile,
        letterheadUrl,
        ownerName,
      )
    : createDirectWarrantyLetterHTML(
        { ...data, companyName: effectiveSellerName, companyRuc: effectiveSellerRuc },
        brand,
        signedProfile,
        letterheadUrl,
      )

  const tempDiv = document.createElement("div")
  tempDiv.innerHTML = htmlContent
  tempDiv.style.position = "absolute"
  tempDiv.style.left = "-9999px"
  tempDiv.style.top = "0"
  tempDiv.style.width = "210mm"
  tempDiv.style.backgroundColor = "white"
  tempDiv.style.fontFamily = "Arial, sans-serif"
  document.body.appendChild(tempDiv)

  try {
    await Promise.all(Array.from(tempDiv.querySelectorAll("img")).map(img => img.decode().catch(error => {
      if (img.alt === "Membrete") throw new Error("No se pudo cargar el membrete de " + brand + ".")
      if (img.alt === "Firma") throw error
    })))
    const contentHeight = tempDiv.scrollHeight || 1123
    const canvas = await html2canvas(tempDiv, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      width: 794,
      height: contentHeight,
      scrollX: 0,
      scrollY: 0,
      logging: false,
    })

    const a4Width = 210
    const a4Height = 297
    const pdfHeight = (canvas.height * a4Width) / canvas.width
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: pdfHeight > a4Height ? [a4Width, pdfHeight] : "a4",
    })
    pdf.addImage(canvas.toDataURL("image/png", 1.0), "PNG", 0, 0, a4Width, pdfHeight, undefined, "FAST")
    const safeBrand = brand.replace(/[^a-zA-Z0-9]+/g, "_")
    const safeClient = data.clientName.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 40)
    pdf.save(`Certificado_Garantia_${safeBrand}_${data.letterNumber}_${safeClient}.pdf`)
  } finally {
    if (document.body.contains(tempDiv)) {
      document.body.removeChild(tempDiv)
    }
  }
}

function buildHeaderHTML(
  companyName: string,
  companyRuc: string,
  letterNumber: string,
  label: string,
  accentColor: string,
  logoUrl?: string | null,
): string {
  return `
    <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid ${escapeHtml(accentColor)}; padding-bottom: 10px; margin-bottom: 18px;">
      <div style="display: flex; align-items: center; gap: 12px;">
        ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" crossorigin="anonymous" alt="Logo" style="max-height: 48px; max-width: 110px; object-fit: contain;" />` : ""}
        <div>
          <h2 style="margin: 0; font-size: 16px; font-weight: 800; color: #0f172a;">${escapeHtml(companyName)}</h2>
          <p style="margin: 2px 0 0 0; font-size: 11px; color: #475569; font-family: monospace;">RUC: ${escapeHtml(companyRuc)}</p>
        </div>
      </div>
      <div style="text-align: right; font-size: 10px; color: #64748b;">
        <p style="margin: 0; font-weight: 700; color: ${escapeHtml(accentColor)};">${escapeHtml(label)}</p>
        <p style="margin: 2px 0 0 0; font-family: monospace;">N° ${escapeHtml(letterNumber)}</p>
      </div>
    </div>
  `
}

function createDirectWarrantyLetterHTML(
  data: WarrantyLetterData,
  brand: string,
  profile: CompanyOperationalProfile | null,
  letterheadUrl?: string,
): string {
  const accentColor = profile?.color || "#1348C7"
  const city = profile?.fiscalCity || "Lima"
  const currentDate = (data.customDate || new Date()).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
  const addressToDisplay = data.clientFiscalAddress || data.clientAddress || "Dirección no especificada"
  const monthsText =
    data.warrantyMonths === 1
      ? "un (1) mes"
      : data.warrantyMonths === 12
        ? "doce (12) meses"
        : `${data.warrantyMonths} meses`
  const topPadding = letterheadUrl ? "38mm" : "20mm"

  return `
    <div style="width: 210mm; min-height: 297mm; background: white; font-family: 'Arial', sans-serif; color: #0f172a; position: relative; overflow: hidden; margin: 0; padding: 0;">
      ${
        letterheadUrl
          ? `<div style="position: absolute; inset: 0; z-index: 1;"><img src="${escapeHtml(letterheadUrl)}" alt="Membrete" style="width: 100%; height: 100%; object-fit: cover;" crossorigin="anonymous" /></div>`
          : ""
      }
      <div style="position: relative; z-index: 2; padding: ${topPadding} 24mm 20mm 24mm; box-sizing: border-box;">
        ${!letterheadUrl ? buildHeaderHTML(data.companyName, data.companyRuc, data.letterNumber, "CERTIFICADO DE GARANTÍA", accentColor, profile?.logo_url || data.companyLogoUrl) : ""}

        <div style="text-align: center; margin-bottom: 14px;">
          <h1 style="margin: 0; font-size: 17px; font-weight: 800; letter-spacing: 0.6px;">CERTIFICADO DE GARANTÍA</h1>
          <p style="margin: 3px 0 0 0; font-size: 12px; font-weight: 700;">N° ${escapeHtml(data.letterNumber)}</p>
        </div>

        <div style="margin-bottom: 14px; font-size: 11px; line-height: 1.45;">
          <p style="margin: 0 0 8px 0; text-align: right; font-weight: 600;">${escapeHtml(city)}, ${escapeHtml(currentDate)}</p>
          <p style="margin: 0 0 2px 0; font-weight: 700;">SEÑORES:</p>
          <h3 style="margin: 0 0 2px 0; font-size: 13px; font-weight: 800;">${escapeHtml(data.clientName)}</h3>
          <p style="margin: 0 0 2px 0;">RUC: ${escapeHtml(data.clientRuc)}</p>
          <p style="margin: 0;">${escapeHtml(addressToDisplay)}</p>
        </div>

        <div style="font-size: 11px; line-height: 1.55; text-align: justify; margin-bottom: 14px;">
          <p style="margin: 0 0 10px 0;">
            Por medio de la presente, <strong>${escapeHtml(data.companyName)}</strong> (RUC ${escapeHtml(data.companyRuc)})
            garantiza los siguientes bienes por un período de <strong>${escapeHtml(monthsText)}</strong> contados a partir de la
            fecha de entrega al usuario final, cubriendo defectos de fabricación y fallos de funcionamiento bajo condiciones
            normales de operación:
          </p>

          <div style="margin: 10px 0; padding: 10px 14px; border-left: 3px solid ${escapeHtml(accentColor)}; background: #f8fafc;">
            ${data.products
              .map(
                (product) => `
              <p style="margin: 0 0 5px 0; font-size: 10.5px; font-weight: 700;">
                • ${product.quantity.toString().padStart(2, "0")} UND. ${escapeHtml(brand)} ${escapeHtml(getProductDisplayText(product).toUpperCase())} — CÓDIGO ${escapeHtml((product.code || "S/N").toUpperCase())}
              </p>
            `,
              )
              .join("")}
          </div>

          <p style="margin: 8px 0 0 0;">
            <strong>Titular / Distribuidor autorizado:</strong> ${escapeHtml(data.companyName)}
          </p>
        </div>

        <div style="margin-bottom: 12px; font-size: 10.5px; line-height: 1.45;">
          <h3 style="margin: 0 0 6px 0; font-size: 11.5px; font-weight: 700;">Exclusiones de la Garantía</h3>
          <p style="margin: 0 0 4px 0;">Esta garantía no será válida en los siguientes casos:</p>
          <p style="margin: 0 0 3px 0;">• Uso en condiciones distintas a las especificadas por el fabricante.</p>
          <p style="margin: 0 0 3px 0;">• Intervención, modificación o reparación realizada por terceros no autorizados por ${escapeHtml(data.companyName)}.</p>
          <p style="margin: 0 0 3px 0;">• Uso indebido, negligencia, accidentes, sobrecargas eléctricas, exposición a líquidos o daño intencional.</p>
        </div>

        <div style="margin-bottom: 14px; padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center; font-size: 10px; font-weight: 700;">
          ESTA GARANTÍA AMPARA ÚNICAMENTE LOS BIENES DESCRITOS EN ESTE DOCUMENTO Y NO ES TRANSFERIBLE.
        </div>

        <div style="margin-top: 22px; font-size: 11px;">
          <p style="margin: 0 0 10px 0;">Atentamente,</p>
          <div style="margin-top: 10px; width: 230px; text-align: center;">
            ${
              profile?.signatureUrl
                ? `<img src="${escapeHtml(profile.signatureUrl)}" crossorigin="anonymous" alt="Firma" style="max-height: 55px; max-width: 170px; object-fit: contain; margin: 0 auto 4px auto; display: block;" />`
                : `<div style="height: 40px;"></div>`
            }
            <div style="border-top: 1px solid #0f172a; padding-top: 6px;">
              <p style="margin: 0; font-weight: 700; font-size: 10.5px;">${escapeHtml(profile?.legalRepresentative || data.companyName)}</p>
              <p style="margin: 2px 0 0 0; font-size: 9.5px; color: #475569;">${escapeHtml(profile?.legalRepresentativeRole || "Representante Legal")}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `
}

function createSupplierWarrantyLetterHTML(
  data: WarrantyLetterData,
  profile: CompanyOperationalProfile | null,
  letterheadUrl: string | undefined,
  ownerName: string,
): string {
  const accentColor = profile?.color || "#1348C7"
  const city = profile?.fiscalCity || "Lima"
  const currentDate = (data.customDate || new Date()).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
  const addressToDisplay = data.clientFiscalAddress || data.clientAddress || "Dirección no especificada"
  const topPadding = letterheadUrl ? "38mm" : "20mm"

  return `
    <div style="width: 210mm; min-height: 297mm; background: white; font-family: 'Arial', sans-serif; color: #0f172a; position: relative; overflow: hidden; margin: 0; padding: 0;">
      ${
        letterheadUrl
          ? `<div style="position: absolute; inset: 0; z-index: 1;"><img src="${escapeHtml(letterheadUrl)}" alt="Membrete" style="width: 100%; height: 100%; object-fit: cover;" crossorigin="anonymous" /></div>`
          : ""
      }
      <div style="position: relative; z-index: 2; padding: ${topPadding} 24mm 20mm 24mm; box-sizing: border-box;">
        ${!letterheadUrl ? buildHeaderHTML(data.companyName, data.companyRuc, data.letterNumber, "GARANTÍA DE PROVEEDOR", accentColor, profile?.logo_url || data.companyLogoUrl) : ""}

        <div style="text-align: center; margin-bottom: 14px;">
          <h1 style="margin: 0; font-size: 17px; font-weight: 800; letter-spacing: 0.6px;">CARTA DE GARANTÍA DE PROVEEDOR</h1>
          <p style="margin: 3px 0 0 0; font-size: 12px; font-weight: 700;">N° ${escapeHtml(data.letterNumber)}</p>
        </div>

        <div style="text-align: right; margin-bottom: 12px; font-size: 11px; font-weight: 600;">
          ${escapeHtml(city)}, ${escapeHtml(currentDate)}
        </div>

        <div style="margin-bottom: 14px; font-size: 11px; line-height: 1.45;">
          <p style="margin: 0 0 2px 0; font-weight: 700;">SEÑORES:</p>
          <h3 style="margin: 0 0 2px 0; font-size: 13px; font-weight: 800;">${escapeHtml(data.clientName)}</h3>
          <p style="margin: 0 0 2px 0;">RUC: ${escapeHtml(data.clientRuc)}</p>
          <p style="margin: 0;">DIRECCIÓN: ${escapeHtml(addressToDisplay)}</p>
        </div>

        <div style="font-size: 11px; line-height: 1.55; text-align: justify; margin-bottom: 14px;">
          <p style="margin: 0 0 10px 0;">
            Por medio de la presente, <strong>${escapeHtml(data.companyName)}</strong> extiende la presente garantía en
            calidad de proveedor autorizado, respaldando la operatividad y calidad de los siguientes bienes:
          </p>

          <div style="margin: 10px 0; padding: 10px 14px; border-left: 3px solid ${escapeHtml(accentColor)}; background: #f8fafc;">
            ${data.products
              .map(
                (product) => `
              <p style="margin: 0 0 5px 0; font-size: 10.5px; font-weight: 700;">
                • ${product.quantity} UND. ${escapeHtml(getProductDisplayText(product).toUpperCase())} (MARCA: ${escapeHtml((product.brand?.trim() || "GENERICO").toUpperCase())})
              </p>
            `,
              )
              .join("")}
          </div>

          <p style="margin: 10px 0;">
            Esta garantía tiene una validez de <strong>${data.warrantyMonths} MESES</strong> y se emite en respaldo a la
            <strong>Garantía Original N° ${escapeHtml(data.linkedWarrantyNumber || "____________")}</strong> otorgada por el
            propietario de la marca, <strong>${escapeHtml(ownerName)}</strong>.
          </p>
          <p style="margin: 0;">
            Nuestra empresa asume la responsabilidad de gestionar cualquier reclamo de garantía directamente con el titular
            de la marca para asegurar el soporte técnico, reparación o reemplazo que corresponda.
          </p>
        </div>

        <div style="margin-top: 22px; font-size: 11px;">
          <p style="margin: 0 0 10px 0;">Atentamente,</p>
          <div style="margin-top: 10px; width: 230px; text-align: center;">
            ${
              profile?.signatureUrl
                ? `<img src="${escapeHtml(profile.signatureUrl)}" crossorigin="anonymous" alt="Firma" style="max-height: 55px; max-width: 170px; object-fit: contain; margin: 0 auto 4px auto; display: block;" />`
                : `<div style="height: 40px;"></div>`
            }
            <div style="border-top: 1px solid #0f172a; padding-top: 6px;">
              <p style="margin: 0; font-weight: 700; font-size: 10.5px;">${escapeHtml(profile?.legalRepresentative || data.companyName)}</p>
              <p style="margin: 2px 0 0 0; font-size: 9.5px; color: #475569;">${escapeHtml(profile?.legalRepresentativeRole || "Representante Legal")}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `
}

export const generateWarrantyLetter = generateWarrantyLetters
