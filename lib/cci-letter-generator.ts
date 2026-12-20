import { loadLetterSignature } from "./letter-signature"
import jsPDF from "jspdf"
import html2canvas from "html2canvas"
import { profileToBankingInfo, type CompanyOperationalProfile } from "./company-config"
import { fetchCompanyOperationalProfile } from "./company-config-reads"
import type { BankingInfo } from "./company-banking-info"
import { supabase } from "./supabase"

export interface CCILetterData {
  companyId?: string
  companyName?: string
  companyRuc?: string
  companyCode: string
  companyLogoUrl?: string
  bankingInfo?: BankingInfo

  letterNumber: string

  clientName: string
  clientRuc: string
  clientAddress: string
  clientFiscalAddress?: string

  ocam?: string | null
  oc?: string | null
  siaf?: string | null
  physical_order?: string | null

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

async function renderHtmlToPdf(htmlContent: string, fileName: string): Promise<void> {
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
    pdf.save(fileName)
  } finally {
    if (document.body.contains(tempDiv)) {
      document.body.removeChild(tempDiv)
    }
  }
}

export const generateCCILetter = async (data: CCILetterData): Promise<void> => {
  let targetCompanyId = data.companyId || null
  let targetCompanyCode = data.companyCode || ""

  if (!targetCompanyId) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("company_id, departments!profiles_department_id_fkey(company_id)")
          .eq("id", user.id)
          .maybeSingle()

        targetCompanyId =
          (profile as any)?.company_id || (profile as any)?.departments?.company_id || null
      }
    } catch (err) {
      console.warn("No se pudo obtener la empresa del perfil para carta CCI:", err)
    }
  }

  const { profile } = await fetchCompanyOperationalProfile(supabase, {
    id: targetCompanyId,
    code: targetCompanyCode || null,
  })

  if (profile) {
    data.companyId = profile.id
    data.companyCode = profile.code
    data.companyName = data.companyName || profile.name
    data.companyRuc = data.companyRuc || profile.ruc || "N/A"
    data.companyLogoUrl = data.companyLogoUrl || profile.logo_url || undefined
    if (!data.bankingInfo) {
      data.bankingInfo = profileToBankingInfo(profile) || undefined
    }
  }

  if (!data.companyName) {
    throw new Error("No se pudieron obtener los datos de la empresa. Verifica la configuración empresarial.")
  }

  let letterheadBase64: string | null = null
  if (profile?.letterhead_url) {
    try {
      letterheadBase64 = await loadImageAsBase64(profile.letterhead_url)
    } catch (error) {
      console.warn("Error al cargar hoja membretada, usando encabezado corporativo estándar:", error)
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
  const htmlContent = createUnifiedCCILetterHTML(data, profile, letterheadBase64, logoBase64, signatureBase64)
  const safeClient = data.clientName.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 40)
  const fileName = `Carta_CCI_${data.companyCode || "EMP"}_${safeClient}.pdf`
  await renderHtmlToPdf(htmlContent, fileName)
}

function createUnifiedCCILetterHTML(
  data: CCILetterData,
  profile: CompanyOperationalProfile | null,
  letterheadBase64: string | null,
  logoBase64: string | null,
  signatureBase64: string | null,
): string {
  const accentColor = profile?.color || "#1348C7"
  const city = profile?.fiscalCity || "Lima"
  const formattedDate = (data.customDate || new Date()).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })

  const referenceParts = [
    data.ocam ? `O/C Electrónica: ${escapeHtml(data.ocam)}` : "",
    data.physical_order ? `O/C Física: ${escapeHtml(data.physical_order)}` : "",
    data.oc ? `OC: ${escapeHtml(data.oc)}` : "",
    data.siaf ? `Exp. SIAF: ${escapeHtml(data.siaf)}` : "",
  ].filter(Boolean)

  const bank = data.bankingInfo?.bankAccount
  const detraction = data.bankingInfo?.detractionAccount
  const addressToDisplay = data.clientFiscalAddress || data.clientAddress || "Dirección no registrada"
  const topPadding = letterheadBase64 ? "42mm" : "20mm"

  const bankTableRows = bank
    ? `
      <tr>
        <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-weight: 700; width: 38%; background: #f8fafc;">Entidad Bancaria</td>
        <td style="padding: 8px 12px; border: 1px solid #d1d5db;">${escapeHtml(bank.bank)} (${escapeHtml(bank.type)} SOLES)</td>
      </tr>
      <tr>
        <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-weight: 700; background: #f8fafc;">N° de Cuenta</td>
        <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-family: monospace;">${escapeHtml(bank.accountNumber)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-weight: 700; background: #f8fafc;">Código de Cuenta Interbancaria (CCI)</td>
        <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-family: monospace; font-weight: 700;">${escapeHtml(bank.cci || "Por configurar")}</td>
      </tr>
    `
    : `
      <tr>
        <td colspan="2" style="padding: 12px; border: 1px solid #d1d5db; color: #64748b; font-style: italic;">
          Los datos bancarios aún no han sido configurados en Configuración → Empresas y Perú.
        </td>
      </tr>
    `

  const detractionRow = detraction
    ? `
      <tr>
        <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-weight: 700; background: #f8fafc;">Cuenta de Detracción (BN)</td>
        <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-family: monospace;">${escapeHtml(detraction.accountNumber)}</td>
      </tr>
    `
    : ""

  const contactLines = [
    data.bankingInfo?.fiscalAddress ? `<strong>Domicilio Fiscal:</strong> ${escapeHtml(data.bankingInfo.fiscalAddress)}` : "",
    data.bankingInfo?.contactInfo?.phone ? `<strong>Teléfono:</strong> ${escapeHtml(data.bankingInfo.contactInfo.phone)}` : "",
    data.bankingInfo?.contactInfo?.mobile ? `<strong>Celular:</strong> ${escapeHtml(data.bankingInfo.contactInfo.mobile)}` : "",
    data.bankingInfo?.contactInfo?.email?.length
      ? `<strong>Correo:</strong> ${escapeHtml(data.bankingInfo.contactInfo.email.join(" / "))}`
      : "",
  ].filter(Boolean)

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
                <h2 style="margin: 0; font-size: 16px; font-weight: 800; color: #0f172a;">${escapeHtml(data.companyName)}</h2>
                <p style="margin: 2px 0 0 0; font-size: 11px; color: #475569; font-family: monospace;">RUC: ${escapeHtml(data.companyRuc || "N/A")}</p>
              </div>
            </div>
            <div style="text-align: right; font-size: 10px; color: #64748b;">
              <p style="margin: 0; font-weight: 700; color: ${escapeHtml(accentColor)};">CARTA DE AUTORIZACIÓN CCI</p>
              <p style="margin: 2px 0 0 0; font-family: monospace;">${escapeHtml(data.letterNumber)}</p>
            </div>
          </div>
        `
            : ""
        }

        <div style="text-align: right; font-size: 11px; margin-bottom: 14px; color: #334155;">
          ${escapeHtml(city)}, ${escapeHtml(formattedDate)}
        </div>

        <div style="text-align: center; margin-bottom: 18px;">
          <h1 style="margin: 0; font-size: 16px; font-weight: 800; letter-spacing: 0.4px; text-decoration: underline;">
            CARTA DE AUTORIZACIÓN DE PAGO CON CÓDIGO DE CUENTA INTERBANCARIA (CCI)
          </h1>
          <p style="margin: 4px 0 0 0; font-size: 12px; font-weight: 700;">N° ${escapeHtml(data.letterNumber)}</p>
        </div>

        <div style="margin-bottom: 14px; font-size: 11.5px; line-height: 1.5;">
          <p style="margin: 0 0 2px 0; font-weight: 700;">Señores:</p>
          <p style="margin: 0 0 2px 0; font-weight: 800; font-size: 12.5px;">${escapeHtml(data.clientName)}</p>
          <p style="margin: 0 0 2px 0;">RUC: <strong>${escapeHtml(data.clientRuc)}</strong></p>
          <p style="margin: 0;">${escapeHtml(addressToDisplay)}</p>
          ${referenceParts.length > 0 ? `<p style="margin: 8px 0 0 0; padding: 6px 10px; background: #f8fafc; border-left: 3px solid ${escapeHtml(accentColor)}; font-size: 10.5px;"><strong>Referencia:</strong> ${referenceParts.join(" | ")}</p>` : ""}
        </div>

        <div style="font-size: 11.5px; line-height: 1.6; text-align: justify; margin-bottom: 14px;">
          <p style="margin: 0 0 10px 0;">
            Por medio de la presente, autorizo expresamente que los pagos que correspondan a favor de
            <strong>${escapeHtml(data.companyName)}</strong>, identificada con RUC N°
            <strong>${escapeHtml(data.companyRuc || "N/A")}</strong>, sean abonados en la cuenta bancaria en
            moneda nacional (Soles) que se detalla a continuación, conforme a la normativa vigente de Tesorería del Perú:
          </p>

          <table style="width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 11px;">
            <tbody>
              <tr>
                <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-weight: 700; background: #f8fafc;">Titular de la Cuenta</td>
                <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-weight: 700;">${escapeHtml(data.companyName)}</td>
              </tr>
              <tr>
                <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-weight: 700; background: #f8fafc;">RUC del Titular</td>
                <td style="padding: 8px 12px; border: 1px solid #d1d5db; font-family: monospace;">${escapeHtml(data.companyRuc || "N/A")}</td>
              </tr>
              ${bankTableRows}
              ${detractionRow}
            </tbody>
          </table>

          <p style="margin: 10px 0 0 0;">
            Asimismo, dejo constancia de que la cuenta bancaria indicada está vinculada al RUC consignado y que cualquier
            modificación será comunicada oportunamente por escrito.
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
              <p style="margin: 0; font-weight: 700; font-size: 11px;">${escapeHtml(profile?.legalRepresentative || data.companyName)}</p>
              <p style="margin: 2px 0 0 0; font-size: 10px; color: #334155;">${escapeHtml(profile?.legalRepresentativeRole || "Representante Legal")}</p>
              ${profile?.legalRepresentativeDni ? `<p style="margin: 2px 0 0 0; font-size: 9.5px; color: #475569; font-family: monospace;">DNI/CE: ${escapeHtml(profile.legalRepresentativeDni)}</p>` : ""}
              <p style="margin: 2px 0 0 0; font-size: 9.5px; color: #475569; font-family: monospace;">RUC: ${escapeHtml(data.companyRuc || "N/A")}</p>
            </div>
          </div>
        </div>

        ${
          contactLines.length > 0 && !letterheadBase64
            ? `
          <div style="margin-top: 32px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 9.5px; color: #475569; text-align: center; line-height: 1.5;">
            ${contactLines.join(" &nbsp;|&nbsp; ")}
          </div>
        `
            : ""
        }
      </div>
    </div>
  `
}
