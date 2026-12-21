const { test } = require("node:test")
const assert = require("node:assert/strict")
const { load, client } = require("./phase2-fixtures.cjs")
const access = load("lib/qr-access.ts", { "server-only": {} })
const token = "a".repeat(64)
const productHash = "b".repeat(32)

test("Las cabeceras de producción limitan scripts, marcos y permisos y protegen el enlace QR", async () => {
  const saved = process.env
  try {
    process.env = { ...saved, NODE_ENV: "production", NEXT_PUBLIC_ATLAS_DEVELOPMENT: "true",
      NEXT_PUBLIC_SUPABASE_URL: "https://bvjzlwecejogzbsxwhhs.supabase.co" }
    const { default: config } = await import("../next.config.mjs?security-headers")
    const [all] = await config.headers()
    assert.equal(all.source, "/(.*)")
    const headers = Object.fromEntries(all.headers.map(({key,value}) => [key,value]))
    assert.equal(headers["X-Content-Type-Options"], "nosniff")
    assert.equal(headers["X-Frame-Options"], "DENY")
    assert.equal(headers["Referrer-Policy"], "no-referrer")
    assert.match(headers["Permissions-Policy"], /geolocation=\(self\)/)
    assert.match(headers["Strict-Transport-Security"], /max-age=31536000/)
    assert.match(headers["Content-Security-Policy"], /frame-ancestors 'none'/)
    assert.doesNotMatch(headers["Content-Security-Policy"], /unsafe-eval/)
  } finally {
    process.env = saved
  }
})
const request = (body = {}) => ({ headers: new Headers(), json: async () => body,
  nextUrl: new URL("https://demo.invalid") })

function route(name, query, quota = true, actor = null) {
  const db = client(query)
  db.rpc = async (_, args) => {
    assert.match(args.p_subject, /^[a-f0-9]{64}$/)
    return { data: quota }
  }
  return load("app/api/" + name + "/route.ts", {
    "@/lib/qr-access": access,
    "@/lib/supabase-server": { createServiceClient: () => db },
    "@/lib/server-auth": { getAuthenticatedActor: async () => actor, canAccessCompany: () => true },
  })
}

test("QR de cotización exige código completo, activo y vigente sin divulgar cliente ni identificadores", async () => {
  let calls = 0
  const { GET } = route("validate-quotation/[hash]", (table, params, all) => {
    calls++
    assert.equal(table, "quotation_validations")
    assert.deepEqual(all.filter(([k]) => k === "eq").map(([,args]) => args),
      [["validation_hash",token],["is_active",true]])
    assert.equal(params.gt[0], "expires_at")
    assert.doesNotMatch(params.select[0], /client|created_by|validation_hash|\*/)
    return { data: { quotation_number: "DEMO", client_name: "Privado", created_by: "Privado" } }
  })
  const invalid = await GET(request(), { params: { hash: "abc" } })
  assert.equal(invalid.status, 404)
  assert.equal(calls, 0)
  const result = await GET(request(), { params: { hash: token } })
  assert.equal(result.status, 200)
  assert.match(result.headers.get("Cache-Control"), /no-store/)
  assert.deepEqual(await result.json(), { success: true, validation: { quotationNumber: "DEMO" } })
  const missing = route("validate-quotation/[hash]", () => ({ data: null }))
  const expired = await missing.GET(request(), { params: { hash: token } })
  assert.equal(expired.status, 404)
  assert.deepEqual(await expired.json(), await invalid.json())
})

test("Las consultas públicas fallan de forma segura si la cuota se agota o no está disponible", async () => {
  for (const quota of [false, null]) {
    for (const name of ["validate-quotation/[hash]", "validate-serial", "validate-product"]) {
      const api = route(name, () => assert.fail("Consulta fuera de cuota"), quota)
      const result = api.GET ? await api.GET(request(), { params: { hash: token } })
        : await api.POST(request({ productHash, serial: "DEMO" }))
      assert.equal(result.status, quota === false ? 429 : 503)
      if (quota === false) assert.equal(result.headers.get("Retry-After"), "60")
    }
  }
})

test("Serie exige QR de producto y coincidencia por empresa, producto y serie", async () => {
  let company = "DM1"
  const { POST } = route("validate-serial", (table, _, calls) => {
    const filters = Object.fromEntries(calls.filter(([k]) => k === "eq").map(([,v]) => v))
    if (table === "products") {
      assert.deepEqual(filters, { qr_code_hash: productHash, is_active: true })
      return { data: { id: "P", company_id: "DM1", name: "Demo" } }
    }
    assert.deepEqual(filters, { product_id: "P", company_id: "DM1", serial_number: "TEST" })
    return { data: { product_lots: { status: "delivered", company_id: company, product_id: "P", delivery_date: "2026-01-01" } } }
  })
  assert.equal((await POST(request({ serial: "TEST" }))).status, 404)
  const valid = await POST(request({ productHash, serial: "TEST" }))
  assert.equal((await valid.json()).isDelivered, true)
  company = "DM2"
  assert.equal((await POST(request({ productHash, serial: "TEST" }))).status, 404)
})

test("La ficha QR descarta enlaces no seguros, stock, coste y referencias ajenas", async () => {
  const { POST } = route("validate-product", () => ({ data: {
    company_id: "DM1", cost_price: 10, current_stock: 4, code: "TEST", manual: "http://demo.invalid",
    image_url: "https://demo.invalid/demo.jpg", brands: { name: "Ajena", company_id: "DM2" },
  } }))
  const { product } = await (await POST(request({ productHash }))).json()
  assert.equal(product.manual, null)
  assert.equal(product.brands, null)
  assert.equal(product.image_url, "https://demo.invalid/demo.jpg")
  for (const field of ["company_id", "cost_price", "current_stock"]) assert.ok(!(field in product))
})

test("El emisor valida importes bajo RLS, ignora nombres enviados y emite códigos distintos", async () => {
  const saved = []
  const actor = { user: { id: "demo" }, client: client(() => ({ data: {
    quotation_date: "2026-12-21", company_name: "Empresa demo", company_ruc: "20", entity_name: "Cliente demo",
    entity_ruc: "10", quotation_items: [{ offer_total_with_tax: 3.2 }, { platform_total: 2.5 }],
  } })) }
  const { POST } = route("create-validation", (_, args) => { saved.push(args.insert[0]); return {} }, true, actor)
  const data = { quotationNumber: "C-1", companyRuc: "20", clientRuc: "10", clientName: "Otro", totalAmount: 5.7 }
  assert.equal((await POST(request({ ...data, totalAmount: 42 }))).status, 409)
  for (let i = 0; i < 2; i++) assert.equal((await POST(request(data))).status, 200)
  assert.equal(saved.length, 2)
  assert.equal(saved[0].client_name, "Cliente demo")
  assert.match(saved[0].validation_hash, /^[a-f0-9]{64}$/)
  assert.notEqual(saved[0].validation_hash, saved[1].validation_hash)
})
