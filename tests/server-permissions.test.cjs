const test = require("node:test")
const assert = require("node:assert/strict")
const { load, client } = require("./phase2-fixtures.cjs")

const serverAuth = load("lib/server-auth.ts", {
  "server-only": {},
  "@/lib/supabase-server": {},
  "next/server": { NextResponse: Response },
})

const DM1 = "11111111-1111-1111-1111-111111111111"
const DM2 = "22222222-2222-2222-2222-222222222222"
const USER1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
const USER2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
const DEPT2 = "dddddddd-dddd-dddd-dddd-dddddddddddd"

const makeActor = (role = "supervisor", company_id = DM1, departmentName = null) => ({
  client: client(() => ({ data: null })),
  user: { id: USER1, email: "demo@atlas.invalid" },
  profile: { id: USER1, role, company_id, department_id: null },
  isAdmin: role === "admin",
  departmentName,
})

const jsonRes = { json: (body, init) => Response.json(body, init) }

test("POST /api/rpc exige admin y permanece deshabilitado incluso para admin", async () => {
  const unauth = load("app/api/rpc/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/require-admin": { requireAdmin: async () => Response.json({ error: "Sesión requerida" }, { status: 401 }) },
  })
  assert.equal((await unauth.POST()).status, 401)

  const asAdmin = load("app/api/rpc/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/require-admin": { requireAdmin: async () => null },
  })
  assert.equal((await asAdmin.POST()).status, 403)
})

test("PUT y DELETE /api/departments/[id] bloquean sin sesión y entre empresas", async () => {
  let actor = null
  const mod = load("app/api/departments/[id]/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/server-auth": {
      ...serverAuth,
      getAuthenticatedActor: async () => actor,
    },
  })
  const params = Promise.resolve({ id: DEPT2 })
  const req = { json: async () => ({ name: "Nuevo", color: "#000000" }) }

  assert.equal((await mod.PUT(req, { params })).status, 401)
  assert.equal((await mod.DELETE(req, { params })).status, 401)

  actor = makeActor("supervisor", DM1)
  actor.client = client((table, calls) => {
    assert.equal(table, "departments")
    if (calls.update) return { data: { id: DEPT2, company_id: DM1 } }
    return { data: { id: DEPT2, company_id: DM2 } }
  })
  assert.equal((await mod.PUT(req, { params })).status, 403)
  assert.equal((await mod.DELETE(req, { params })).status, 403)

  actor.client = client(() => ({ data: { id: DEPT2, company_id: DM1 } }))
  assert.equal((await mod.PUT(req, { params })).status, 200)
})

test("POST /api/open-data/reset-acuerdo y POST /api/users exigen admin", async () => {
  for (const file of ["app/api/admin-register/route.ts", "app/api/admin-create-user/route.ts", "app/api/open-data/reset-acuerdo/route.ts", "app/api/users/route.ts"]) {
    const unauth = load(file, {
      "@/lib/password-policy": load("lib/password-policy.ts"),
      "next/server": { NextResponse: jsonRes },
      "@/lib/require-admin": { requireAdmin: async () => Response.json({ error: "No" }, { status: 401 }) },
      "@/lib/supabase-server": { createServiceClient: () => client(() => ({})) },
      "@/lib/supabase-admin": { supabaseAdmin: client(() => ({})) },
      "@/lib/server-auth": { ...serverAuth, getAuthenticatedActor: async () => null },
    })
    assert.equal((await unauth.POST({ json: async () => ({}) })).status, 401)

    const nonAdmin = load(file, {
      "@/lib/password-policy": load("lib/password-policy.ts"),
      "next/server": { NextResponse: jsonRes },
      "@/lib/require-admin": { requireAdmin: async () => Response.json({ error: "Forbidden" }, { status: 403 }) },
      "@/lib/supabase-server": { createServiceClient: () => client(() => ({})) },
      "@/lib/supabase-admin": { supabaseAdmin: client(() => ({})) },
      "@/lib/server-auth": { ...serverAuth, getAuthenticatedActor: async () => makeActor("user", DM1) },
    })
    assert.equal((await nonAdmin.POST({ json: async () => ({}) })).status, 403)
  }
})

test("POST /api/requests/approvers valida sesión, rol y aislamiento de empresa", async () => {
  let actor = null
  const adminDb = client((table) => {
    if (table === "profiles") return { data: { id: USER2, role: "supervisor", company_id: DM2 } }
    return { data: null }
  })
  const mod = load("app/api/requests/approvers/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/supabase-admin": { supabaseAdmin: adminDb },
    "@/lib/server-auth": { ...serverAuth, getAuthenticatedActor: async () => actor },
  })
  const makeReq = (company_id) => ({
    json: async () => ({ company_id, approver_user_id: USER2, request_types: ["permission_request"] }),
  })

  assert.equal((await mod.POST(makeReq(DM1))).status, 401)

  actor = makeActor("user", DM1, "Ventas")
  assert.equal((await mod.POST(makeReq(DM1))).status, 403)

  actor = makeActor("supervisor", DM1)
  assert.equal((await mod.POST(makeReq(DM2))).status, 403)

  // Aprobador pertenece a DM2 pero se intenta registrar en DM1
  assert.equal((await mod.POST(makeReq(DM1))).status, 403)
})

test("Rutas de chat users y conversations usan RLS y bloquean participantes fuera de empresa", async () => {
  const authedDb = client((table) => {
    if (table === "profiles") return { data: [] }
    return { data: [] }
  })
  let adminTouched = false
  const adminSpy = new Proxy(
    {},
    {
      get() {
        adminTouched = true
        return () => adminSpy
      },
    },
  )

  const usersAll = load("app/api/chat/users/all/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => authedDb },
    "@/lib/supabase-admin": { supabaseAdmin: adminSpy },
  })
  assert.equal((await usersAll.GET()).status, 200)
  assert.equal(adminTouched, false)

  const usersSearch = load("app/api/chat/users/search/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => authedDb },
    "@/lib/server-auth": serverAuth,
  })
  assert.equal(
    (await usersSearch.GET({ nextUrl: new URL("https://example.invalid/api/chat/users/search?q=ana,role.eq.admin") }))
      .status,
    200,
  )

  const conv = load("app/api/chat/conversations/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => authedDb },
    "@/lib/supabase-admin": { supabaseAdmin: adminSpy },
    "@/lib/server-auth": serverAuth,
  })
  const crossCompany = await conv.POST({ json: async () => ({ participant_ids: [USER2] }) })
  assert.equal(crossCompany.status, 403)
  assert.equal(adminTouched, false)
})

test("checkWarrantyExistence exige sesión y usa cliente autenticado", async () => {
  const noUserDb = { auth: { getUser: async () => ({ data: { user: null }, error: null }) } }
  const denied = load("app/actions/warranty-check.ts", {
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => noUserDb },
  })
  const r1 = await denied.checkWarrantyExistence("GAR-1")
  assert.equal(r1.success, false)
  assert.match(r1.message, /Sesión requerida/)

  const queried = []
  const okDb = client((table) => {
    queried.push(table)
    return { data: null }
  })
  const allowed = load("app/actions/warranty-check.ts", {
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => okDb },
  })
  const r2 = await allowed.checkWarrantyExistence("GAR-1")
  assert.equal(r2.success, false)
  assert.ok(queried.includes("sales"))
})

test("resetUserPassword bloquea que soporte de DM2 restablezca usuarios de DM1 o admins", async () => {
  let target = { id: USER1, role: "user", company_id: DM1 }
  let updated = false
  const authed = client((table) => {
    assert.equal(table, "profiles")
    return { data: { role: "support", company_id: DM2 } }
  })
  const adminDb = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: target, error: null }),
        }),
      }),
    }),
    auth: {
      admin: {
        updateUserById: async () => {
          updated = true
          return { error: null }
        },
      },
    },
  }
  const mod = load("app/actions/reset-password.ts", {
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => authed },
    "@/lib/supabase-admin": { supabaseAdmin: adminDb },
    "@/lib/company-config": { generateTemporaryPassword: () => "Temp1234!" },
    "next/cache": { revalidatePath: () => {} },
  })

  const cross = await mod.resetUserPassword(USER1, "DM1")
  assert.equal(cross.success, false)
  assert.match(cross.error, /otra empresa/)
  assert.equal(updated, false)

  target = { id: USER1, role: "admin", company_id: DM2 }
  const adminTarget = await mod.resetUserPassword(USER1, "DM2")
  assert.equal(adminTarget.success, false)
  assert.match(adminTarget.error, /administradores/)
  assert.equal(updated, false)
})

test("POST /api/create-validation exige sesión y cotización visible bajo RLS", async () => {
  let actor = null
  const mod = load("app/api/create-validation/route.ts", {
    "@/lib/qr-access": load("lib/qr-access.ts", { "server-only": {} }),
    "next/server": { NextResponse: jsonRes },
    "@/lib/supabase-server": { createServiceClient: () => client(() => ({})) },
    "@/lib/server-auth": { ...serverAuth, getAuthenticatedActor: async () => actor },
  })
  const req = {
    nextUrl: new URL("https://example.invalid"),
    json: async () => ({
      quotationNumber: "COT-999",
      clientRuc: "20100000001",
      companyRuc: "20200000002",
      totalAmount: 100,
    }),
  }
  assert.equal((await mod.POST(req)).status, 401)

  actor = makeActor("user", DM1)
  actor.client = client(() => ({ data: null }))
  assert.equal((await mod.POST(req)).status, 403)
})

test("POST /api/open-data/test-sync exige admin y rechaza URLs SSRF", async () => {
  const unauth = load("app/api/open-data/test-sync/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/require-admin": { requireAdmin: async () => Response.json({ error: "No" }, { status: 401 }) },
    "@/lib/supabase-server": { createServiceClient: () => client(() => ({})) },
    "@/lib/open-data/peru-compras-client": { fetchPeruComprasData: async () => [] },
    "@/lib/open-data/oece-client": { fetchOECEData: async () => [] },
  })
  assert.equal((await unauth.POST({ json: async () => ({ url: "https://perucompras.gob.pe" }) })).status, 401)

  const asAdmin = load("app/api/open-data/test-sync/route.ts", {
    "next/server": { NextResponse: jsonRes },
    "@/lib/require-admin": { requireAdmin: async () => null },
    "@/lib/supabase-server": { createServiceClient: () => client(() => ({})) },
    "@/lib/open-data/peru-compras-client": { fetchPeruComprasData: async () => [] },
    "@/lib/open-data/oece-client": { fetchOECEData: async () => [] },
  })
  const ssrf = await asAdmin.POST({
    json: async () => ({ url: "https://evil.invalid/?ref=perucompras.gob.pe" }),
  })
  assert.equal(ssrf.status, 400)
})
