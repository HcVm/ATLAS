import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { createClient } from "@supabase/supabase-js"

const EXPECTED_REF = "bvjzlwecejogzbsxwhhs"
const EXPECTED_URL = `https://${EXPECTED_REF}.supabase.co`
const PAGE_SIZE = 1000

function loadEnvIfPresent() {
  const envPath = path.resolve(".env.local")
  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath)
  }
}

function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex")
}

function extractPublicTables() {
  const typesPath = path.resolve("lib/database.types.ts")
  const text = readFileSync(typesPath, "utf8")
  const tablesSection = text.split("    Tables: {")[1]?.split("    Views: {")[0]
  if (!tablesSection) throw new Error("No se pudo extraer la sección Tables de lib/database.types.ts")
  return [...tablesSection.matchAll(/^      ([a-z0-9_]+): \{$/gm)].map((m) => m[1])
}

async function listBucketObjectsRecursive(storageBucket, prefix = "") {
  const files = []
  let offset = 0
  const limit = 1000
  while (true) {
    const { data, error } = await storageBucket.list(prefix, { limit, offset })
    if (error) throw new Error(`Error listando bucket '${prefix}': ${error.message}`)
    if (!data || data.length === 0) break
    for (const item of data) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name
      if (item.id === null) {
        files.push(...(await listBucketObjectsRecursive(storageBucket, fullPath)))
      } else {
        files.push({ path: fullPath, size: item.metadata?.size ?? null })
      }
    }
    if (data.length < limit) break
    offset += data.length
  }
  return files
}

function storagePath(root, bucket, object) {
  const segments = [bucket, ...object.split("/")]
  for (const part of segments) {
    assert(part && !/[\\:]/.test(part) && !/[. ]$/.test(part), "Ruta de Storage inválida")
  }
  return path.join(root, ...segments)
}

async function runBackup(outDir) {
  loadEnvIfPresent()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY")
  }
  assert.equal(url, EXPECTED_URL, "Respaldo restringido a ATLASedu")
  for (const key of [anonKey, serviceKey]) {
    if (key?.startsWith("eyJ")) {
      const ref = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).ref
      assert.equal(ref, EXPECTED_REF, `La clave JWT no pertenece a ${EXPECTED_REF}`)
    }
  }

  const startedAt = new Date().toISOString()
  const t0 = Date.now()
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  const tablesDir = path.join(outDir, "tables")
  const storageDir = path.join(outDir, "storage")
  mkdirSync(tablesDir, { recursive: true })
  mkdirSync(storageDir, { recursive: true })

  const tableNames = extractPublicTables()
  const tableManifest = {}
  let totalRows = 0

  for (const table of tableNames) {
    const rows = []
    let from = 0
    const order = {
      company_settings: ["company_id"],
      chat_user_presence: ["user_id"],
      document_number_sequences: ["company_id", "department_id", "year"],
      system_config: ["key"],
    }[table] ?? [table.endsWith("_count") ? "count" : "id"]
    while (true) {
      const query = admin.from(table).select("*", { count: "exact" })
      for (const column of order) query.order(column)
      const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1)
      if (error) throw new Error(`Error leyendo tabla '${table}': ${error.code} ${error.message}`)
      assert(Array.isArray(data) && Number.isInteger(count), "Página sin conteo")
      rows.push(...data)
      if (rows.length === count) break
      assert(data.length > 0 && rows.length < count, "Conteo de filas inconsistente")
      from += data.length
    }
    const payload = Buffer.from(JSON.stringify(rows), "utf8")
    writeFileSync(path.join(tablesDir, `${table}.json`), payload)
    tableManifest[table] = { rows: rows.length, bytes: payload.length, sha256: sha256Hex(payload) }
    totalRows += rows.length
  }

  const { data: buckets, error: bErr } = await admin.storage.listBuckets()
  if (bErr) throw new Error(`Error listando buckets: ${bErr.message}`)
  const bucketManifest = []
  let totalStorageObjects = 0

  for (const b of buckets || []) {
    const storageBucket = admin.storage.from(b.id)
    const entries = await listBucketObjectsRecursive(storageBucket)
    const objects = []
    for (const entry of entries) {
      const { data: blob, error: dlErr } = await storageBucket.download(entry.path)
      if (dlErr) throw new Error(`Error descargando '${b.id}/${entry.path}': ${dlErr.message}`)
      const bytes = Buffer.from(await blob.arrayBuffer())
      const dest = storagePath(storageDir, b.id, entry.path)
      mkdirSync(path.dirname(dest), { recursive: true })
      writeFileSync(dest, bytes)
      objects.push({ path: entry.path, bytes: bytes.length, sha256: sha256Hex(bytes) })
      totalStorageObjects++
    }
    bucketManifest.push({
      id: b.id,
      public: Boolean(b.public),
      fileSizeLimit: b.file_size_limit ?? null,
      allowedMimeTypes: b.allowed_mime_types ?? null,
      objects,
    })
  }

  const finishedAt = new Date().toISOString()
  const durationMs = Date.now() - t0
  const projectRef = new URL(url).hostname.split(".")[0]

  const storagePayload = JSON.stringify({ generatedAt: finishedAt, projectRef, buckets: bucketManifest }, null, 2)
  writeFileSync(path.join(outDir, "storage-manifest.json"), storagePayload, "utf8")

  const manifest = {
    startedAt,
    finishedAt,
    durationMs,
    projectRef,
    tableCount: tableNames.length,
    totalRows,
    bucketCount: bucketManifest.length,
    storageManifestSha256: sha256Hex(storagePayload),
    totalStorageObjects,
    tables: tableManifest,
    buckets: bucketManifest.map((b) => ({
      id: b.id,
      public: b.public,
      objectsCount: b.objects.length,
    })),
  }
  writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8")
  console.log(
    JSON.stringify({
      mode: "backup",
      outDir,
      durationMs,
      tableCount: manifest.tableCount,
      totalRows: manifest.totalRows,
      bucketCount: manifest.bucketCount,
      totalStorageObjects: manifest.totalStorageObjects,
    }),
  )
}

function runVerify(backupDir) {
  const t0 = Date.now()
  const manifest = JSON.parse(readFileSync(path.join(backupDir, "manifest.json"), "utf8"))
  const storagePayload = readFileSync(path.join(backupDir, "storage-manifest.json"), "utf8")
  if (manifest.storageManifestSha256) {
    assert.equal(sha256Hex(storagePayload), manifest.storageManifestSha256, "Manifiesto de Storage alterado")
  }
  const storageManifest = JSON.parse(storagePayload)
  for (const source of [manifest, storageManifest]) assert.equal(source.projectRef, EXPECTED_REF)
  assert.deepEqual(Object.keys(manifest.tables).sort(), extractPublicTables().sort(), "Inventario de tablas incompleto")
  assert.equal(storageManifest.buckets.length, manifest.bucketCount)
  assert.equal(new Set(storageManifest.buckets.map(b => b.id)).size, manifest.bucketCount)
  assert.deepEqual(storageManifest.buckets.map(b => ({
    id: b.id, public: b.public, objectsCount: b.objects.length,
  })), manifest.buckets, "Inventario de Storage inconsistente")

  let verifiedTables = 0
  let verifiedRows = 0
  for (const [table, meta] of Object.entries(manifest.tables)) {
    const filePath = path.join(backupDir, "tables", `${table}.json`)
    const bytes = readFileSync(filePath)
    const digest = sha256Hex(bytes)
    assert.equal(digest, meta.sha256, `Checksum inválido en tabla ${table}`)
    const rows = JSON.parse(bytes.toString("utf8"))
    assert.equal(rows.length, meta.rows, `Conteo inválido en tabla ${table}`)
    verifiedTables++
    verifiedRows += rows.length
  }

  let verifiedObjects = 0
  for (const bucket of storageManifest.buckets) {
    for (const obj of bucket.objects) {
      const filePath = storagePath(path.join(backupDir, "storage"), bucket.id, obj.path)
      const bytes = readFileSync(filePath)
      assert.equal(bytes.length, obj.bytes, `Tamaño inválido en ${bucket.id}/${obj.path}`)
      assert.equal(sha256Hex(bytes), obj.sha256, `Checksum inválido en ${bucket.id}/${obj.path}`)
      verifiedObjects++
    }
  }

  assert.equal(verifiedTables, manifest.tableCount, "Cantidad total de tablas no coincide")
  assert.equal(verifiedRows, manifest.totalRows, "Cantidad total de filas no coincide")
  assert.equal(verifiedObjects, manifest.totalStorageObjects, "Cantidad total de objetos no coincide")

  console.log(
    JSON.stringify({
      mode: "verify",
      backupDir,
      durationMs: Date.now() - t0,
      verifiedTables,
      verifiedRows,
      verifiedBuckets: storageManifest.buckets.length,
      verifiedObjects,
      discrepancies: 0,
    }),
  )
}

async function main() {
  const args = process.argv.slice(2)
  const verifyIdx = args.indexOf("--verify")
  if (verifyIdx >= 0) {
    const targetDir = args[verifyIdx + 1]
    if (!targetDir) throw new Error("Uso: node tools/atlas-backup.mjs --verify <directorio>")
    runVerify(path.resolve(targetDir))
    return
  }

  const outIdx = args.indexOf("--out")
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
  const outDir = path.resolve(outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : `backups/atlas-${timestamp}`)
  await runBackup(outDir)
  if (args.includes("--verified")) {
    runVerify(outDir)
    const bytes = readFileSync(path.join(outDir, "manifest.json"))
    const manifest = JSON.parse(bytes)
    assert.equal(manifest.tableCount, 84, "Revisar inventario de tablas de ATLASedu")
    assert.equal(manifest.bucketCount, 12, "Revisar inventario de buckets de ATLASedu")
    const receipt = {
      startedAt: manifest.startedAt,
      verifiedAt: new Date().toISOString(),
      manifestSha256: sha256Hex(bytes),
      tables: manifest.tableCount,
      rows: manifest.totalRows,
      buckets: manifest.bucketCount,
      objects: manifest.totalStorageObjects,
    }
    writeFileSync(path.join(outDir, "verified.json"), JSON.stringify(receipt, null, 2), { flag: "wx" })
  }
}

main().catch((err) => {
  console.error("ATLAS backup failed:", err.message)
  process.exit(1)
})
