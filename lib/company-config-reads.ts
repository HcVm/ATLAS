import {
  mergeCompanyOperationalProfile,
  parseBrandList,
  type CompanyExtendedSettings,
  type CompanyOperationalProfile,
} from "./company-config"

export interface CompanyCorePatch {
  name?: string
  code?: string
  ruc?: string | null
  address?: string | null
  description?: string | null
  color?: string | null
  logo_url?: string | null
  letterhead_url?: string | null
  default_depreciation_method?: "monthly" | "daily" | null
}

export type CompanyExtendedPatch = Partial<Omit<CompanyExtendedSettings, "company_id" | "updated_at">>

export function isMissingTableError(error: any): boolean {
  if (!error) return false
  const code = String(error.code || "")
  const message = String(error.message || "")
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    /could not find the table/i.test(message) ||
    /relation .* does not exist/i.test(message) ||
    /schema cache/i.test(message)
  )
}

export async function fetchCompanyOperationalProfile(
  client: any,
  lookup: { id?: string | null; code?: string | null },
): Promise<{
  profile: CompanyOperationalProfile | null
  extendedSettingsAvailable: boolean
}> {
  if (!client || (!lookup.id && !lookup.code)) {
    return { profile: null, extendedSettingsAvailable: true }
  }

  let companyQuery = client
    .from("companies")
    .select("id, code, name, ruc, address, description, color, logo_url, letterhead_url, default_depreciation_method")

  if (lookup.id) {
    companyQuery = companyQuery.eq("id", lookup.id)
  } else if (lookup.code) {
    companyQuery = companyQuery.ilike("code", lookup.code.trim())
  }

  const { data: company, error: companyError } = await companyQuery.maybeSingle()
  if (companyError || !company) {
    return { profile: null, extendedSettingsAvailable: true }
  }

  let settings: Partial<CompanyExtendedSettings> | null = null
  let extendedSettingsAvailable = true

  try {
    const { data: settingsRow, error: settingsError } = await client
      .from("company_settings")
      .select("*")
      .eq("company_id", company.id)
      .maybeSingle()

    if (settingsError) {
      if (isMissingTableError(settingsError)) {
        extendedSettingsAvailable = false
      } else {
        console.warn("No se pudieron leer ajustes extendidos de empresa:", settingsError.message)
      }
    } else if (settingsRow) {
      settings = settingsRow as Partial<CompanyExtendedSettings>
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      extendedSettingsAvailable = false
    } else {
      console.warn("Excepción al leer company_settings:", err)
    }
  }

  return {
    profile: mergeCompanyOperationalProfile(company, settings),
    extendedSettingsAvailable,
  }
}

export async function fetchMonitoredBrands(
  client: any,
  companyId?: string | null,
): Promise<{
  brands: string[]
  aliases: Record<string, string[]>
  extendedSettingsAvailable: boolean
}> {
  const brandSet = new Set<string>()
  const aliases: Record<string, string[]> = {}
  let extendedSettingsAvailable = true

  if (!client) {
    return { brands: [], aliases, extendedSettingsAvailable }
  }

  // 1. Marcas registradas en la tabla public.brands
  try {
    let brandsQuery = client.from("brands").select("name, company_id")
    if (companyId) {
      brandsQuery = brandsQuery.eq("company_id", companyId)
    }
    const { data: brandRows, error: brandsError } = await brandsQuery
    if (!brandsError && Array.isArray(brandRows)) {
      for (const row of brandRows) {
        for (const parsed of parseBrandList(row?.name)) {
          brandSet.add(parsed)
        }
      }
    }
  } catch (err) {
    console.warn("No se pudieron consultar marcas desde public.brands:", err)
  }

  // 2. Marcas monitoreadas explícitamente en public.company_settings (si la tabla existe)
  try {
    let settingsQuery = client.from("company_settings").select("company_id, monitored_brands, brand_aliases")
    if (companyId) {
      settingsQuery = settingsQuery.eq("company_id", companyId)
    }
    const { data: settingsRows, error: settingsError } = await settingsQuery
    if (settingsError) {
      if (isMissingTableError(settingsError)) {
        extendedSettingsAvailable = false
      } else {
        console.warn("No se pudieron consultar monitored_brands:", settingsError.message)
      }
    } else if (Array.isArray(settingsRows)) {
      for (const row of settingsRows) {
        for (const parsed of parseBrandList(row?.monitored_brands)) {
          brandSet.add(parsed)
        }
        if (row?.brand_aliases && typeof row.brand_aliases === "object" && !Array.isArray(row.brand_aliases)) {
          for (const [k, v] of Object.entries(row.brand_aliases as Record<string, unknown>)) {
            if (!Array.isArray(v)) continue
            const cleanKey = parseBrandList(k)[0]
            if (!cleanKey) continue
            const existing = aliases[cleanKey] || []
            const additions = v.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
            aliases[cleanKey] = Array.from(new Set([...existing, ...additions]))
          }
        }
      }
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      extendedSettingsAvailable = false
    } else {
      console.warn("Excepción al consultar monitored_brands:", err)
    }
  }

  return {
    brands: Array.from(brandSet).sort(),
    aliases,
    extendedSettingsAvailable,
  }
}

export async function saveCompanyOperationalProfile(
  client: any,
  companyId: string,
  corePatch: CompanyCorePatch,
  extendedPatch: CompanyExtendedPatch,
): Promise<{
  coreSaved: boolean
  extendedSaved: boolean
  migrationRequired: boolean
  error?: string
}> {
  if (!client || !companyId) {
    return { coreSaved: false, extendedSaved: false, migrationRequired: false, error: "Empresa inválida." }
  }

  const { error: coreError } = await client
    .from("companies")
    .update({
      ...corePatch,
      updated_at: new Date().toISOString(),
    })
    .eq("id", companyId)

  if (coreError) {
    return {
      coreSaved: false,
      extendedSaved: false,
      migrationRequired: false,
      error: coreError.message || "No se pudo guardar la información base de la empresa.",
    }
  }

  const { error: extError } = await client.from("company_settings").upsert(
    {
      company_id: companyId,
      ...extendedPatch,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "company_id" },
  )

  if (extError) {
    if (isMissingTableError(extError)) {
      return { coreSaved: true, extendedSaved: false, migrationRequired: true }
    }
    return {
      coreSaved: true,
      extendedSaved: false,
      migrationRequired: false,
      error: extError.message || "Datos base guardados, pero fallaron los ajustes extendidos.",
    }
  }

  return { coreSaved: true, extendedSaved: true, migrationRequired: false }
}
