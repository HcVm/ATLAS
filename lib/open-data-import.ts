import { createHash } from "node:crypto"
import type { createAuthenticatedServerClient } from "@/lib/supabase-server"
import { getAuthenticatedActor } from "@/lib/server-auth"
import { fetchMonitoredBrands } from "@/lib/company-config-reads"
import { COLUMN_MAPPING, detectTargetBrands, findOpenDataHeader, MAX_ROWS_PER_CHUNK, processDataChunk, IMPORT_COLUMNS, validateRow } from "@/lib/open-data-processing"
import type { Database } from "@/lib/database.types"

type Entry = Database["public"]["Tables"]["open_data_entries"]["Insert"]
type Client = Awaited<ReturnType<typeof createAuthenticatedServerClient>>

export async function importSession() {
  const actor = await getAuthenticatedActor()
  if (!actor?.isAdmin) {
    const message = actor ? "Solo un administrador puede importar datos" : "Inicia sesión para importar"
    return { denied: Response.json({ success: false, message, error: message }, { status: actor ? 403 : 401 }) }
  }
  return { db: actor.client }
}

// Identidad estable por línea del catálogo compartido, incluso al reintentar en otro lote.
export function lineId(entry: Entry) {
  const key = [entry.codigo_acuerdo_marco, entry.orden_electronica, entry.ruc_proveedor,
    entry.nro_entrega, entry.nro_parte, entry.descripcion_ficha_producto, entry.marca_ficha_producto,
    entry.direccion_entrega, entry.cantidad_entrega, entry.precio_unitario, entry.monto_total_entrega]
  const hex = createHash("sha256").update(JSON.stringify(key)).digest("hex")
  return [hex.slice(0,8), hex.slice(8,12), "8" + hex.slice(13,16), "a" + hex.slice(17,20), hex.slice(20,32)].join("-")
}

export async function saveLines(db: Client, entries: Entry[]) {
  const rows = new Map<string, Entry>()
  for (const entry of entries) {
    const id = lineId(entry)
    rows.set(id, { ...entry, id })
  }
  const { data, error } = await db.from("open_data_entries")
    .upsert([...rows.values()], { onConflict: "id", ignoreDuplicates: true }).select("id")
  if (error) throw error

  const alerts = new Map<string, Database["public"]["Tables"]["brand_alerts"]["Insert"]>()
  if (entries.some(row => row.marca_ficha_producto)) {
    const { brands, aliases } = await fetchMonitoredBrands(db)
    for (const row of rows.values()) {
      if (!row.marca_ficha_producto) continue
      for (const brand of detectTargetBrands(row.marca_ficha_producto, brands, aliases)) {
        alerts.set(JSON.stringify([row.orden_electronica, brand]), {
          orden_electronica: row.orden_electronica, acuerdo_marco: row.acuerdo_marco,
          brand_name: brand, status: "pending",
        })
      }
    }
  }
  let brandAlertsCount = 0
  if (alerts.size) {
    const result = await db.from("brand_alerts").upsert([...alerts.values()], {
      onConflict: "orden_electronica,brand_name", ignoreDuplicates: true, count: "exact",
    })
    if (result.error) throw result.error
    brandAlertsCount = result.count ?? 0
  }
  return { insertedCount: data.length, brandAlertsCount }
}

const allowed = new Set([...Object.keys(COLUMN_MAPPING), "codigo_acuerdo_marco"])
export function validEntry(row: Entry) {
  return row && typeof row === "object" && Object.keys(row).every(key => allowed.has(key))
    && IMPORT_COLUMNS.every(key => Object.prototype.hasOwnProperty.call(row, key))
    && !!row.codigo_acuerdo_marco && !!row.acuerdo_marco && typeof row.orden_electronica === "string"
    && !row.orden_electronica.endsWith("-0") && !validateRow(row, 0).length
}

export async function importSheet(db: Client, rows: unknown[][], agreement: string, progress?: (fraction: number) => void) {
  const { index, columns } = findOpenDataHeader(rows)
  if (IMPORT_COLUMNS.some(key => columns[key] == null) || rows.length <= index + 1) {
    throw new Error("Faltan datos o columnas obligatorias")
  }
  const code = agreement.split(" ")[0]
  const totalRows = rows.length - index - 1
  const stats = { totalRows, processedRows: 0, insertedRows: 0, filteredRows: 0,
    processedBrandAlerts: 0, chunksProcessed: 0, acuerdoMarco: code, errors: [] as string[] }
  for (let offset = 0; offset < totalRows; offset += MAX_ROWS_PER_CHUNK) {
    const start = index + 1 + offset
    const result = await processDataChunk(rows.slice(start, start + MAX_ROWS_PER_CHUNK), columns,
      agreement, code, stats.chunksProcessed++, [], undefined, index + 2)
    stats.errors.push(...result.errors.slice(0, 20 - stats.errors.length))
    stats.filteredRows += result.filteredCount
    stats.processedRows += result.processedData.length
    for (let i = 0; i < result.processedData.length; i += 500) {
      const saved = await saveLines(db, result.processedData.slice(i, i + 500))
      stats.insertedRows += saved.insertedCount
      stats.processedBrandAlerts += saved.brandAlertsCount
    }
    progress?.(Math.min(1, (offset + MAX_ROWS_PER_CHUNK) / totalRows))
  }
  return { success: stats.processedRows > 0, message: "Filas nuevas: " + stats.insertedRows, stats }
}
