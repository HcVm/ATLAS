export interface CompanyExtendedSettings {
  company_id: string
  fiscal_city: string
  phone: string | null
  mobile: string | null
  contact_emails: string[]
  bank_name: string | null
  bank_account_type: "CORRIENTE" | "AHORROS" | null
  bank_account_number: string | null
  bank_cci: string | null
  detraction_account: string | null
  legal_representative: string | null
  legal_representative_dni: string | null
  legal_representative_role: string | null
  signature_url: string | null
  quotation_prefix: string | null
  sale_prefix: string | null
  warranty_prefix: string | null
  presentation_prefix: string | null
  monitored_brands: string[]
  brand_aliases: Record<string, string[]>
  business_sector: string | null
  presentation_summary: string | null
  whatsapp_url: string | null
  updated_at?: string | null
}

export interface CompanyOperationalProfile {
  id: string
  code: string
  name: string
  ruc: string | null
  address: string | null
  description: string | null
  color: string | null
  logo_url: string | null
  letterhead_url: string | null
  default_depreciation_method: "monthly" | "daily" | null
  fiscalCity: string
  phone: string | null
  mobile: string | null
  contactEmails: string[]
  bankName: string | null
  bankAccountType: "CORRIENTE" | "AHORROS" | null
  bankAccountNumber: string | null
  bankCci: string | null
  detractionAccount: string | null
  legalRepresentative: string | null
  legalRepresentativeDni: string | null
  legalRepresentativeRole: string | null
  signatureUrl: string | null
  quotationPrefix: string | null
  salePrefix: string | null
  warrantyPrefix: string | null
  presentationPrefix: string | null
  monitoredBrands: string[]
  brandAliases: Record<string, string[]>
  businessSector: string | null
  presentationSummary: string | null
  whatsappUrl: string | null
}

export interface ProfileBankingInfo {
  bankAccount?: {
    bank: string
    accountNumber: string
    cci: string
    type: "CORRIENTE" | "AHORROS"
  }
  detractionAccount?: {
    accountNumber: string
  }
  fiscalAddress?: string
  contactInfo?: {
    mobile?: string
    phone?: string
    email?: string[]
  }
}

export type DocumentPrefixKind =
  | "quotation"
  | "sale"
  | "warranty"
  | "reseller_warranty"
  | "presentation"

const SUNAT_RUC_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
const SUNAT_VALID_PREFIXES = new Set(["10", "15", "17", "20"])

const BRAND_BADGE_CLASSES = [
  "bg-blue-600 text-white",
  "bg-emerald-600 text-white",
  "bg-indigo-600 text-white",
  "bg-amber-600 text-white",
  "bg-cyan-600 text-white",
  "bg-slate-700 text-white",
  "bg-teal-600 text-white",
  "bg-rose-600 text-white",
] as const

export const PERU_FISCAL_CITIES = [
  "Lima",
  "Callao",
  "Arequipa",
  "Trujillo",
  "Chiclayo",
  "Piura",
  "Cusco",
  "Huancayo",
  "Iquitos",
  "Pucallpa",
  "Tacna",
  "Ica",
  "Juliaca",
  "Puerto Maldonado",
  "Cajamarca",
  "Ayacucho",
  "Huaraz",
  "Tarapoto",
  "Tumbes",
  "Moquegua",
  "Puno",
] as const

export const PERU_BANKS = [
  "BCP",
  "BBVA",
  "Interbank",
  "Scotiabank",
  "BanBif",
  "Banco Pichincha",
  "Banco de la Nación",
  "Banco GNB",
  "MiBanco",
  "Otro",
] as const

export function sanitizeDigits(value: string | null | undefined): string {
  return String(value ?? "").replace(/\D/g, "")
}

export function validatePeruvianRuc(ruc: string | null | undefined): boolean {
  const digits = sanitizeDigits(ruc)
  return /^\d{11}$/.test(digits)
}

export function validateSunatRucChecksum(ruc: string | null | undefined): boolean {
  const digits = sanitizeDigits(ruc)
  if (!/^\d{11}$/.test(digits)) return false
  const prefix = digits.slice(0, 2)
  if (!SUNAT_VALID_PREFIXES.has(prefix)) return false

  const sum = SUNAT_RUC_WEIGHTS.reduce((acc, weight, idx) => acc + Number(digits[idx]) * weight, 0)
  const remainder = 11 - (sum % 11)
  const checkDigit = remainder === 10 ? 0 : remainder === 11 ? 1 : remainder
  return checkDigit === Number(digits[10])
}

export function validatePeruvianCci(cci: string | null | undefined): boolean {
  const digits = sanitizeDigits(cci)
  return /^\d{20}$/.test(digits)
}

export function normalizeCompanyCode(code?: string | null, fallbackName?: string | null): string {
  const source = (code || "").trim() || (fallbackName || "").trim()
  const cleaned = source
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 10)
  return cleaned || "EMP"
}

function sanitizePrefix(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "")
    .replace(/^-+|-+$/g, "")
}

export function resolveDocumentPrefix(
  kind: DocumentPrefixKind,
  companyCode: string,
  configuredPrefix?: string | null,
): string {
  const custom = configuredPrefix ? sanitizePrefix(configuredPrefix) : ""
  if (custom) return custom

  const code = normalizeCompanyCode(companyCode)
  switch (kind) {
    case "quotation":
      return `COT-${code}`
    case "sale":
      return `VEN-${code}`
    case "warranty":
      return `GAR-${code}`
    case "reseller_warranty":
      return `PROV-${code}-GAR`
    case "presentation":
      return `CARTA-${code}`
  }
}

function cleanBrandToken(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/^(MARCA\s*:\s*|MARCA\s+)/i, "")
    .replace(/\s+/g, " ")
    .trim()
}

export function buildBrandSearchPatterns(
  brands: readonly string[],
  aliases?: Record<string, string[]>,
): Map<string, string> {
  const patterns = new Map<string, string>()

  const registerBrandVariant = (variant: string, canonical: string) => {
    const cleanVariant = variant.trim().toUpperCase().replace(/\s+/g, " ")
    if (!cleanVariant) return
    patterns.set(cleanVariant, canonical)
    patterns.set(`MARCA: ${cleanVariant}`, canonical)
    patterns.set(`MARCA:${cleanVariant}`, canonical)
    patterns.set(`MARCA ${cleanVariant}`, canonical)
    const compact = cleanVariant.replace(/\s+/g, "")
    if (compact !== cleanVariant) {
      patterns.set(compact, canonical)
      patterns.set(`MARCA: ${compact}`, canonical)
      patterns.set(`MARCA:${compact}`, canonical)
      patterns.set(`MARCA ${compact}`, canonical)
    }
  }

  for (const rawBrand of brands) {
    const canonical = cleanBrandToken(rawBrand)
    if (!canonical) continue
    registerBrandVariant(canonical, canonical)

    const extraAliases = aliases?.[canonical] || aliases?.[rawBrand] || aliases?.[rawBrand.toUpperCase()]
    if (Array.isArray(extraAliases)) {
      for (const alias of extraAliases) {
        if (typeof alias === "string") {
          registerBrandVariant(alias, canonical)
        }
      }
    }
  }

  if (aliases) {
    for (const [key, list] of Object.entries(aliases)) {
      const canonical = cleanBrandToken(key)
      if (!canonical || !Array.isArray(list)) continue
      registerBrandVariant(canonical, canonical)
      for (const alias of list) {
        if (typeof alias === "string") {
          registerBrandVariant(alias, canonical)
        }
      }
    }
  }

  return patterns
}

export function normalizeMonitoredBrand(
  raw: string,
  brands: readonly string[] = [],
  aliases?: Record<string, string[]>,
): string {
  if (!raw) return ""
  const upperRaw = raw.toUpperCase().trim().replace(/\s+/g, " ")
  const stripped = cleanBrandToken(raw)
  if (!stripped) return ""

  if (brands.length > 0 || (aliases && Object.keys(aliases).length > 0)) {
    const patterns = buildBrandSearchPatterns(brands, aliases)
    const exact = patterns.get(upperRaw) || patterns.get(stripped)
    if (exact) return exact
    for (const [pattern, canonical] of patterns.entries()) {
      if (upperRaw === pattern || stripped === pattern) return canonical
    }
    for (const [pattern, canonical] of patterns.entries()) {
      if (pattern.length >= 3 && (upperRaw.includes(pattern) || stripped.includes(pattern))) {
        return canonical
      }
    }
  }

  return stripped
}

export function detectMonitoredBrands(
  text: string,
  targetBrands: readonly string[] = [],
  aliases?: Record<string, string[]>,
): string[] {
  if (!text || targetBrands.length === 0) return []
  const upperText = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, " ")
  if (!upperText) return []

  const patterns = buildBrandSearchPatterns(targetBrands, aliases)
  const detected: string[] = []

  // Longer patterns first so more specific names match reliably
  const sortedEntries = Array.from(patterns.entries()).sort((a, b) => b[0].length - a[0].length)
  for (const [pattern, canonical] of sortedEntries) {
    if (detected.includes(canonical)) continue
    if (upperText.includes(pattern)) {
      detected.push(canonical)
    }
  }

  return detected
}

export function getBrandBadgeClass(brandName: string): string {
  const key = cleanBrandToken(brandName || "GENERICA")
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  }
  return BRAND_BADGE_CLASSES[hash % BRAND_BADGE_CLASSES.length]
}

export function parseEmailList(raw: string | string[] | null | undefined): string[] {
  if (!raw) return []
  const items = Array.isArray(raw) ? raw : raw.split(/[,;\n/]+/)
  return Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)))
}

export function parseBrandList(raw: string | string[] | null | undefined): string[] {
  if (!raw) return []
  const items = Array.isArray(raw) ? raw : raw.split(/[,;\n]+/)
  return Array.from(new Set(items.map((item) => cleanBrandToken(item)).filter(Boolean))).sort()
}

export function profileToBankingInfo(profile: CompanyOperationalProfile | null): ProfileBankingInfo | null {
  if (!profile) return null

  const hasBankAccount = Boolean(profile.bankName && profile.bankAccountNumber)
  const hasDetraction = Boolean(profile.detractionAccount)
  const hasAddress = Boolean(profile.address)
  const hasContact = Boolean(profile.mobile || profile.phone || profile.contactEmails.length > 0)

  if (!hasBankAccount && !hasDetraction && !hasAddress && !hasContact) {
    return null
  }

  return {
    bankAccount: hasBankAccount
      ? {
          bank: profile.bankName!,
          accountNumber: profile.bankAccountNumber!,
          cci: profile.bankCci || "",
          type: profile.bankAccountType || "CORRIENTE",
        }
      : undefined,
    detractionAccount: hasDetraction
      ? {
          accountNumber: profile.detractionAccount!,
        }
      : undefined,
    fiscalAddress: profile.address || undefined,
    contactInfo: hasContact
      ? {
          mobile: profile.mobile || undefined,
          phone: profile.phone || undefined,
          email: profile.contactEmails.length > 0 ? profile.contactEmails : undefined,
        }
      : undefined,
  }
}

export function mergeCompanyOperationalProfile(
  company: {
    id: string
    code?: string | null
    name?: string | null
    ruc?: string | null
    address?: string | null
    description?: string | null
    color?: string | null
    logo_url?: string | null
    letterhead_url?: string | null
    default_depreciation_method?: string | null
  },
  settings?: Partial<CompanyExtendedSettings> | null,
): CompanyOperationalProfile {
  const normalizedCode = normalizeCompanyCode(company.code, company.name)
  const method =
    company.default_depreciation_method === "daily" || company.default_depreciation_method === "monthly"
      ? company.default_depreciation_method
      : "monthly"
  const accountType =
    settings?.bank_account_type === "CORRIENTE" || settings?.bank_account_type === "AHORROS"
      ? settings.bank_account_type
      : "CORRIENTE"

  return {
    id: company.id,
    code: normalizedCode,
    name: company.name?.trim() || "Empresa",
    ruc: company.ruc?.trim() || null,
    address: company.address?.trim() || null,
    description: company.description?.trim() || null,
    color: company.color?.trim() || "#1348C7",
    logo_url: company.logo_url?.trim() || null,
    letterhead_url: company.letterhead_url?.trim() || null,
    default_depreciation_method: method,
    fiscalCity: settings?.fiscal_city?.trim() || "Lima",
    phone: settings?.phone?.trim() || null,
    mobile: settings?.mobile?.trim() || null,
    contactEmails: parseEmailList(settings?.contact_emails),
    bankName: settings?.bank_name?.trim() || null,
    bankAccountType: settings?.bank_account_number ? accountType : settings?.bank_account_type || "CORRIENTE",
    bankAccountNumber: settings?.bank_account_number?.trim() || null,
    bankCci: settings?.bank_cci?.trim() || null,
    detractionAccount: settings?.detraction_account?.trim() || null,
    legalRepresentative: settings?.legal_representative?.trim() || null,
    legalRepresentativeDni: settings?.legal_representative_dni?.trim() || null,
    legalRepresentativeRole: settings?.legal_representative_role?.trim() || "Gerente General",
    signatureUrl: settings?.signature_url?.trim() || null,
    quotationPrefix: settings?.quotation_prefix?.trim() || null,
    salePrefix: settings?.sale_prefix?.trim() || null,
    warrantyPrefix: settings?.warranty_prefix?.trim() || null,
    presentationPrefix: settings?.presentation_prefix?.trim() || null,
    monitoredBrands: parseBrandList(settings?.monitored_brands),
    brandAliases:
      settings?.brand_aliases && typeof settings.brand_aliases === "object" && !Array.isArray(settings.brand_aliases)
        ? (settings.brand_aliases as Record<string, string[]>)
        : {},
    businessSector: settings?.business_sector?.trim() || null,
    presentationSummary: settings?.presentation_summary?.trim() || null,
    whatsappUrl: settings?.whatsapp_url?.trim() || null,
  }
}

export function generateTemporaryPassword(
  companyCode?: string | null,
  randomBytesFn?: (size: number) => Uint8Array,
): string {
  const prefix = normalizeCompanyCode(companyCode).slice(0, 4)
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
  const lower = "abcdefghijkmnopqrstuvwxyz"
  const digits = "23456789"
  const symbols = "!@#$"
  const all = upper + lower + digits + symbols

  const getBytes = (size: number): Uint8Array => {
    if (randomBytesFn) return randomBytesFn(size)
    const buf = new Uint8Array(size)
    if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
      globalThis.crypto.getRandomValues(buf)
      return buf
    }
    throw new Error("No se encontró un generador criptográfico seguro para crear la contraseña temporal.")
  }

  const bytes = getBytes(16)
  const required = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ]

  const extra: string[] = []
  for (let i = 4; i < 12; i++) {
    extra.push(all[bytes[i] % all.length])
  }

  // Deterministic Fisher-Yates shuffle with remaining bytes
  const combined = [...required, ...extra]
  for (let i = combined.length - 1; i > 0; i--) {
    const j = bytes[i % bytes.length] % (i + 1)
    const tmp = combined[i]
    combined[i] = combined[j]
    combined[j] = tmp
  }

  return `${prefix}-${combined.join("")}`
}
