export const PASSWORD_HINT = "Usa al menos 15 caracteres y como máximo 72 bytes en UTF-8."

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
