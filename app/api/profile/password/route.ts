import { createClient } from "@supabase/supabase-js"
import { type NextRequest, NextResponse } from "next/server"
import { checkPwnedPassword, LEAKED_PASSWORD_ERROR, passwordError } from "@/lib/password-policy"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"

export async function POST(request: NextRequest) {
  const client = await createAuthenticatedServerClient()
  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser()

  if (authError || !user || !user.email) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  let body: { currentPassword?: unknown; newPassword?: unknown } | null = null
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 })
  }

  const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : ""
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : ""

  if (!currentPassword || !newPassword) {
    return NextResponse.json({ error: "Todos los campos son obligatorios." }, { status: 400 })
  }

  if (currentPassword === newPassword) {
    return NextResponse.json({ error: "La nueva contraseña debe ser diferente a la actual." }, { status: 400 })
  }

  const problem = passwordError(newPassword)
  if (problem) {
    return NextResponse.json({ error: problem }, { status: 400 })
  }

  const pwned = await checkPwnedPassword(newPassword)
  if (pwned.leaked) {
    return NextResponse.json({ error: LEAKED_PASSWORD_ERROR }, { status: 400 })
  }

  const verifyClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const { error: verifyError } = await verifyClient.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })
  if (verifyError) {
    return NextResponse.json({ error: "La contraseña actual es incorrecta." }, { status: 400 })
  }

  const { error: updateError } = await client.auth.updateUser({
    password: newPassword,
  })
  if (updateError) {
    return NextResponse.json(
      { error: `No se pudo actualizar la contraseña: ${updateError.message}` },
      { status: 400 },
    )
  }

  return NextResponse.json({ success: true, leakedCheckVerified: pwned.checked })
}
