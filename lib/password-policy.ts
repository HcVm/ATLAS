export const PASSWORD_HINT = "Usa al menos 15 caracteres y como máximo 72 bytes en UTF-8."
export const LEAKED_PASSWORD_ERROR = "Esta contraseña aparece en filtraciones públicas conocidas. Elige otra."

export interface PwnedCheckResult {
  leaked: boolean
  count: number
  checked: boolean
}

// Se aplica al alta y al cambio, nunca al inicio de sesión con una clave anterior.
export function passwordError(value: string): string | null {
  if (value.length > 72 || Array.from(value).length < 15 || new TextEncoder().encode(value).length > 72) {
    return PASSWORD_HINT
  }
  const normalized = value.normalize("NFKC").toLowerCase().replace(/\s/gu, "")
  if (!normalized || /^(.{1,10})\1+$/u.test(normalized) ||
      /^(?:password|contraseña|qwerty|administrador|administrator|atlas)?1234567890?1234567890?$/.test(normalized) ||
      /^(?:password|contraseña|qwerty|administrador|administrator|atlas)1234567890?$/.test(normalized)) {
    return "Evita contraseñas comunes o secuencias repetidas."
  }
  return null
}

// Verificación k-anonimity gratuita (solo envía los primeros 5 hex del SHA-1, nunca la clave).
export async function checkPwnedPassword(
  value: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PwnedCheckResult> {
  try {
    const digest = await globalThis.crypto.subtle.digest("SHA-1", new TextEncoder().encode(value))
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
    const prefix = hash.slice(0, 5)
    const suffix = hash.slice(5)

    const res = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: {
        "Add-Padding": "true",
        "User-Agent": "ATLAS-Password-Policy/1.0",
      },
      signal: AbortSignal.timeout(4000),
    })

    if (!res.ok) {
      console.warn("HIBP range check returned non-OK status:", res.status)
      return { leaked: false, count: 0, checked: false }
    }

    const body = await res.text()
    for (const line of body.split(/\r?\n/)) {
      const [candidate, rawCount] = line.trim().split(":")
      if (candidate?.toUpperCase() === suffix) {
        const count = Number.parseInt(rawCount || "0", 10)
        if (Number.isFinite(count) && count > 0) {
          return { leaked: true, count, checked: true }
        }
      }
    }

    return { leaked: false, count: 0, checked: true }
  } catch {
    console.warn("HIBP check unavailable")
    return { leaked: false, count: 0, checked: false }
  }
}
