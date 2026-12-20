import { supabase } from "./supabase"
import { profileToBankingInfo, type ProfileBankingInfo } from "./company-config"
import { fetchCompanyOperationalProfile } from "./company-config-reads"

export type BankingInfo = ProfileBankingInfo

export interface CompanyBankingData {
  [companyCode: string]: BankingInfo
}

/**
 * Resuelve la información bancaria, fiscal y de contacto dinámicamente desde ATLASedu
 * (`companies` + `company_settings`). Nunca contiene datos hardcodeados.
 */
export const resolveCompanyBankingInfo = async (lookup: {
  id?: string | null
  code?: string | null
}): Promise<BankingInfo | null> => {
  try {
    const { profile } = await fetchCompanyOperationalProfile(supabase, lookup)
    return profileToBankingInfo(profile)
  } catch (error) {
    console.warn("No se pudo resolver la información bancaria de la empresa:", error)
    return null
  }
}

/**
 * Compatibilidad síncrona: sin datos hardcodeados legacy.
 * Usa `resolveCompanyBankingInfo` para obtener la información real desde base de datos.
 */
export const getBankingInfoByCompanyCode = (_companyCode: string): BankingInfo | null => {
  return null
}

/**
 * Obtiene información bancaria por ID de empresa desde la base de datos.
 */
export const getBankingInfoByCompanyId = async (companyId: string): Promise<BankingInfo | null> => {
  return resolveCompanyBankingInfo({ id: companyId })
}

export const formatBankingInfo = (bankingInfo: BankingInfo): string => {
  const sections: string[] = []

  if (bankingInfo.bankAccount) {
    sections.push(
      [
        `CUENTA ${bankingInfo.bankAccount.type} SOLES ${bankingInfo.bankAccount.bank}`,
        `CTA: ${bankingInfo.bankAccount.accountNumber}`,
        bankingInfo.bankAccount.cci ? `CCI: ${bankingInfo.bankAccount.cci}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    )
  }

  if (bankingInfo.detractionAccount) {
    sections.push(`CUENTA DE DETRACCIÓN\nCTA: ${bankingInfo.detractionAccount.accountNumber}`)
  }

  if (bankingInfo.fiscalAddress) {
    sections.push(`Domicilio Fiscal:\n${bankingInfo.fiscalAddress}`)
  }

  if (bankingInfo.contactInfo) {
    if (bankingInfo.contactInfo.mobile) {
      sections.push(`CELULAR:\n${bankingInfo.contactInfo.mobile}`)
    }
    if (bankingInfo.contactInfo.phone) {
      sections.push(`CENTRAL TELEFÓNICA:\n${bankingInfo.contactInfo.phone}`)
    }
    if (bankingInfo.contactInfo.email && bankingInfo.contactInfo.email.length > 0) {
      sections.push(`CORREO ELECTRÓNICO:\n${bankingInfo.contactInfo.email.join(" / ")}`)
    }
  }

  return sections.join("\n\n")
}

export const formatContactInfo = (bankingInfo: BankingInfo): string => {
  const parts: string[] = []

  if (bankingInfo.contactInfo) {
    if (bankingInfo.contactInfo.mobile) {
      parts.push(`Celular: ${bankingInfo.contactInfo.mobile}`)
    }
    if (bankingInfo.contactInfo.phone) {
      parts.push(`Teléfono: ${bankingInfo.contactInfo.phone}`)
    }
    if (bankingInfo.contactInfo.email && bankingInfo.contactInfo.email.length > 0) {
      parts.push(`Email: ${bankingInfo.contactInfo.email.join(", ")}`)
    }
  }

  return parts.join("\n")
}
