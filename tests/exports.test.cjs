const test = require("node:test")
const assert = require("node:assert/strict")
const { load } = require("./phase2-fixtures.cjs")
const csv = load("lib/csv.ts")

test("CSV conserva columnas, comillas y saltos y trata fórmulas como texto", () => {
  const rows = csv.csvRecords([
    { código: 'a, "b"\nc', cantidad: -2 },
    { código: " =2+3", cantidad: 0, notas: "@texto" },
  ])
  assert.equal(csv.csvText(rows),
    '"código","cantidad","notas"\r\n"a, ""b""\nc",-2,\r\n"\' =2+3",0,"\'@texto"')
})

test("Ventas conserva números y la fecha de Lima cerca de medianoche", () => {
  const { formatSalesDataForExport } = load("lib/export-utils.ts", {
    "./csv": csv, "@/lib/supabase": {}, "./spreadsheet": {},
  })
  const [row] = formatSalesDataForExport([{
    sale_date: "2026-12-21T01:00:00Z", unit_price_with_tax: 0, total_sale: 10.25,
  }])
  assert.match(row.Fecha, /^20\/12\/2026$/)
  assert.equal(row["Precio Unitario"], 0)
  assert.equal(row.Total, 10.25)
})

test("La duración mostrada coincide con los minutos redondeados de la ruta", () => {
  const { formatDuration } = load("lib/google-maps-utils.ts")
  assert.equal(formatDuration(3599), "1h 0min")
  assert.equal(formatDuration(95), "2min")
})

test("El importe respeta el cero registrado y completa notas sin subtotal", () => {
  const { movementAmount } = load("lib/movement-amount.ts")
  const row = { movement_type: "entrada", entry_price: 10.25, quantity: 2, total_amount: null }
  assert.equal(movementAmount(row), 20.5)
  assert.equal(movementAmount({ ...row, total_amount: 0 }), 0)
  assert.equal(movementAmount({ ...row, entry_price: null }), null)
  assert.equal(movementAmount({ ...row, movement_type: "salida", exit_price: 5 }), 10)
})
