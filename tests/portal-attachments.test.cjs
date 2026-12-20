const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const ts = require("typescript")

function moduleWithClient(path, client) {
  const code = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const output = {}
  new Function("exports", "require", code)(output, name => name === "zod" ? require("zod") :
    { supabaseAdmin: client, supabase: client })
  return output
}

const id = "01234567-1234-4234-8234-123456789abc"
function application(content = "%PDF-1.4") {
  const form = new FormData()
  for (const [k, v] of Object.entries({
    first_name: "Prueba", last_name: "Demo", email: "demo@example.com", phone: "000000000",
    linkedin_url: "", salary_expectation: "1000", cover_letter: "",
  })) form.set(k, v)
  form.set("cv", new File([content], "prueba.pdf", { type: "application/pdf" }))
  return form
}

function portal(statuses) {
  const uploaded = new Set()
  const client = {
    from(table) {
      assert.equal(table, "job_postings")
      return {
        select() { return this },
        eq(field, value) {
          assert.equal(value, field === "id" ? id : "published")
          return this
        },
        maybeSingle: async () => ({ data: statuses.shift() ? { id } : null }),
      }
    },
    storage: { from(bucket) {
      assert.equal(bucket, "candidates_cv")
      return {
        upload: async key => { uploaded.add(key); return {} },
        remove: async keys => { for (const key of keys) uploaded.delete(key) },
      }
    } },
  }
  return { uploaded, ...moduleWithClient("app/actions/upload-cv.ts", client) }
}

test("Una vacante cerrada rechaza la postulación antes de almacenar el CV", async () => {
  const api = portal([false])
  assert.match((await api.submitApplication(id, application())).error, /vacante/)
  assert.equal(api.uploaded.size, 0)
})

test("Cerrar la vacante durante la subida retira el CV y evita crear un candidato", async () => {
  const api = portal([true, false])
  assert.ok((await api.submitApplication(id, application())).error)
  assert.equal(api.uploaded.size, 0)
})

test("Rechaza archivos renombrados y enlaces inseguros antes de consultar la vacante", async () => {
  const api = portal([])
  assert.match((await api.submitApplication(id, application("texto"))).error, /formatos/)
  const form = application()
  form.set("linkedin_url", "javascript:void(0)")
  assert.match((await api.submitApplication(id, form)).error, /LinkedIn/)
})

test("Una firma no configurada es opcional, una firma privada inaccesible bloquea el PDF", async () => {
  const paths = []
  const { loadLetterSignature } = moduleWithClient("lib/letter-signature.ts", {
    storage: { from: bucket => ({ download: async path => { paths.push([bucket, path]); return { error: true } } }) },
  })
  assert.equal(await loadLetterSignature(null), null)
  await assert.rejects(loadLetterSignature("/api/files/documents/firmas/demo.png"), /firma configurada/)
  await assert.rejects(loadLetterSignature("/api/files/documents/firmas/otra/ruta"), /firma configurada/)
  assert.deepEqual(paths, [["documents", "firmas/demo.png"]])
})
