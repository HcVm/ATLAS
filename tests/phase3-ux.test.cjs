const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { load, client } = require("./phase2-fixtures.cjs")

const capabilities = load("lib/role-capabilities.ts")
const lifecycle = load("lib/operation-lifecycle.ts", {
  "@/lib/role-capabilities": capabilities,
})
const profitability = load("lib/profitability.ts", {
  "@/lib/operation-lifecycle": lifecycle,
})

test("Layout monta AuthProvider y ThemeProvider una sola vez en app/layout.tsx", () => {
  const root = readFileSync("app/layout.tsx", "utf8")
  const dash = readFileSync("app/(dashboard)/layout.tsx", "utf8")
  const dashClient = readFileSync("app/(dashboard)/dashboard-layout-client.tsx", "utf8")

  assert.equal((root.match(/<AuthProvider\b/g) || []).length, 1)
  assert.equal((root.match(/<ThemeProvider\b/g) || []).length, 1)
  assert.equal((dash.match(/<AuthProvider\b/g) || []).length, 0)
  assert.equal((dash.match(/<ThemeProvider\b/g) || []).length, 0)
  assert.equal((dashClient.match(/<AuthProvider\b/g) || []).length, 0)
  assert.equal((dashClient.match(/<ThemeProvider\b/g) || []).length, 0)
})

test("resolveWorkspaceProfile y getWorkspaceSummary cubren cada función del negocio", () => {
  assert.equal(capabilities.resolveWorkspaceProfile("admin", "Ventas"), "gerencia")
  assert.equal(capabilities.resolveWorkspaceProfile("user", "Acuerdos Marco"), "comercial")
  assert.equal(capabilities.resolveWorkspaceProfile("user", "Almacén"), "logistica")
  assert.equal(capabilities.resolveWorkspaceProfile("user", "Logística"), "logistica")
  assert.equal(capabilities.resolveWorkspaceProfile("user", "Administración"), "cobranza")
  assert.equal(capabilities.resolveWorkspaceProfile("user", "Recursos Humanos"), "rrhh_soporte")
  assert.equal(capabilities.resolveWorkspaceProfile("user", "Tecnología"), "rrhh_soporte")
  assert.equal(capabilities.resolveWorkspaceProfile("supervisor", "Archivo"), "jefatura")
  assert.equal(capabilities.resolveWorkspaceProfile("user", "Mesa de Partes"), "general")

  for (const profile of ["gerencia", "comercial", "logistica", "cobranza", "jefatura", "rrhh_soporte", "general"]) {
    const summary = capabilities.getWorkspaceSummary(profile)
    assert.ok(summary.title.length > 5)
    assert.ok(summary.focusQueue.length > 5)
    assert.ok(summary.actions.length >= 4)
  }
})

test("getAccessibleModules respeta rol y departamento y etiquetas de entrega son legibles", () => {
  const adminHrefs = capabilities.getAccessibleModules("admin", null).map(m => m.href)
  assert.ok(adminHrefs.includes("/sales"))
  assert.ok(adminHrefs.includes("/users"))
  assert.ok(adminHrefs.includes("/statistics"))

  const basicHrefs = capabilities.getAccessibleModules("user", "Mesa de Partes").map(m => m.href)
  assert.ok(basicHrefs.includes("/documents"))
  assert.ok(!basicHrefs.includes("/users"))
  assert.ok(!basicHrefs.includes("/sales"))

  assert.equal(capabilities.getDeliveryStatusLabel("pending"), "Entrega Pendiente")
  assert.equal(capabilities.getDeliveryStatusLabel("preparing"), "En Preparación")
  assert.equal(capabilities.getDeliveryStatusLabel("shipped"), "Enviado")
  assert.equal(capabilities.getDeliveryStatusLabel("delivered"), "Entregado")
  assert.equal(capabilities.getDeliveryStatusLabel("signed_guide"), "Guía Firmada")
  assert.equal(capabilities.getDeliveryStatusLabel("cancelled"), "Cancelado")
  assert.equal(capabilities.getDeliveryStatusLabel(null), "Sin estado")
})

test("searchGlobalOperations sanitiza, filtra por empresa y tolera bloqueos parciales de RLS", async () => {
  const queries = []
  const db = client((table, q) => {
    queries.push({ table, q })
    if (table === "product_serials") return { data: null, error: new Error("RLS denied") }
    if (table === "sales") {
      return {
        data: [{
          id: "s1", sale_number: "V-001", entity_name: "MINSA", entity_ruc: "20131373237",
          ocam: "OCAM-123", exp_siaf: "0099", quotation_code: "COT-1", sale_status: "confirmed",
          total_sale: 1500, sale_date: "2026-05-01",
        }],
      }
    }
    if (table === "deliveries") {
      return {
        data: [{
          id: "d1", sale_id: "s1", tracking_number: "G-77", delivery_status: "shipped",
          estimated_delivery_date: "2026-05-05",
          sales: [{ id: "s1", company_id: "comp-1", sale_number: "V-001", entity_name: "MINSA", entity_ruc: "20131373237" }],
        }],
      }
    }
    return { data: [] }
  })

  const search = load("lib/global-search.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/role-capabilities": capabilities,
    "@/lib/operation-lifecycle": lifecycle,
    "@/lib/profitability": profitability,
  })

  assert.equal(search.sanitizeSearchTerm("  OCAM,%123()  "), "OCAM 123")

  const short = await search.searchGlobalOperations("a", "comp-1")
  assert.equal(short.sales.length, 0)
  assert.equal(queries.length, 0)

  const res = await search.searchGlobalOperations("OCAM-123,%()", "comp-1")
  assert.equal(res.sales.length, 1)
  assert.equal(res.deliveries.length, 1)
  assert.equal(res.deliveries[0].sales.id, "s1")
  assert.deepEqual(res.serials, [])
  assert.equal(queries.length, 5)
  assert.equal(queries.find(x => x.table === "sales").q.eq[0], "company_id")
  assert.equal(queries.find(x => x.table === "sales").q.eq[1], "comp-1")
  assert.equal(queries.find(x => x.table === "deliveries").q.eq[0], "sales.company_id")
  assert.equal(queries.find(x => x.table === "deliveries").q.eq[1], "comp-1")
})

test("readOperationDossier ordena la línea de tiempo y calcula la siguiente acción", async () => {
  const db = client((table) => {
    if (table === "sales") {
      return {
        data: {
          id: "s1", sale_number: "V-010", sale_date: "2026-05-02", entity_name: "Essalud",
          entity_ruc: "20131257750", entity_executing_unit: null, ocam: "OCAM-9", exp_siaf: "0120",
          physical_order: null, quotation_code: "COT-9", sale_status: "confirmed", total_sale: 2400,
          final_destination: "Lima", delivery_start_date: null, delivery_end_date: null,
          warehouse_manager: "Luis", observations: null, profiles: [{ full_name: "Ana" }],
        },
      }
    }
    if (table === "quotations") {
      return { data: [{ id: "q1", quotation_number: "COT-9", status: "approved", quotation_date: "2026-05-01", valid_until: "2026-05-15" }] }
    }
    if (table === "sale_items") {
      return { data: [{ id: "i1", product_code: "P-1", product_name: "Silla", product_brand: "Marca Demo", quantity: 4, unit_price_with_tax: 600, total_amount: 2400 }] }
    }
    if (table === "deliveries") {
      return { data: [{ id: "d1", delivery_status: "signed_guide", tracking_number: "T-001", estimated_delivery_date: "2026-05-04", actual_delivery_date: "2026-05-05", notes: null, created_at: "2026-05-03" }] }
    }
    if (table === "payment_vouchers") {
      return { data: [{ id: "v1", file_name: "F001-123.pdf", status: "pending", admin_confirmed: true, accounting_confirmed: false, uploaded_at: "2026-05-06" }] }
    }
    if (table === "collection_tracking") {
      return { data: [{ id: "c1", collection_status: "pending", days_in_current_status: 3, payment_deadline_days: 30, last_collection_action_date: null, status_start_date: "2026-05-07" }] }
    }
    return { data: [] }
  })

  const { readOperationDossier } = load("lib/global-search.ts", {
    "@/lib/supabase": { supabase: db },
    "@/lib/role-capabilities": capabilities,
    "@/lib/operation-lifecycle": lifecycle,
    "@/lib/profitability": profitability,
  })

  const dossier = await readOperationDossier("s1")
  assert.equal(dossier.sale.owner_name, "Ana")
  assert.deepEqual(dossier.timeline.map(t => t.type), ["quotation", "sale", "delivery", "voucher", "collection"])
  assert.match(dossier.nextAction, /Contabilidad/)
})

test("persisted state aísla preferencias por usuario y empresa y recupera JSON corrupto", () => {
  const store = new Map()
  const mockWindow = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
  }
  const prevWindow = global.window
  global.window = mockWindow
  let mod
  try {
    mod = load("hooks/use-persisted-state.ts")
    const keyA = mod.buildStorageKey("kanban.viewMode", "u1", "c1")
    const keyB = mod.buildStorageKey("kanban.viewMode", "u1", "c2")
    assert.notEqual(keyA, keyB)

    mod.writePersistedValue(keyA, "list")
    assert.equal(mod.readPersistedValue(keyA, "board"), "list")
    assert.equal(mod.readPersistedValue(keyB, "board"), "board")

    store.set(keyA, "{invalid-json")
    assert.equal(mod.readPersistedValue(keyA, "board"), "board")
  } finally {
    global.window = prevWindow
  }
})

test("hasRoleAndDepartmentAccess y getCommercialPermissions unifican reglas con tildes y exclusiones", () => {
  const { matchesDepartment, hasRoleAndDepartmentAccess, getCommercialPermissions } = capabilities

  assert.equal(matchesDepartment("Administración", ["administracion"]), true)
  assert.equal(matchesDepartment("Almacén", ["almacen"]), true)
  assert.equal(matchesDepartment("", ["ventas"]), false)

  // Almacén excluye "ventas" pero conserva "jefatura de ventas" explícitamente permitido
  const warehouseRule = {
    roles: ["admin", "supervisor", "user"],
    departments: ["almacén", "almacen", "operaciones", "jefatura de ventas"],
    excludeDepartments: ["ventas"],
  }
  assert.equal(hasRoleAndDepartmentAccess("user", "Ventas", warehouseRule), false)
  assert.equal(hasRoleAndDepartmentAccess("user", "Jefatura de Ventas", warehouseRule), true)
  assert.equal(hasRoleAndDepartmentAccess("user", "Almacén", warehouseRule), true)
  assert.equal(hasRoleAndDepartmentAccess("admin", "Ventas", warehouseRule), true)
  assert.equal(hasRoleAndDepartmentAccess("user", "Mesa de Partes", warehouseRule), false)
  assert.equal(hasRoleAndDepartmentAccess("user", "Administración", { roles: ["admin"] }), false)

  const ventas = getCommercialPermissions("user", "Ventas")
  assert.equal(ventas.hasSalesAccess, true)
  assert.equal(ventas.canViewAllSales, false)
  assert.equal(ventas.canEditSales, true)
  assert.equal(ventas.canEditDeliveryStatus, true)
  assert.equal(ventas.canGenerateLots, false)
  assert.equal(ventas.canReviewSentQuotations, false)
  assert.equal(ventas.canAccessCollections, true)

  const acuerdos = getCommercialPermissions("user", "acuerdos marco")
  assert.equal(acuerdos.isAcuerdosMarco, true)
  assert.equal(acuerdos.hasSalesAccess, true)
  assert.equal(acuerdos.canViewAllSales, true)
  assert.equal(acuerdos.canGenerateLots, true)
  assert.equal(acuerdos.hasQuotationsAccess, false)

  const jefatura = getCommercialPermissions("user", "Jefatura de Ventas")
  assert.equal(jefatura.canViewAllQuotations, true)
  assert.equal(jefatura.canReviewSentQuotations, true)
  assert.equal(jefatura.canViewAllSales, true)

  const adminNoAccent = getCommercialPermissions("user", "Administracion")
  assert.equal(adminNoAccent.hasSalesAccess, true)
  assert.equal(adminNoAccent.canAccessCollections, true)
  assert.equal(adminNoAccent.canViewAllQuotations, true)

  const cobranza = getCommercialPermissions("user", "Cobranzas")
  assert.equal(cobranza.canAccessCollections, true)
  assert.equal(cobranza.hasSalesAccess, false)

  const mesaPartes = getCommercialPermissions("user", "Mesa de Partes")
  assert.equal(mesaPartes.hasSalesAccess, false)
  assert.equal(mesaPartes.canAccessCollections, false)
  assert.equal(mesaPartes.canAccessCrm, false)
  assert.equal(mesaPartes.canAccessManualOps, false)
})

test("use-form-draft aísla borradores por usuario y empresa, expira tras 7 días y limpia al guardar", () => {
  const store = new Map()
  const mockWindow = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
  }
  const prevWindow = global.window
  global.window = mockWindow
  try {
    const drafts = load("hooks/use-form-draft.ts")
    const k1 = drafts.buildDraftKey("quotation-multi", "u1", "c1")
    const k2 = drafts.buildDraftKey("quotation-multi", "u1", "c2")
    const k3 = drafts.buildDraftKey("quotation-multi", "u2", "c1")
    assert.notEqual(k1, k2)
    assert.notEqual(k1, k3)

    const t0 = 1_700_000_000_000
    assert.equal(drafts.writeDraft(k1, { entity_name: "MINSA", items: [1, 2] }, t0), true)
    assert.deepEqual(drafts.readDraft(k1, t0 + 1000).data, { entity_name: "MINSA", items: [1, 2] })
    assert.equal(drafts.readDraft(k2, t0 + 1000), null)

    // Expiración después de DRAFT_TTL_MS
    assert.equal(drafts.readDraft(k1, t0 + drafts.DRAFT_TTL_MS + 1), null)
    assert.equal(store.has(k1), false)

    // Clear explícito
    drafts.writeDraft(k1, { ok: true }, t0)
    drafts.clearDraft(k1)
    assert.equal(drafts.readDraft(k1, t0 + 1000), null)
  } finally {
    global.window = prevWindow
  }
})

test("sidebar y módulos comerciales consumen lib/role-capabilities.ts de forma centralizada", () => {
  const sidebar = readFileSync("components/layout/app-sidebar.tsx", "utf8")
  const sales = readFileSync("app/(dashboard)/sales/page.tsx", "utf8")
  const quotations = readFileSync("app/(dashboard)/quotations/page.tsx", "utf8")
  const collections = readFileSync("app/(dashboard)/collections/page.tsx", "utf8")
  const kanban = readFileSync("app/(dashboard)/sales/kanban/page.tsx", "utf8")

  assert.match(sidebar, /hasRoleAndDepartmentAccess/)
  assert.match(sales, /getCommercialPermissions/)
  assert.match(sales, /OperationDossierDialog/)
  assert.match(quotations, /getCommercialPermissions/)
  assert.match(collections, /getCommercialPermissions/)
  assert.match(collections, /OperationDossierDialog/)
  assert.match(kanban, /getCommercialPermissions/)
})

test("Catálogo de productos y acciones comerciales por perfil", () => {
  const { getProductPermissions, getCommercialPermissions } = capabilities
  assert.deepEqual(getProductPermissions("user", " Ventas "), {canView:true, canEdit:false})
  for (const dept of ["Almacén", "Jefatura de Ventas", "Gerencia Logística"]) {
    assert.equal(getProductPermissions("user", dept).canEdit, true)
  }
  assert.equal(getProductPermissions("supervisor", "Ventas").canEdit, true)
  assert.equal(getProductPermissions("admin").canEdit, true)
  assert.equal(getProductPermissions("user", "Personal").canView, false)
  assert.equal(getProductPermissions(undefined, "Almacén").canEdit, false)
  const accounting = getCommercialPermissions("user", "Contabilidad")
  assert.equal(accounting.canViewAllSales, true)
  assert.equal(accounting.canEditSales, false)
  assert.equal(accounting.canGenerateLots, false)
  assert.equal(accounting.hasQuotationsAccess, false)
})
