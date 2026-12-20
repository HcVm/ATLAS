const { test } = require("node:test")
const assert = require("node:assert/strict")
const { load, lists } = require("./phase2-fixtures.cjs")

function lots({ balance = 3, failStock = false } = {}) {
  const tables = {
    product_lots: [{ id: "l", product_id: "p", company_id: "c", status: "in_inventory", quantity: 2 }],
    products: [{ id: "p", company_id: "c", current_stock: balance }],
    product_serials: [1, 2].map(id => ({ id, lot_id: "l", product_id: "p", status: "sold", sale_id: "s", company_id: "c" })),
    inventory_movements: [],
    sale_items: [1, 2].map(() => ({ sale_id: "s", product_id: "p", quantity: 1 })),
  }
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: "warehouse" } } }) },
    from(name) {
      let rows = tables[name], op, fields
      function apply() {
        if (failStock && name === "products" && op === "update") return { error: new Error("conflict") }
        if (op === "update") rows.forEach(row => Object.assign(row, fields))
        if (op === "delete") tables[name] = tables[name].filter(row => !rows.includes(row))
        if (op === "insert") { tables[name].push(fields); rows = [fields] }
        return { data: structuredClone(rows), count: rows.length }
      }
      return {
        select() { return this }, order() { return this }, or() { return this },
        update(data) { op = "update"; fields = data; return this },
        insert(data) { op = "insert"; fields = data; return this },
        delete() { op = "delete"; return this },
        eq(k,v) { rows = rows.filter(row => row[k] === v); return this },
        in(k,values) { rows = rows.filter(row => values.includes(row[k])); return this },
        single() { const result = apply(); return { ...result, data: result.data?.[0] } },
        maybeSingle() { return this.single() },
        range() { return apply() },
        then(resolve) { resolve(apply()) },
      }
    },
  }
  return { tables, ...load("lib/lot-serial-generator.tsx", { "./supabase": { supabase: db }, "./list-reads": lists }) }
}

test("Asignación repetida y entrega duplicada no crean series ni descuentan stock adicional", async () => {
  const { tables, generateLotsForSale, updateLotStatus } = lots()
  await generateLotsForSale("s", "c", "warehouse")
  await updateLotStatus("l", "delivered")
  await updateLotStatus("l", "delivered")
  assert.equal(tables.products[0].current_stock, 1)
  assert.equal(tables.inventory_movements.length, 1)
  assert.equal(tables.inventory_movements[0].created_by, "warehouse")
  assert.deepEqual(tables.product_serials.map(s => s.status), ["delivered", "delivered"])
})

test("Stock insuficiente o conflicto al guardar deja el lote, sus series y el kardex sin cambios", async () => {
  for (const options of [{ balance: 1 }, { failStock: true }]) {
    const { tables, updateLotStatus } = lots(options)
    await assert.rejects(updateLotStatus("l", "delivered"), /stock/i)
    assert.equal(tables.product_lots[0].status, "in_inventory")
    assert.deepEqual(tables.product_serials.map(s => s.status), ["sold", "sold"])
    assert.equal(tables.inventory_movements.length, 0)
  }
})
