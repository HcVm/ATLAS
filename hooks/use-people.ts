"use client"

import { useEffect, useState } from "react"
import type { SupabaseClient } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"

type Directory = "personnel" | "departments" | "users"
type Page<Row> = {
  rows: Row[]
  page: number
  total: number
  stats?: { total: number; active: number; onLeave: number; terminated: number }
}
type Summary = {
  activeEmployees: number
  days: { date: string; present: number; late: number }[]
  documents: { id: string; name: string; created_at: string; profiles: { full_name: string | null } }[]
}

function usePeopleRead<T>(name: "atlas_hr_summary" | `atlas_${Directory}_page`, actor: string | undefined, args: Record<string, unknown>) {
  const [revision, setRevision] = useState(0)
  const serialized = JSON.stringify(args)
  const key = JSON.stringify([actor, name, serialized])
  const [result, setResult] = useState<{ key: string; revision: number; data: T | null }>()
  useEffect(() => {
    if (!actor) return
    const controller = new AbortController()
    const client: SupabaseClient = supabase
    async function load() {
      try {
        const { data, error } = await client.rpc(name, JSON.parse(serialized)).abortSignal(controller.signal)
        if (error || !data) throw error ?? new Error("Sin acceso")
        if (!controller.signal.aborted) setResult({ key, revision, data })
      } catch {
        if (!controller.signal.aborted) setResult({ key, revision, data: null })
      }
    }
    void load()
    return () => controller.abort()
  }, [name, actor, serialized, key, revision])
  const current = result?.key === key ? result : undefined
  return {
    data: current?.data,
    loading: !!actor && (!current || current.revision !== revision),
    failed: current?.data === null,
    refresh: () => setRevision(n => n + 1),
  }
}

export function useHrSummary(actor?: string) {
  return usePeopleRead<Summary>("atlas_hr_summary", actor, {})
}

export function useDirectory<Row>(name: Directory, actor: string | undefined,
  company: string | null | undefined, term: string, status = "all") {
  const [search, setSearch] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term), 300)
    return () => clearTimeout(timer)
  }, [term])
  const scope = JSON.stringify([name, actor, company, search, status])
  const [cursor, setCursor] = useState({ scope, page: 1 })
  const page = cursor.scope === scope ? cursor.page : 1
  useEffect(() => setCursor({ scope, page: 1 }), [scope])
  const result = usePeopleRead<Page<Row>>(`atlas_${name}_page`, actor, {
    p_company: company ?? null, p_page: page, p_search: search,
    ...(name === "personnel" ? { p_status: status } : {}),
  })
  const { data } = result
  return {
    ...result, rows: data?.rows ?? [],
    pagination: {
      page: data?.page ?? 1, total: data?.total ?? 0,
      onChange: (next: number) => setCursor({ scope, page: next }),
    },
  }
}
