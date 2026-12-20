import { loadLetterSignature } from "./letter-signature"
import jsPDF from "jspdf"
import html2canvas from "html2canvas"
import type { CompanyOperationalProfile } from "./company-config"
import { fetchCompanyOperationalProfile } from "./company-config-reads"
import { supabase } from "./supabase"

export interface PresentationLetterData {
  companyId?: string
  companyName?: string
  companyRuc?: string
  companyCode: string
  companyLogoUrl?: string

  letterNumber: string

  clientName: string
  clientRuc: string
  clientAddress: string

  createdBy: string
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

const loadImageAsBase64 = async (url: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      const ctx = canvas.getContext("2d")
      canvas.width = img.width
      canvas.height = img.height
      if (ctx) {
        ctx.drawImage(img, 0, 0)
        resolve(canvas.toDataURL("image/png"))
      } else {
        reject(new Error("No se pudo obtener el contexto del canvas"))
      }
    }
    img.onerror = () => reject(new Error(`Error al cargar la imagen: ${url}`))
    img.src = url
  })
}

export const generatePresentationLetter = async (data: PresentationLetterData): Promise<void> => {
  const { profile } = await fetchCompanyOperationalProfile(supabase, {
    id: data.companyId || null,
    code: data.companyCode || null,
  })

  if (profile) {
    data.companyId = profile.id
    data.companyCode = profile.code
    data.companyName = data.companyName || profile.name
    data.companyRuc = data.companyRuc || profile.ruc || "N/A"
    data.companyLogoUrl = data.companyLogoUrl || profile.logo_url || undefined
  }

  let letterheadBase64: string | null = null
  if (profile?.letterhead_url) {
    try {
      letterheadBase64 = await loadImageAsBase64(profile.letterhead_url)
    } catch {
      letterheadBase64 = null
    }
  }

  let logoBase64: string | null = null
  if (!letterheadBase64 && data.companyLogoUrl) {
    try {
      logoBase64 = await loadImageAsBase64(data.companyLogoUrl)
    } catch {
      logoBase64 = null
    }
  }

  const signatureBase64 = await loadLetterSignature(profile?.signatureUrl)
  const htmlContent = createPresentationLetterHTML(data, profile, letterheadBase64, logoBase64, signatureBase64)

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
    const safeClient = data.clientName.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 40)
    pdf.save(`Carta_Presentacion_${data.companyCode || "EMP"}_${safeClient}.pdf`)
  } finally {
    if (document.body.contains(tempDiv)) {
      document.body.removeChild(tempDiv)
    }
  }
}

function createPresentationLetterHTML(
  data: PresentationLetterData,
  profile: CompanyOperationalProfile | null,
  letterheadBase64: string | null,
  logoBase64: string | null,
  signatureBase64: string | null,
): string {
  const accentColor = profile?.color || "#1348C7"
  const city = profile?.fiscalCity || "Lima"
  const currentDate = (data.customDate || new Date()).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })

  const companyDisplay = data.companyName || profile?.name || "Empresa"
  const companyRuc = data.companyRuc || profile?.ruc || "N/A"
  const summary =
    profile?.presentationSummary ||
    profile?.description ||
    "Somos una organización con experiencia en el mercado peruano, enfocada en brindar soluciones confiables con altos estándares de calidad, cumplimiento y atención oportuna para el sector público y privado."

  const contactItems = [
    profile?.address ? `<li><strong>Domicilio Fiscal:</strong> ${escapeHtml(profile.address)}</li>` : "",
    profile?.phone ? `<li><strong>Central Telefónica:</strong> ${escapeHtml(profile.phone)}</li>` : "",
    profile?.mobile ? `<li><strong>Celular:</strong> ${escapeHtml(profile.mobile)}</li>` : "",
    profile?.contactEmails?.length
      ? `<li><strong>Correos Electrónicos:</strong> ${escapeHtml(profile.contactEmails.join(" / "))}</li>`
      : "",
  ].filter(Boolean)

  const topPadding = letterheadBase64 ? "42mm" : "20mm"

  return `
    <div style="width: 210mm; min-height: 297mm; background: white; font-family: 'Arial', sans-serif; color: #0f172a; position: relative; overflow: hidden; margin: 0; padding: 0;">
      ${
        letterheadBase64
          ? `<div style="position: absolute; inset: 0; z-index: 1;"><img src="${letterheadBase64}" alt="Hoja membretada" style="width: 100%; height: 100%; object-fit: cover;" /></div>`
          : ""
      }
      <div style="position: relative; z-index: 2; padding: ${topPadding} 22mm 22mm 22mm; box-sizing: border-box;">
        ${
          !letterheadBase64
            ? `
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid ${escapeHtml(accentColor)}; padding-bottom: 10px; margin-bottom: 18px;">
            <div style="display: flex; align-items: center; gap: 12px;">
              ${logoBase64 ? `<img src="${logoBase64}" alt="Logo" style="max-height: 48px; max-width: 110px; object-fit: contain;" />` : ""}
              <div>
                <h2 style="margin: 0; font-size: 16px; font-weight: 800; color: #0f172a;">${escapeHtml(companyDisplay)}</h2>
                <p style="margin: 2px 0 0 0; font-size: 11px; color: #475569; font-family: monospace;">RUC: ${escapeHtml(companyRuc)}</p>
              </div>
            </div>
            <div style="text-align: right; font-size: 10px; color: #64748b;">
              <p style="margin: 0; font-weight: 700; color: ${escapeHtml(accentColor)};">CARTA DE PRESENTACIÓN</p>
              <p style="margin: 2px 0 0 0; font-family: monospace;">${escapeHtml(data.letterNumber)}</p>
            </div>
          </div>
        `
            : ""
        }

        <div style="text-align: center; margin-bottom: 12px;">
          <h1 style="margin: 0; font-size: 16px; font-weight: 800; text-decoration: underline;">CARTA DE PRESENTACIÓN</h1>
          <h2 style="margin: 4px 0 0 0; font-size: 13px; font-weight: 700;">${escapeHtml(data.letterNumber)}</h2>
        </div>

        <div style="text-align: right; margin-bottom: 12px; font-size: 11.5px; color: #334155;">
          <strong>${escapeHtml(city)}, ${escapeHtml(currentDate)}</strong>
        </div>

        <div style="margin-bottom: 12px; font-size: 11.5px; line-height: 1.45;">
          <p style="margin: 0 0 2px 0; font-weight: 700;">SEÑORES / ENTIDAD:</p>
          <h3 style="margin: 0 0 2px 0; font-size: 13px; font-weight: 800;">${escapeHtml(data.clientName)}</h3>
          <p style="margin: 0 0 2px 0;">RUC: ${escapeHtml(data.clientRuc)}</p>
          <p style="margin: 0;">${escapeHtml(data.clientAddress)}</p>
        </div>

        <div style="margin-bottom: 12px; font-size: 11.5px;">
          <strong>ASUNTO:</strong> Presentación institucional y propuesta de atención comercial${profile?.businessSector ? ` — ${escapeHtml(profile.businessSector)}` : ""}.
        </div>

        <div style="font-size: 11.5px; text-align: justify; line-height: 1.6;">
          <p style="margin: 0 0 10px 0;">De nuestra mayor consideración:</p>
          <p style="margin: 0 0 10px 0;">
            Es grato dirigirnos a ustedes para saludarlos cordialmente y presentar a
            <strong>${escapeHtml(companyDisplay)}</strong>, identificada con RUC N°
            <strong>${escapeHtml(companyRuc)}</strong>.
          </p>
          <p style="margin: 0 0 10px 0;">${escapeHtml(summary)}</p>
          <p style="margin: 0 0 10px 0;">
            En ese sentido, solicitamos ser considerados como proveedores potenciales en sus procesos de contratación,
            cotizaciones directas o requerimientos institucionales, garantizando atención oportuna, documentación
            reglamentaria en regla y precios competitivos.
          </p>
          ${
            contactItems.length > 0
              ? `
            <p style="margin: 0 0 6px 0;">Para coordinaciones y cotizaciones, quedamos a su disposición en nuestros canales oficiales:</p>
            <ul style="margin: 0 0 12px 0; padding-left: 18px; line-height: 1.55;">
              ${contactItems.join("")}
            </ul>
          `
              : ""
          }
          <p style="margin: 0;">
            Sin otro particular, agradecemos de antemano la atención brindada y quedamos atentos a sus gratas noticias.
          </p>
        </div>

        <div style="margin-top: 28px; font-size: 11.5px;">
          <p style="margin: 0 0 10px 0;">Atentamente,</p>
          <div style="margin-top: 12px; width: 240px; text-align: center;">
            ${
              signatureBase64
                ? `<img src="${signatureBase64}" alt="Firma" style="max-height: 60px; max-width: 180px; object-fit: contain; margin: 0 auto 4px auto; display: block;" />`
                : `<div style="height: 46px;"></div>`
            }
            <div style="border-top: 1px solid #0f172a; padding-top: 6px;">
              <p style="margin: 0; font-weight: 700; font-size: 11px;">${escapeHtml(profile?.legalRepresentative || companyDisplay)}</p>
              <p style="margin: 2px 0 0 0; font-size: 10px; color: #334155;">${escapeHtml(profile?.legalRepresentativeRole || "Representante Legal")}</p>
              <p style="margin: 2px 0 0 0; font-size: 9.5px; color: #475569; font-family: monospace;">RUC: ${escapeHtml(companyRuc)}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `
}
