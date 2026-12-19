const test = require("node:test")
const assert = require("node:assert/strict")
const React = require("react")
const { act, create } = require("react-test-renderer")
const { readFileSync } = require("node:fs")
const ts = require("typescript")

function load(file, deps = {}) {
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const exports = {}
  const modules = { react: React, "react/jsx-runtime": require("react/jsx-runtime"), ...deps }
  new Function("exports", "require", code)(exports, name => modules[name])
  return exports
}

const lists = load("lib/list-reads.ts")
const { readRows, groupByKey, countBy } = lists

test("Rangos inclusivos sin cortes ni duplicados en los límites de página", async () => {
  for (const n of [0, 1, 499, 500, 501, 1000, 1203]) {
    const rows = Array.from({ length: n }, (_, id) => ({ id }))
    const calls = []
    const result = await readRows(async (from, to) => {
      calls.push([from, to])
      return { data: rows.slice(from, to + 1), error: null }
    })
    assert.deepEqual(result, rows)
    assert.equal(calls.length, Math.floor(n / 500) + 1)
  }
})

test("Una segunda página fallida nunca se presenta como un resultado completo", async () => {
  await assert.rejects(readRows(async from => from
    ? { error: new Error("interrumpido"), data: null }
    : { data: Array(500).fill(1), error: null }), /interrumpido/)
  await assert.rejects(readRows(async () => ({ data: null, error: null })), /incompleta/)
})

test("Índices de calendario, etapas y departamentos mantienen las filas en orden", () => {
  const rows = Array.from({ length: 1500 }, (_, id) => ({
    id, day: id % 31, department: id % 7 || null, stage: ["applied", "hired", "other"][id % 3],
  }))
  for (const field of ["day", "department", "stage"]) {
    const groups = groupByKey(rows, r => r[field])
    const counts = countBy(rows, r => r[field])
    for (const [key, values] of groups) {
      assert.deepEqual(values, rows.filter(row => row[field] === key))
      assert.equal(counts.get(key), values.length)
    }
  }
})

test("Mostrar más conserva el orden y un filtro nuevo reinicia el límite", () => {
  const { ProgressiveList } = load("components/progressive-list.tsx", { "@/components/ui/button": { Button: "button" } })
  const rows = Array.from({ length: 54 }, (_, i) => i)
  const render = (key, rows) => React.createElement(ProgressiveList, { key, rows }, n => React.createElement("li", { key: n }, n))
  let root
  act(() => { root = create(render("all", rows)) })
  const ids = () => root.root.findAllByType("li").map(li => Number(li.children[0]))
  assert.deepEqual(ids(), rows.slice(0, 24))
  act(() => root.root.findByType("button").props.onClick())
  assert.deepEqual(ids(), rows.slice(0, 48))
  act(() => root.root.findByType("button").props.onClick())
  assert.deepEqual(ids(), rows)
  assert.equal(root.root.findAllByType("button").length, 0)
  act(() => root.update(render("filtered", rows.slice(7))))
  assert.deepEqual(ids(), rows.slice(7, 31))
  act(() => root.unmount())
})

test("Cambiar de consulta cancela solo su lectura previa y desmontar cancela las activas", () => {
  const { useLatestRead } = load("lib/use-latest-read.ts")
  let begin, other, root
  function Probe() {
    begin = useLatestRead()
    other = useLatestRead()
    return null
  }
  act(() => { root = create(React.createElement(Probe)) })
  const first = begin(), independent = other(), second = begin()
  assert.equal(first.aborted, true)
  assert.equal(second.aborted, false)
  assert.equal(independent.aborted, false)
  act(() => root.unmount())
  assert.equal(second.aborted, true)
  assert.equal(independent.aborted, true)
})

function exportReader(fail) {
  const columns = { documents: "created_by", document_movements: "moved_by", sales: "created_by",
    quotations: "created_by", support_tickets: "created_by", notifications: "user_id", profiles: "id" }
  const supabase = {
    from(table) {
      return {
        select() { return this },
        eq(field, value) {
          assert.equal(field, columns[table])
          assert.equal(value, "demo")
          return this
        },
        order(key) { assert.equal(key, "id"); return this },
        single() { return { data: { id: "demo" }, error: null } },
        range(from, to) {
          if (fail && table === "document_movements" && from) return { error: new Error("movimientos") }
          const size = table === "document_movements" ? 1001 : 1
          return { data: Array.from({ length: Math.min(size, to + 1) - from }, (_, i) => ({ id: i + from })) }
        }
      }
    },
  }
  return load("lib/personal-export.ts", { "@/lib/supabase": { supabase }, "@/lib/list-reads": lists }).readPersonalExport
}

test("Exportación personal conserva las siete claves y usa moved_by para movimientos", async () => {
  const data = await exportReader(false)("demo")
  assert.deepEqual(Object.keys(data), ["profile", "documents", "movements", "sales", "quotations", "support_tickets", "notifications"])
  assert.equal(data.movements.length, 1001)
  assert.equal(data.movements.at(-1).id, 1000)
})

test("No descargar una exportación parcial si falla un bloque", async () => {
  await assert.rejects(exportReader(true)("demo"), /movimientos/)
})

test("Equipos conserva categorías, empresa, ubicación y orden con 161 productos y más de mil series", async () => {
  const products = Array.from({ length: 162 }, (_, i) => ({
    id: String(i), name: "Equipo " + i, code: String(i),
    internal_product_categories: { name: i === 161 ? "Limpieza" : "Cómputo" },
  }))
  const database = {
    departments: [{ id: "d", name: "Ventas" }],
    internal_products: products.map(p => ({ ...p, is_serialized: true, is_active: true })),
    internal_product_serials: products.flatMap(product => Array.from({ length: 8 }, (_, i) => ({
      product_id: product.id, id: product.id + "-" + i, status: i % 2 ? "out_of_stock" : "in_stock",
      current_location: ["d", null, "Depósito"][i % 3],
    }))),
  }
  database.internal_product_serials.push({ product_id: "1", status: "archived" })
  const batches = []
  const signal = new AbortController().signal
  const supabase = {
    from(table) {
      let rows = database[table]
      let scoped = false
      return {
        select() { return this },
        order() { return this },
        eq(column, value) {
          if (column === "company_id") scoped = value === "demo"
          else rows = rows.filter(row => row[column] === value)
          return this
        },
        in(column, values) {
          if (column === "product_id") batches.push(values.length)
          rows = rows.filter(row => values.includes(row[column]))
          return this
        },
        range(start, end) { rows = rows.slice(start, end + 1); return this },
        abortSignal(input) {
          assert.equal(input, signal)
          assert.equal(scoped, true)
          return { data: rows }
        },
      }
    },
  }
  const { readEquipment } = load("lib/department-equipment.ts", {
    "@/lib/supabase": { supabase }, "@/lib/list-reads": lists,
  })
  const { equipment } = await readEquipment("demo", signal)
  assert.deepEqual(batches, [80, 80, 80, 80, 1])
  assert.equal(equipment.length, 1288)
  assert.deepEqual(equipment.slice(0, 3).map(item => item.departmentName), ["Ventas", "Sin asignar", "Depósito"])
  assert.equal(equipment.at(-1).id, "160-7")
  assert.equal(new Set(equipment.map(row => row.id)).size, equipment.length)
})
