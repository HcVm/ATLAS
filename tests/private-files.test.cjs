const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const ts = require("typescript")

function endpoint({ user = null, authorized = false, published = false } = {}) {
  const ops = []
  function storage(actor, allowed) {
    return { from: bucket => ({ createSignedUrl: async (key, ttl) => {
      ops.push([actor, bucket, key, ttl])
      return { data: allowed ? { signedUrl: "https://example.org/file" } : null }
    } }) }
  }
  const modules = {
    "next/server": { NextResponse: class extends Response {
      static redirect(url, init) { return new Response(null, { ...init, headers: { ...init.headers, Location: url } }) }
    } },
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => ({
      auth: { getUser: async () => ({ data: { user } }) }, storage: storage("session", authorized)
    }) },
    "@/lib/supabase-admin": { supabaseAdmin: {
      rpc: async (fn, args) => { ops.push([fn, args]); return { data: published } },
      storage: storage("server", true)
    } }
  }
  const code = ts.transpileModule(readFileSync("app/api/files/[bucket]/[...path]/route.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const exports = {}
  new Function("exports", "require", code)(exports, name => modules[name])
  return { ops, get: (bucket, ...path) => exports.GET(null, { params: Promise.resolve({ bucket, path }) }) }
}

test("Archivos privados sin sesión y rutas inválidas se rechazan antes de firmar", async () => {
  const { get, ops } = endpoint({ published: true })
  for (const bucket of ["chat-files","candidates_cv","inventory-attachments","request-attachments",
    "support-attachments","payment-vouchers","hr-documents","avatars"]) {
    assert.equal((await get(bucket, "grupo", "archivo.pdf")).status, 404)
  }
  for (const path of [["firmas","firma.png"], ["documents",".."], ["documents","a/b"], ["documents","x","y"]]) {
    assert.equal((await get("documents", ...path)).status, 404)
  }
  assert.deepEqual(ops, [])
})

test("El lector autorizado obtiene una redirección privada y temporal", async () => {
  const { get, ops } = endpoint({ user: {}, authorized: true })
  const result = await get("chat-files", "grupo", "foto.jpg")
  assert.equal(result.status, 307)
  assert.match(result.headers.get("Cache-Control"), /no-store/)
  assert.deepEqual(ops, [["session", "chat-files", "grupo/foto.jpg", 60]])
})

test("Un rechazo de Storage no concede acceso de servidor a una solicitud", async () => {
  const { get, ops } = endpoint({ user: {}, published: true })
  assert.equal((await get("request-attachments","u","demo.pdf")).status,404)
  assert.deepEqual(ops, [["session","request-attachments","u/demo.pdf",60]])
})

test("Solo los documentos publicados con la ruta exacta se firman sin sesión", async () => {
  for (const published of [true, false]) {
    const { get, ops } = endpoint({ published })
    assert.equal((await get("documents","documents","demo.pdf")).status, published ? 307 : 404)
    assert.deepEqual(ops[0], ["atlas_published_file",{ b:"documents", k:"documents/demo.pdf" }])
    assert.equal(ops.length, published ? 2 : 1)
  }
})
