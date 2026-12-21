"use server"

import { randomBytes } from "crypto"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { generateTemporaryPassword } from "@/lib/company-config"
import { revalidatePath } from "next/cache"

export async function resetUserPassword(userId: string, companyCode?: string) {
  try {
    const supabase = await createAuthenticatedServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: "No autenticado" }
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, company_id")
      .eq("id", user.id)
      .single()

    if (!profile || (profile.role !== "admin" && profile.role !== "support")) {
      return { success: false, error: "No tienes permisos para realizar esta acción. Solo Admin y Soporte." }
    }

    const { data: targetProfile, error: targetError } = await supabaseAdmin
      .from("profiles")
      .select("id, role, company_id")
      .eq("id", userId)
      .maybeSingle()

    if (targetError || !targetProfile) {
      return { success: false, error: "Usuario objetivo no encontrado." }
    }

    if (profile.role === "support") {
      if (targetProfile.role === "admin") {
        return { success: false, error: "Soporte no puede restablecer contraseñas de administradores." }
      }
      if (!profile.company_id || targetProfile.company_id !== profile.company_id) {
        return { success: false, error: "No puedes restablecer contraseñas de usuarios de otra empresa." }
      }
    }

    const newPassword = generateTemporaryPassword(companyCode || "ATLAS", (size) => new Uint8Array(randomBytes(size)))

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: newPassword,
    })

    if (updateError) {
      console.error("Error resetting password:", updateError)
      return { success: false, error: updateError.message }
    }

    revalidatePath("/users")
    return {
      success: true,
      temporaryPassword: newPassword,
      message: `Contraseña temporal generada: ${newPassword}`,
    }
  } catch (error: any) {
    console.error("Unexpected error in resetUserPassword:", error)
    return { success: false, error: error.message }
  }
}
