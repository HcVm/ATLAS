"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import type { SupabaseClient } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"
import { collectWarehouseRows } from "@/lib/warehouse-pages"

type List = "atlas_products_page" | "atlas_movements_page"
type Summary = "atlas_warehouse_summary" | "atlas_dashboard_summary"
type Option = { id: string; name: string; color: string }
type Page<Row> = { stockCounts?: Record<"all" | "available" | "low" | "out", number>; rows: Row[]; total: number; page: number; brands?: Option[]; categories?: Option[] }

async function read<T>(name: List | Summary, args: Record<string, unknown>, signal: AbortSignal) {
  const client: SupabaseClient = supabase
  const { data, error } = await client.rpc(name, args).abortSignal(signal)
  if (error || !data) throw error ?? new Error("Sin datos para este ámbito")
  return data as T
}

function useRead<T>(name: List | Summary, userId: string | undefined, args: Record<string, unknown>) {
  const [revision, setRevision] = useState(0)
  const serialized = JSON.stringify(args)
  const key = JSON.stringify([userId, name, serialized])
  const [result, setResult] = useState<{ key: string; revision: number; data: T | null }>()
  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    read<T>(name, JSON.parse(serialized), controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key, revision, data })
    }).catch(error => {
      if (controller.signal.aborted) return
      console.error(name, error)
      setResult({ key, revision, data: null })
    })
    return () => controller.abort()
  }, [userId, name, key, revision, serialized])
  const current = result?.key === key ? result : undefined
  return {
    data: current?.data,
    loading: !!userId && !current,
    refreshing: !!current && current.revision !== revision,
    failed: current?.data === null,
    refresh: () => setRevision(n => n + 1),
  }
}

export function useSummary<T>(name: Summary, userId: string | undefined, company?: string | null) {
  return useRead<T>(name, userId, { p_company: company ?? null })
}

export function useWarehousePage<Row extends { id: string }>(
  name: List, userId: string | undefined, company: string | null | undefined,
  term: string, filters: Record<string, string | null>,
) {
  const [search, setSearch] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim()), 300)
    return () => clearTimeout(timer)
  }, [term])
  const scope = JSON.stringify([userId, company, name])
  const criteria = { ...filters, search }
  const key = JSON.stringify([scope, criteria])
  const [cursor, setCursor] = useState({ key, page: 1 })
  const page = cursor.key === key ? cursor.page : 1
  useEffect(() => setCursor({ key, page: 1 }), [key])
  const args = { p_company: company, p_filters: criteria, p_page: page, p_export: false }
  const result = useRead<Page<Row>>(name, company ? userId : undefined, args)
  const [options, setOptions] = useState<{ scope: string; brands: Option[]; categories: Option[] }>()
  useEffect(() => {
    if (result.data?.brands && result.data.categories) {
      setOptions({ scope, brands: result.data.brands, categories: result.data.categories })
    }
  }, [result.data, scope])

  const [exporting, setExporting] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [key])
  const canExport = !!result.data?.total && search === term.trim() && !exporting && !result.refreshing
  async function exportRows(save: (rows: Row[]) => Promise<void>) {
    if (!canExport || active.current) return
    const controller = new AbortController()
    active.current = controller
    setExporting(true)
    try {
      const rows = await collectWarehouseRows<Row>(p_page =>
        read<Page<Row>>(name, { ...args, p_page, p_export: true }, controller.signal))
      if (!controller.signal.aborted && rows.length) await save(rows)
    } catch (error) {
      if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : "No se pudo exportar el listado")
    } finally {
      active.current = null
      setExporting(false)
    }
  }
  return {
    ...result, rows: result.data?.rows ?? [], exportRows, exporting, canExport,
    brands: options?.scope === scope ? options.brands : [],
    categories: options?.scope === scope ? options.categories : [],
    pagination: {
      page: result.data?.page ?? 1, total: result.data?.total ?? 0,
      onChange: (next: number) => setCursor({ key, page: next }),
    },
  }
}
