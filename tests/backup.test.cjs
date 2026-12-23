const test = require("node:test")
const assert = require("node:assert/strict")
const { spawnSync } = require("node:child_process")
const { mkdtempSync, readFileSync, writeFileSync, rmSync } = require("node:fs")
const { tmpdir } = require("node:os")
const { join } = require("node:path")
const { createHash } = require("node:crypto")
const { mkdirSync } = require("node:fs")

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

test("La verificación detecta objetos dañados y cambios de permisos de un bucket", t => {
  const dir = mkdtempSync(join(tmpdir(), "atlas-storage-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const hash = data => createHash("sha256").update(data).digest("hex")
  const projectRef = "bvjzlwecejogzbsxwhhs"
  const types = readFileSync("lib/database.types.ts", "utf8").split("    Tables: {")[1].split("    Views: {")[0]
  const tables = {}
  mkdirSync(join(dir, "tables"))
  for (const [, name] of types.matchAll(/^      (\w+): \{$/gm)) {
    writeFileSync(join(dir, "tables", name + ".json"), "[]")
    tables[name] = { rows: 0, sha256: hash("[]") }
  }
  const id = "delivery-attachments"
  mkdirSync(join(dir, "storage", id), { recursive: true })
  const file = join(dir, "storage", id, "demo.txt")
  writeFileSync(file, "demo")
  const storage = JSON.stringify({ projectRef, buckets: [{ id, public: false,
    objects: [{ path: "demo.txt", bytes: 4, sha256: hash("demo") }] }] })
  writeFileSync(join(dir, "storage-manifest.json"), storage)
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({
    projectRef, tables, tableCount: 84, totalRows: 0, bucketCount: 1, totalStorageObjects: 1,
    storageManifestSha256: hash(storage), buckets: [{ id, public: false, objectsCount: 1 }],
  }))
  const verify = () => spawnSync(process.execPath, ["tools/atlas-backup.mjs", "--verify", dir], { encoding: "utf8" })
  assert.equal(verify().status, 0)
  writeFileSync(file, "otro")
  assert.match(verify().stderr, /Checksum inválido/)
  writeFileSync(join(dir, "storage-manifest.json"), storage.replace("false", "true"))
  assert.match(verify().stderr, /Manifiesto de Storage alterado/)
})
