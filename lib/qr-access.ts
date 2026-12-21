import "server-only"
import { createHash } from "node:crypto"
import type { createServiceClient } from "@/lib/supabase-server"

export const productToken = /^[a-f0-9]{32}$/
export const quotationToken = /^[a-f0-9]{64}$/

export function qrJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    ...(status === 429 ? { "Retry-After": "60" } : {}),
  } })
}

export function qrError(status: number) {
  const message = status === 429 ? "Demasiadas consultas. Vuelve a intentarlo en un minuto."
    : status === 503 ? "Verificación temporalmente no disponible."
    : "No se pudo verificar el código."
  return qrJson({ error: message, message, isValid: false }, status)
}

// En Vercel solo se acepta la cabecera normalizada por la plataforma.
// Fuera de Vercel las consultas anónimas comparten una cuota conservadora.
export async function checkQuota(db: ReturnType<typeof createServiceClient>, request: Request,
  scope: "quotation" | "product" | "serial" | "issue", actorId?: string) {
  const origin = actorId || (process.env.VERCEL === "1" && request.headers.get("x-vercel-forwarded-for")) || "shared"
  const subject = createHash("sha256").update(scope + ":" + origin).digest("hex")
  const { data, error } = await db.rpc("atlas_take_qr_request", {
    p_subject: subject, p_limit: scope === "serial" ? 10 : 30,
  })
  if (error || data == null) return qrError(503)
  return data === true ? null : qrError(429)
}
