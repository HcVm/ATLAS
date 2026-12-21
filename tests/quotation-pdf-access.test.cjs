const { test } = require("node:test")
const assert = require("node:assert/strict")
const { load, client } = require("./phase2-fixtures.cjs")

test("PDF privado requiere sesión, cotización visible y número coincidente antes de abrir Chromium", async t => {
  const db = client((table, calls) => {
    assert.equal(table, "quotations")
    assert.equal(calls.eq[0], "id")
    return { data: calls.eq[1] === "own" ? { id: "own", quotation_number: "Q1" } : null }
  })
  let launches = 0, closed = 0, scripts, intercept
  const page = {
    setJavaScriptEnabled(value) { scripts = value },
    setRequestInterception() {},
    on(event, fn) { if (event === "request") intercept = fn },
    setContent() {}, waitForNetworkIdle() {}, pdf() { return new Uint8Array([1]) },
  }
  const previous = process.env.NEXT_PUBLIC_SUPABASE_URL
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.invalid"
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previous
  })
  const { POST } = load("app/api/generate-quotation-pdf/route.ts", {
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => db },
    "@/lib/pdf-generator-private": { generatePrivateQuotationHTML: () => "<p>Demo</p>" },
    "@sparticuz/chromium": { default: { executablePath: async () => "demo" } },
    "puppeteer-core": { default: { launch: async () => {
      launches++
      return { newPage: async () => page, close: async () => { closed++ } }
    } } },
  })
  const send = (quotationId, quotationNumber) => POST({
    json: async () => ({ type: "private", quotationId, pdfData: { quotationNumber } }),
  })
  assert.equal((await send("other", "Q1")).status, 403)
  assert.equal((await send("own", "Q2")).status, 403)
  assert.equal(launches, 0)
  assert.equal((await send("own", "Q1")).status, 200)
  assert.equal(closed, 1)
  assert.equal(scripts, false)
  const decision = url => {
    let result
    intercept({ url: () => url, resourceType: () => "image",
      continue: async () => { result = true }, abort: async () => { result = false } })
    return result
  }
  assert.equal(decision("https://demo.invalid/storage/v1/object/public/images/logo.png"), true)
  assert.equal(decision("https://other.invalid/logo.png"), false)
  db.auth.getUser = async () => ({ data: { user: null } })
  assert.equal((await send("own", "Q1")).status, 401)
  assert.equal(launches, 1)
})
