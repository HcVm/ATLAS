const { test } = require("node:test")
const assert = require("node:assert/strict")
const { createHash } = require("node:crypto")
const { load } = require("./phase2-fixtures.cjs")

const jsonRes = { json: (body, init) => Response.json(body, init) }
const sha1Upper = (s) => createHash("sha1").update(s, "utf8").digest("hex").toUpperCase()

test("checkPwnedPassword usa k-anonimity (solo 5 hex + Add-Padding) y detecta filtraciones", async () => {
  const { checkPwnedPassword } = load("lib/password-policy.ts")
  const secret = "ClaveFiltradaDePrueba#991"
  const hash = sha1Upper(secret)
  const prefix = hash.slice(0, 5)
  const suffix = hash.slice(5)

  let calledUrl = ""
  let calledHeaders = null
  const leakedRes = await checkPwnedPassword(secret, async (url, init) => {
    calledUrl = String(url)
    calledHeaders = init?.headers
    return new Response(`00000000000000000000000000000000000:0\r\n${suffix}:42\r\n`, { status: 200 })
  })

  assert.equal(calledUrl, `https://api.pwnedpasswords.com/range/${prefix}`)
  assert.ok(!calledUrl.includes(suffix), "Nunca debe enviar el sufijo SHA-1")
  assert.ok(!calledUrl.includes(secret), "Nunca debe enviar la contraseña")
  assert.equal(calledHeaders["Add-Padding"], "true")
  assert.deepEqual(leakedRes, { leaked: true, count: 42, checked: true })

  const cleanRes = await checkPwnedPassword(secret, async () =>
    new Response(`${suffix}:0\nAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:5\n`, { status: 200 }),
  )
  assert.deepEqual(cleanRes, { leaked: false, count: 0, checked: true })
})

test("checkPwnedPassword degrada de forma segura ante HTTP 503 o fallo de red", async () => {
  const { checkPwnedPassword } = load("lib/password-policy.ts")
  const prevWarn = console.warn
  console.warn = () => {}
  try {
    const httpErr = await checkPwnedPassword("Sol violeta 147!", async () => new Response("down", { status: 503 }))
    assert.deepEqual(httpErr, { leaked: false, count: 0, checked: false })

    const netErr = await checkPwnedPassword("Sol violeta 147!", async () => {
      throw new Error("timeout")
    })
    assert.deepEqual(netErr, { leaked: false, count: 0, checked: false })
  } finally {
    console.warn = prevWarn
  }
})

test("POST /api/profile/password exige sesión, valida fuerza, HIBP y contraseña actual", async () => {
  const policy = load("lib/password-policy.ts")
  const makeRoute = ({ user = { id: "u1", email: "demo@example.com" }, pwned = { leaked: false, count: 0, checked: true }, currentOk = true } = {}) => {
    let updated = null
    const db = {
      auth: {
        getUser: async () => ({ data: { user }, error: null }),
        updateUser: async (payload) => {
          updated = payload
          return { data: { user }, error: null }
        },
      },
    }
    const route = load("app/api/profile/password/route.ts", {
      "next/server": { NextResponse: jsonRes },
      "@/lib/password-policy": { ...policy, checkPwnedPassword: async () => pwned },
      "@/lib/supabase-server": { createAuthenticatedServerClient: async () => db },
      "@supabase/supabase-js": {
        createClient: () => ({
          auth: {
            signInWithPassword: async () => ({ error: currentOk ? null : new Error("invalid") }),
          },
        }),
      },
    })
    return { route, getUpdated: () => updated }
  }
  const req = (body) => ({ json: async () => body })

  const unauth = makeRoute({ user: null })
  assert.equal((await unauth.route.POST(req({ currentPassword: "old", newPassword: "Sol violeta 147!" }))).status, 401)

  const weak = makeRoute()
  assert.equal((await weak.route.POST(req({ currentPassword: "old", newPassword: "short" }))).status, 400)

  const leaked = makeRoute({ pwned: { leaked: true, count: 12, checked: true } })
  const leakedResp = await leaked.route.POST(req({ currentPassword: "old", newPassword: "Sol violeta 147!" }))
  assert.equal(leakedResp.status, 400)
  assert.equal((await leakedResp.json()).error, policy.LEAKED_PASSWORD_ERROR)
  assert.equal(leaked.getUpdated(), null)

  const wrongCurrent = makeRoute({ currentOk: false })
  assert.equal((await wrongCurrent.route.POST(req({ currentPassword: "bad", newPassword: "Sol violeta 147!" }))).status, 400)
  assert.equal(wrongCurrent.getUpdated(), null)

  const ok = makeRoute()
  const okResp = await ok.route.POST(req({ currentPassword: "old", newPassword: "Sol violeta 147!" }))
  assert.equal(okResp.status, 200)
  assert.deepEqual(await okResp.json(), { success: true, leakedCheckVerified: true })
  assert.deepEqual(ok.getUpdated(), { password: "Sol violeta 147!" })
})

test("POST /api/users rechaza contraseñas filtradas de 15+ caracteres antes de crear cuenta", async () => {
  const policy = load("lib/password-policy.ts")
  let createCalls = 0
  const route = load("app/api/users/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/password-policy": {
      ...policy,
      checkPwnedPassword: async () => ({ leaked: true, count: 100, checked: true }),
    },
    "@/lib/require-admin": { requireAdmin: async () => null },
    "@/lib/server-auth": { getAuthenticatedActor: async () => null, isValidUuid: () => true, resolveScopedCompanyId: () => ({}) },
    "@/lib/supabase-admin": {
      supabaseAdmin: {
        from: () => ({
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "d1", company_id: "c1" }, error: null }) }) }),
        }),
        auth: {
          admin: {
            createUser: async () => {
              createCalls++
              return { data: { user: { id: "u1" } }, error: null }
            },
          },
        },
      },
    },
  })

  const resp = await route.POST({
    json: async () => ({
      email: "nuevo@example.com",
      password: "Sol violeta 147!",
      fullName: "Demo User",
      departmentId: "11111111-1111-4111-8111-111111111111",
      companyId: null,
    }),
  })
  assert.equal(resp.status, 400)
  assert.equal((await resp.json()).error, policy.LEAKED_PASSWORD_ERROR)
  assert.equal(createCalls, 0)
})
