const test = require("node:test")
const assert = require("node:assert/strict")
const { load } = require("./phase2-fixtures.cjs")
const parser = load("lib/open-data-processing.ts", {
  "@/lib/company-config": load("lib/company-config.ts"),
  "./spreadsheet": load("lib/spreadsheet.ts"),
})
const importer = load("lib/open-data-import.ts", {
  "@/lib/open-data-processing": parser,
  "@/lib/supabase-server": {},
  "@/lib/company-config-reads": { fetchMonitoredBrands: async () => ({ brands: [], aliases: {} }) },
})

test("Excel reconoce cabeceras variables, celdas vacías y separadores de moneda", () => {
  const { columns, index } = parser.findOpenDataHeader([[], [" Orden electronica ", , "RAZÓN SOCIAL PROVEEDOR"]])
  assert.equal(index, 1)
  assert.equal(columns.orden_electronica, 0)
  assert.equal(columns.razon_social_proveedor, 2)
  for (const value of ["S/ 1,234.50", "1.234,50", "1234,50", 1234.50]) {
    assert.equal(parser.parseNumericValue(value), 1234.5)
  }
})

test("La fila válida después de 25 errores se procesa y se informa el número de fila real", async () => {
  const fields = [...parser.REQUIRED_COLUMNS, "fecha_aceptacion"]
  const row = ["OC-1", "Entidad", "20000000001", "Proveedor", "20000000002"]
  const result = await parser.processDataChunk([
    ...Array.from({ length: 25 }, () => [...row, "31/02/2026"]), [...row, "20/12/2026"],
  ], Object.fromEntries(fields.map((name, i) => [name, i])), "Demo", "D", 0, [], undefined, 3)
  assert.equal(result.errors.length, 25)
  assert.match(result.errors[0], /Fila 3:/)
  assert.equal(result.processedData.length, 1)
})

test("Una orden multilínea conserva productos distintos y los reintentos no sobrescriben datos", async () => {
  const records = new Map()
  const db = { from: table => ({
    upsert(rows, options) {
      assert.equal(table, "open_data_entries")
      assert.equal(options.ignoreDuplicates, true)
      const data = rows.filter(row => !records.has(row.id))
      for (const row of data) records.set(row.id, row)
      return { select: async () => ({ data, error: null }) }
    },
  }) }
  const a = { orden_electronica: "OC-1", codigo_acuerdo_marco: "TEST", nro_parte: "Parte A" }
  const b = { ...a, nro_parte: "Parte B" }
  assert.equal((await importer.saveLines(db, [a, a, b])).insertedCount, 2)
  assert.equal((await importer.saveLines(db, [b, a])).insertedCount, 0)
  assert.equal(records.size, 2)
})

test("La API de lotes rechaza una petición sin sesión antes de leer el cuerpo", async () => {
  const { POST } = load("app/api/open-data/upload-chunk/route.ts", {
    "@/lib/open-data-import": { importSession: async () => null },
    "next/server": { NextResponse: Response },
  })
  const res = await POST({})
  assert.equal(res.status, 401)
})
