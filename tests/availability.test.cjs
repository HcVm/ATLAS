const test = require("node:test")
const assert = require("node:assert/strict")
const { spawnSync } = require("node:child_process")

test("Disponibilidad exige ambas páginas y rechaza redirecciones y respuestas vacías", async () => {
  const { checkAvailability } = await import("../tools/check-availability.mjs")
  const paths = []
  await checkAvailability(async (url, options) => {
    assert.equal(options.redirect, "manual")
    paths.push(new URL(url).pathname)
    return new Response(paths.length === 1 ? "Iniciar sesión" : "Términos y Condiciones")
  })
  assert.deepEqual(paths, ["/login", "/terms-and-conditions"])
  await assert.rejects(checkAvailability(async () => new Response(null, { status: 302 })), /HTTP 302/)
  await assert.rejects(checkAvailability(async () => new Response("")), /sin contenido/)
})

test("El simulacro de indisponibilidad termina con error y anota la ruta en Actions", () => {
  const result = spawnSync(process.execPath, ["tools/check-availability.mjs"], {
    env: { ...process.env, SIMULATE_FAILURE: "true" }, encoding: "utf8",
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /::error .*\/login HTTP 503/)
})
