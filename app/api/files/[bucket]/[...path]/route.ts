import { NextResponse } from "next/server"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"
import { supabaseAdmin } from "@/lib/supabase-admin"

const buckets = new Set([
  "candidates_cv", "chat-files", "documents", "document_attachments", "inventory-attachments",
  "payment-vouchers", "request-attachments", "support-attachments",
])

// Los documentos publicados se comparten por decisión explícita. Las firmas nunca se publican.
async function isPublished(bucket: string, key: string) {
  if (bucket !== "document_attachments" && !(bucket === "documents" && key.startsWith("documents/"))) return false
  const { data } = await supabaseAdmin.rpc("atlas_published_file" as never, { b: bucket, k: key } as never)
  return data === true
}

export async function GET(_request: Request, { params }: { params: Promise<{ bucket: string; path: string[] }> }) {
  const { bucket, path } = await params
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" }
  const denied = () => new NextResponse(null, { status: 404, headers })
  if (!buckets.has(bucket) || path.length !== 2 || path.some(part => !/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(part))) {
    return denied()
  }
  const key = path.join("/")
  const client = await createAuthenticatedServerClient()
  const { data: { user } } = await client.auth.getUser()
  // Storage evalúa las políticas con la sesión del lector en cada acceso.
  let signed = user ? (await client.storage.from(bucket).createSignedUrl(key, 60)).data : null
  if (!signed && await isPublished(bucket, key)) {
    signed = (await supabaseAdmin.storage.from(bucket).createSignedUrl(key, 60)).data
  }
  return signed ? NextResponse.redirect(signed.signedUrl, { status: 307, headers }) : denied()
}
