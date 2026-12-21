const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const ts = require("typescript")

function warranty({ missing = false, broken = false } = {}) {
  const pages = [], lookups = []
  const modules = {
    jspdf: { default: class { addImage() {} save() {} } },
    html2canvas: { default: async el => {
      pages.push(el.innerHTML)
      return { width: 794, height: 1123, toDataURL: () => "png" }
    } },
    "./company-config": { profileToBankingInfo: () => null },
    "./company-config-reads": { fetchCompanyOperationalProfile: async () => ({
      profile: { id: "seller", letterhead_url: "seller.png", signatureUrl: "private" },
    }) },
    "./letter-signature": { loadLetterSignature: async value => {
      assert.equal(value, "private")
      return "signature.png"
    } },
    "./supabase": { supabase: { from(table) {
      assert.equal(table, "brands")
      return {
        select() { return this },
        ilike(_, name) { lookups.push(name); return this },
        maybeSingle: async () => missing ? { error: {} } : {
          data: { company_id: "owner", companies: { name: "Otra Empresa" }, letterhead_url: "brand" + lookups.length + ".png" },
        },
      }
    } } },
  }
  const doc = {
    createElement: () => ({ style: {}, querySelectorAll: () => [{
      alt: "Membrete", decode: async () => { if (broken) throw new Error("no disponible") },
    }] }),
    body: { appendChild() {}, contains: () => true, removeChild() {} },
  }
  const exports = {}
  const source = readFileSync("lib/warranty-letter-generator.ts", "utf8")
  const code = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  new Function("exports", "require", "document", code)(exports, name => modules[name], doc)
  const generate = () => exports.generateWarrantyLetters({
    companyId: "seller", companyName: "Vendedora", clientName: "Cliente", warrantyMonths: 12,
    linkedWarrantyNumber: "ORIGINAL-1", letterNumber: "TEST",
    products: [" marca_1 ", "MARCA_1", "Marca%2"].map((brand, i) => ({ brand, description: "Equipo" + i, quantity: 1 })),
  })
  return { generate, pages, lookups }
}

test("Reventa agrupa marcas, escapa comodines y conserva la firma de la vendedora", async () => {
  const { generate, pages, lookups } = warranty()
  await generate()
  assert.deepEqual(lookups, ["MARCA\\_1", "MARCA\\%2"])
  assert.equal(pages.length, 2)
  for (const [index, html] of pages.entries()) {
    for (const text of ["Vendedora", "Otra Empresa", "ORIGINAL-1", "signature.png", "brand" + (index + 1) + ".png"]) {
      assert.ok(html.includes(text), text)
    }
    assert.ok(!html.includes("seller.png"))
  }
  assert.ok(pages[0].includes("EQUIPO0") && pages[0].includes("EQUIPO1") && !pages[0].includes("EQUIPO2"))
})

test("Un error de titularidad o de membrete impide emitir una garantía incorrecta", async () => {
  await assert.rejects(warranty({ missing: true }).generate(), /titular/)
  await assert.rejects(warranty({ broken: true }).generate(), /membrete/)
})
