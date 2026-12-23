const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")

test("La documentación técnica genera SVG con Mermaid en ambos temas", async () => {
  const { default: mermaid } = await import("mermaid")
  const source = readFileSync("app/(dashboard)/admin/technical-documentation/page.tsx", "utf8")
  const charts = [...source.matchAll(/mermaid:\s*`([^`]+)`/g)]
  assert.ok(charts.length >= 28)
  for (const theme of ["default", "dark"]) {
    mermaid.initialize({ startOnLoad: false, theme, securityLevel: "strict" })
    for (const [index, [, chart]] of charts.entries()) {
      const { svg } = await mermaid.render(`diagram-${theme}-${index}`, chart)
      assert.match(svg, /<svg\b/)
      assert.doesNotMatch(svg, /Syntax error|aria-roledescription="error"/i)
    }
  }
})
