const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const ts = require("typescript")
const appRequire = require("node:module").createRequire(path.resolve("package.json"))
const React = appRequire("react")
const { renderToStaticMarkup } = appRequire("react-dom/server")

const root = "app/(dashboard)"
const read = file => fs.readFileSync(file, "utf8")

test("Centro de ayuda enlaza cada guía y cada paso publicado", () => {
  const links = [...read(root + "/documentation/page.tsx").matchAll(/href: "(\/documentation\/[^"]+)"/g)]
  const guides = fs.readdirSync(root + "/documentation", { recursive: true })
    .filter(file => file.endsWith("page.tsx") && file !== "page.tsx")
    .map(file => "/documentation/" + path.dirname(file).split(path.sep).join("/"))
  assert.deepEqual(links.map(link => link[1]).sort(), guides.sort())
  for (const guide of guides) {
    const Guide = load("@/" + root + guide + "/page").default
    const html = renderToStaticMarkup(React.createElement(Guide))
    const steps = [...html.matchAll(/href="#(paso-\d+)"/g)].map(match => match[1])
    assert.ok(steps.length > 0, guide)
    assert.equal(steps.length, html.match(/data-atlas-card=/g)?.length, guide)
    steps.forEach((step, i) => {
      assert.equal(step, "paso-" + (i + 1), guide)
      assert.equal(html.split('id="' + step + '"').length, 2, guide)
    })
  }
})

// Renderizar los accesos sin montar la búsqueda global ni conectar Supabase.
const cache = new Map()
function load(id) {
  if (id === "@/components/layout/global-command-palette") return { OPEN_COMMAND_PALETTE_EVENT: "test" }
  if (!id.startsWith("@/")) return appRequire(id)
  if (cache.has(id)) return cache.get(id)
  const file = id.slice(2)
  const source = read(file + (fs.existsSync(file + ".tsx") ? ".tsx" : ".ts"))
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX,
    },
  })
  const exports = {}
  new Function("exports", "require", outputText)(exports, load)
  cache.set(id, exports)
  return exports
}

const { RoleWorkspacePanel } = load("@/components/dashboard/role-workspace-panel")
for (const [role, departmentName, href] of [
  ["admin", "Administración", "/finance"],
  ["supervisor", "Dirección", "/requests/approvals"],
  ["user", "Ventas", "/quotations"],
  ["user", "Almacén", "/warehouse"],
  ["user", "Contabilidad", "/collections"],
  ["user", "Recursos Humanos", "/hr"],
  ["user", "General", "/tasks"],
]) {
  test("Panel de " + departmentName + " muestra accesos operativos", () => {
    const markup = renderToStaticMarkup(React.createElement(RoleWorkspacePanel, {
      role, departmentName, companyName: "Empresa de prueba",
    }))
    const links = [...markup.matchAll(/href="([^"]+)"/g)].map(match => match[1])
    assert.ok(links.includes(href), links.join(", "))
    assert.match(markup, /Empresa de prueba/)
    for (const link of links) assert.ok(fs.existsSync(root + link.split("?")[0] + "/page.tsx"), link)
  })
}
