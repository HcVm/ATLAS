"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import type { SupabaseClient } from "@supabase/supabase-js"

type Module = "sales" | "quotations"
type Scope = {
  module: Module
  companyId?: string | null
  userId?: string
  year: string
  own: boolean
}

type Result<Row, Stats> = { rows: Row[]; stats: Stats; total: number; page: number }

export async function loadCommercialPage<Row, Stats>(
  scope: Scope, search: string, page: number, signal: AbortSignal, voucher?: string,
) {
  const client: SupabaseClient = supabase
  const { data, error } = await client.rpc(`atlas_${scope.module}_page`, {
    p_company: scope.companyId,
    p_year: Number(scope.year),
    p_own: scope.own,
    p_search: search,
    p_page: page,
    ...(voucher ? { p_voucher: voucher } : {}),
  }).abortSignal(signal)
  if (error) return { data: null, error }
  if (!data?.stats || !Array.isArray(data.rows) || !Number.isInteger(data.total) || !Number.isInteger(data.page)) {
    return { data: null, error: new Error("Respuesta incompleta") }
  }
  return { data: data as Result<Row, Stats>, error: null }
}

export function useCommercialPage<Row, Stats>(
  { module, companyId, userId, year, own }: Scope,
  searchTerm: string,
) {
  const [search, setSearch] = useState("")
  const [revision, setRevision] = useState(0)
  const [cursor, setCursor] = useState({ filter: "", page: 1 })
  const [result, setResult] = useState<{ key: string; series: string; value: Result<Row, Stats> | null }>()
  const series = JSON.stringify([module, companyId, userId, year, own])
  const filter = JSON.stringify([series, search])
  const page = cursor.filter === filter ? cursor.page : 1
  const key = JSON.stringify([filter, page, revision])
  const value = result?.key === key ? result.value : undefined

  useEffect(() => {
    setCursor({ filter, page: 1 })
  }, [filter])

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchTerm.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchTerm])

  useEffect(() => {
    if (!companyId || !userId) return
    const controller = new AbortController()
    const scope = { module, companyId, userId, year, own }
    async function load() {
      try {
        const { data, error } = await loadCommercialPage<Row, Stats>(scope, search, page, controller.signal)
        if (controller.signal.aborted) return
        if (error) throw error
        setResult({ key, series, value: data })
      } catch (error) {
        if (controller.signal.aborted) return
        console.error("Error al cargar el listado", module, error)
        setResult({ key, series, value: null })
      }
    }
    void load()
    return () => controller.abort()
  }, [module, companyId, userId, year, own, key, page, search, series])

  return {
    rows: value?.rows ?? [],
    stats: result?.series === series ? result.value?.stats : undefined,
    failed: value === null,
    loading: value === undefined,
    refresh: () => setRevision(n => n + 1),
    pagination: {
      page: value?.page ?? 1,
      total: value?.total ?? 0,
      onChange: (next: number) => setCursor({ filter, page: next }),
    },
  }
}
