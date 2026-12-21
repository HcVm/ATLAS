"use server"

import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

async function getAuthenticatedClient() {
  const cookieStore = await cookies()
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options)
        })
      },
    },
  })
}

export async function deleteInternalProduct(productId: string) {
  const supabase = await getAuthenticatedClient()

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, message: "No autenticado." }
    }

    const { data: productToDelete, error: fetchProductError } = await supabase
      .from("internal_products")
      .select("id, is_serialized")
      .eq("id", productId)
      .maybeSingle()

    if (fetchProductError) throw fetchProductError
    if (!productToDelete) {
      return { success: false, message: "Producto no encontrado o sin acceso." }
    }

    if (productToDelete.is_serialized) {
      const { error: deleteSerialsError } = await supabase
        .from("internal_product_serials")
        .delete()
        .eq("product_id", productId)

      if (deleteSerialsError) throw deleteSerialsError
    }

    const { error } = await supabase.from("internal_products").delete().eq("id", productId)

    if (error) throw error

    revalidatePath("/warehouse/internal/products")
    return { success: true, message: "Producto eliminado exitosamente." }
  } catch (error: any) {
    console.error("Error deleting product (Server Action):", error.message)
    return { success: false, message: error.message || "Error al eliminar el producto." }
  }
}
