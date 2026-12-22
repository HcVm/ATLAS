import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/require-admin"

export async function POST() {
  const denied = await requireAdmin()
  if (denied) return denied
  return NextResponse.json({ error: "Usa /api/users con el departamento y la empresa correspondientes." }, { status: 410 })
}
