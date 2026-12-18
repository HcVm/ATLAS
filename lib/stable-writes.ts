import { supabase } from "@/lib/supabase"
import type { Database, Json } from "@/lib/database.types"
import type { SupabaseClient } from "@supabase/supabase-js"

// Contratos de la migración hasta regenerar los tipos de Supabase.
export type StableFunctions = {
  atlas_save_order: {
    Args: { p_kind: "sale" | "quotation"; p_company: string; p_header: Json; p_items: Json; p_id: string; p_edit: boolean; p_version: string | null }
    Returns: { id: string; number: string; replay: boolean }
  }
  atlas_move_delivery: {
    Args: { p_id: string; p_sale: string; p_previous: string; p_next: string }
    Returns: undefined
  }
  atlas_record_movement: {
    Args: { p_id: string; p_company: string; p_data: Json }
    Returns: { id: string }
  }
}
type AtlasDatabase = Database & { public: { Functions: StableFunctions } }

export const transactionClient = supabase as unknown as SupabaseClient<AtlasDatabase>

// Activar tras verificar las funciones en la base de destino. Nunca reintentar por otra vía tras un error.
export const atomicWrites = process.env.NEXT_PUBLIC_ATLAS_ATOMIC_WRITES === "true"

type OrderArgs = StableFunctions["atlas_save_order"]["Args"]

export async function saveOrder(args: OrderArgs) {
  const { data, error } = await transactionClient.rpc("atlas_save_order", args)
  if (error) throw error
  if (!data?.id) throw new Error("No se pudo confirmar el guardado")
  return data
}

export async function moveDelivery(id: string, saleId: string, previous: string, next: string, userId?: string) {
  if (!userId) throw new Error("Sesión no disponible")
  if (previous === next) return
  if (atomicWrites) {
    const { error } = await transactionClient.rpc("atlas_move_delivery", {
      p_id: id, p_sale: saleId, p_previous: previous, p_next: next,
    })
    if (error) throw error
    return
  }

  const now = new Date()
  const { error } = await supabase.from("deliveries").update({
    delivery_status: next,
    updated_at: now.toISOString(),
    actual_delivery_date: ["delivered", "signed_guide"].includes(next)
      ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(now)
      : undefined,
  }).eq("id", id).eq("sale_id", saleId).eq("delivery_status", previous).select("id").single()
  if (error) throw error

  const failures: string[] = []
  if (next === "signed_guide") {
    const existing = await supabase.from("collection_tracking").select("id").eq("delivery_id", id).maybeSingle()
    if (existing.error) failures.push("verificar la cobranza")
    else if (!existing.data) {
      const result = await supabase.from("collection_tracking").insert({
        delivery_id: id, sale_id: saleId, collection_status: "pendiente",
        days_in_current_status: 0, status_start_date: now.toISOString(), green_days: 10, yellow_days: 5,
      })
      if (result.error) failures.push("crear la cobranza")
    }
  }
  const history = await supabase.from("delivery_status_history").insert({
    delivery_id: id, previous_status: previous, new_status: next, changed_at: now.toISOString(), changed_by: userId,
  })
  if (history.error) failures.push("guardar el historial")
  if (failures.length) throw new Error("Entrega actualizada. Falta " + failures.join(" y "))
}
