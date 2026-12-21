"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import type { Database } from "@/lib/database.types"

const columns = {
  email: "notifications_email",
  push: "notifications_push",
  documents: "notifications_document_updates",
  movements: "notifications_movements",
  sales: "notifications_sales",
} as const

const fields = "notifications_email,notifications_push,notifications_document_updates,notifications_movements,notifications_sales"
type Key = keyof typeof columns
type Preferences = Pick<Database["public"]["Tables"]["user_settings"]["Row"], typeof columns[Key]>

function switches(row?: Preferences | null) {
  return {
    email: row?.notifications_email ?? true,
    push: row?.notifications_push ?? false,
    documents: row?.notifications_document_updates ?? true,
    movements: row?.notifications_movements ?? true,
    sales: row?.notifications_sales ?? false,
  }
}

export function useNotificationSettings(userId?: string) {
  const [owner, setOwner] = useState<string>()
  const [notifications, setNotifications] = useState(switches())
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const generation = useRef(0)
  const pending = useRef(false)

  useEffect(() => {
    const current = ++generation.current
    pending.current = false
    setSaving(false)
    setOwner(undefined)
    setLoadFailed(false)
    async function load() {
      if (!userId) return
      try {
        const { data, error } = await supabase.from("user_settings").select(fields)
          .eq("user_id", userId).maybeSingle()
        if (error) throw error
        if (current !== generation.current) return
        setNotifications(switches(data))
        setOwner(userId)
      } catch {
        if (current === generation.current) setLoadFailed(true)
      }
    }
    void load()
    return () => { generation.current++ }
  }, [userId, attempt])

  const ready = !!userId && owner === userId
  async function handleNotificationChange(key: Key, value: boolean) {
    if (!userId || !ready || pending.current) return
    const current = generation.current
    pending.current = true
    setSaving(true)
    try {
      // Cambiar solo una columna conserva los ajustes de otras sesiones.
      const { data, error } = await supabase.from("user_settings")
        .upsert({ user_id: userId, [columns[key]]: value }, { onConflict: "user_id" })
        .select(fields).single()
      if (current !== generation.current) return
      if (error || !data || data[columns[key]] !== value) throw new Error("Cambio sin confirmar")
      setNotifications(switches(data))
      toast.success("Preferencias de notificación guardadas")
    } catch {
      if (current === generation.current) toast.error("No se pudo guardar el cambio. Vuelve a intentarlo.")
    } finally {
      if (current === generation.current) {
        pending.current = false
        setSaving(false)
      }
    }
  }

  return {
    notifications: ready ? notifications : switches(),
    handleNotificationChange, disabled: !ready || saving, loadFailed,
    retry: () => setAttempt(value => value + 1),
  }
}
