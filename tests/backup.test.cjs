const test = require("node:test")
const assert = require("node:assert/strict")
const { spawnSync } = require("node:child_process")
const { mkdtempSync, readFileSync, writeFileSync, rmSync } = require("node:fs")
const { tmpdir } = require("node:os")
const { join } = require("node:path")

test("El respaldo rechaza inventarios sin company_settings o con buckets omitidos", t => {
  const dir = mkdtempSync(join(tmpdir(), "atlas-verify-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = readFileSync("lib/database.types.ts", "utf8").split("    Tables: {")[1].split("    Views: {")[0]
  const tables = Object.fromEntries([...source.matchAll(/^      (\w+): \{$/gm)].map(m => [m[1], {}]))
  assert.equal(Object.keys(tables).length, 84)
  assert.ok(tables.company_settings)
  const projectRef = "bvjzlwecejogzbsxwhhs"
  writeFileSync(join(dir, "storage-manifest.json"), JSON.stringify({ projectRef, buckets: [] }))
  const verify = () => {
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ projectRef, tables, bucketCount: 1 }))
    const result = spawnSync(process.execPath, ["tools/atlas-backup.mjs", "--verify", dir], { encoding: "utf8" })
    assert.equal(result.status, 1)
    return result.stderr
  }
  assert.match(verify(), /0 !== 1/)
  delete tables.company_settings
  assert.match(verify(), /Inventario de tablas incompleto/)
})
