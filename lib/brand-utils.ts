import {
  buildBrandSearchPatterns,
  getBrandBadgeClass,
  normalizeMonitoredBrand,
} from "./company-config"

export { buildBrandSearchPatterns, getBrandBadgeClass }

export function normalizeBrand(
  input: string,
  brands: readonly string[] = [],
  aliases?: Record<string, string[]>,
): string {
  return normalizeMonitoredBrand(input, brands, aliases)
}
