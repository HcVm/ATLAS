const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync, readdirSync, existsSync } = require("node:fs")
const path = require("node:path")

test("next.config.mjs exige lint y tipos al compilar y conserva la guarda de ATLASedu", () => {
  const config = readFileSync("next.config.mjs", "utf8")
  assert.match(config, /const\s+project\s*=\s*["']bvjzlwecejogzbsxwhhs["']/)
  assert.match(config, /eslint\s*:\s*\{\s*ignoreDuringBuilds\s*:\s*false\s*\}/)
  assert.match(config, /typescript\s*:\s*\{\s*ignoreBuildErrors\s*:\s*false\s*\}/)
  assert.doesNotMatch(config, /ignoreDuringBuilds\s*:\s*true/)
  assert.doesNotMatch(config, /ignoreBuildErrors\s*:\s*true/)
})

test("lib/database.types.ts está en UTF-8 sin BOM y exporta Database", () => {
  const raw = readFileSync("lib/database.types.ts")
  assert.ok(raw.length > 0, "lib/database.types.ts no debe estar vacío")
  assert.notEqual(raw[0], 0xff, "No debe tener BOM UTF-16LE")
  assert.notEqual(raw[0], 0xfe, "No debe tener BOM UTF-16BE")
  const hasUtf8Bom = raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf
  assert.equal(hasUtf8Bom, false, "No debe tener BOM UTF-8")
  const content = raw.toString("utf8")
  assert.ok(!content.includes("\u0000"), "No debe contener bytes nulos")
  assert.match(content, /export type Database/)
})

test(".eslintrc.json extiende next/core-web-vitals sin desactivar reglas corregidas", () => {
  const eslintConfig = JSON.parse(readFileSync(".eslintrc.json", "utf8"))
  const extendsList = Array.isArray(eslintConfig.extends)
    ? eslintConfig.extends
    : [eslintConfig.extends]
  assert.ok(extendsList.includes("next/core-web-vitals"))
  const rules = eslintConfig.rules || {}
  assert.notEqual(rules["react/no-unescaped-entities"], "off")
  assert.notEqual(rules["react/no-unescaped-entities"], 0)
  assert.notEqual(rules["react/display-name"], "off")
  assert.notEqual(rules["react/display-name"], 0)
})

test("package.json define lint, typecheck, test y gen:types en UTF-8 sin redirección shell", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"))
  const scripts = pkg.scripts || {}
  assert.equal(scripts.lint, "next lint")
  assert.equal(scripts.typecheck, "tsc --noEmit --incremental false")
  assert.equal(scripts.test, "node --test tests/*.test.cjs")
  assert.ok(scripts["gen:types"], "Debe definir gen:types")
  assert.match(scripts["gen:types"], /bvjzlwecejogzbsxwhhs/)
  assert.match(scripts["gen:types"], /utf8/)
  assert.ok(!scripts["gen:types"].includes(">"), "gen:types no debe usar redirección > de shell")
})

test(".github/workflows/ci.yml ejecuta los controles obligatorios con Node 24", () => {
  const workflowPath = path.join(".github", "workflows", "ci.yml")
  assert.ok(existsSync(workflowPath), "Debe existir .github/workflows/ci.yml")
  const yml = readFileSync(workflowPath, "utf8")
  assert.match(yml, /node-version:\s*["']?24["']?/)
  assert.match(yml, /npm ci --legacy-peer-deps/)
  assert.match(yml, /npm --prefix tests install --no-package-lock --ignore-scripts/)
  assert.match(yml, /npm audit --omit=dev --audit-level=moderate/)
  assert.match(yml, /npm run lint/)
  assert.match(yml, /npm run typecheck/)
  assert.match(yml, /npm test/)
  assert.match(yml, /npm run build/)
  assert.match(yml, /NEXT_PUBLIC_ATLAS_ATOMIC_WRITES:\s*["']?true["']?/)
  assert.match(yml, /NEXT_PUBLIC_SUPABASE_URL:\s*["']https:\/\/bvjzlwecejogzbsxwhhs\.supabase\.co["']/)
})

test("docs/MIGRACIONES_Y_RESTAURACION.md documenta todos los archivos SQL de database/", () => {
  const docPath = path.join("docs", "MIGRACIONES_Y_RESTAURACION.md")
  assert.ok(existsSync(docPath), "Debe existir docs/MIGRACIONES_Y_RESTAURACION.md")
  const doc = readFileSync(docPath, "utf8")
  const sqlFiles = readdirSync("database").filter((name) => name.endsWith(".sql"))
  assert.ok(sqlFiles.length >= 25, `Se esperaban >=25 archivos SQL, se encontraron ${sqlFiles.length}`)
  const missing = sqlFiles.filter((file) => !doc.includes(file))
  assert.deepEqual(missing, [], `Archivos SQL sin documentar: ${missing.join(", ")}`)
})

test("app/layout.tsx carga JetBrains_Mono y DM_Sans como fuentes variables compatibles con Google Fonts v24", () => {
  const layout = readFileSync("app/layout.tsx", "utf8")
  const dmBlock = layout.match(/DM_Sans\s*\(\{[\s\S]*?\}\)/)
  const jbBlock = layout.match(/JetBrains_Mono\s*\(\{[\s\S]*?\}\)/)
  assert.ok(dmBlock, "Debe configurar DM_Sans")
  assert.ok(jbBlock, "Debe configurar JetBrains_Mono")
  assert.doesNotMatch(jbBlock[0], /weight\s*:\s*\[/, "JetBrains_Mono no debe usar array weight discreto")
  assert.doesNotMatch(dmBlock[0], /weight\s*:\s*\[/, "DM_Sans no debe usar array weight discreto")
})
