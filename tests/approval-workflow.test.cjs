const { test } = require("node:test")
const assert = require("node:assert/strict")
const { load, lists } = require("./phase2-fixtures.cjs")

function scenario() {
  const profile = { id: "reviewer", company_id: "demo", role: "supervisor" }
  const request = { id: "r", company_id: "demo", department_id: "ventas", user_id: "employee",
    request_type: "general_request", status: "INGRESADA", updated_at: "v1" }
  const rules = [
    { department_id: "ventas", request_types: ["general_request"] },
    { department_id: "almacen", request_types: ["equipment_request"] },
  ].map(rule => ({ ...rule, approver_user_id: profile.id, is_active: true, company_id: "demo" }))
  const tables = {
    profiles: [profile], request_approvers: rules, employee_requests: [request],
    requests_with_details: [request, { ...request, id: "other", request_type: "equipment_request" },
      { ...request, id: "self", user_id: profile.id }],
  }
  const db = {
    auth: { getUser: async () => ({ data: { user: profile } }) },
    from(name) {
      let data = tables[name], change
      return {
        select() { return this },
        update(fields) { change = fields; return this },
        eq(k, v) { data = data.filter(row => row[k] === v); return this },
        neq(k, v) { data = data.filter(row => row[k] !== v); return this },
        order() { return this },
        range() { return { data } },
        then(resolve) { resolve({ data }) },
        single() { return { data: data[0] } },
        maybeSingle() {
          if (data[0]) Object.assign(data[0], change)
          return { data: data[0] }
        },
      }
    },
  }
  const actions = load("app/actions/request-approval.ts", {
    "@/lib/list-reads": lists,
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => db },
  })
  return { ...actions, request, profile, rules }
}

test("La cola respeta cada pareja de departamento y tipo, excluye solicitudes propias y asignaciones inactivas", async () => {
  const { assignedRequests, rules } = scenario()
  assert.deepEqual((await assignedRequests()).map(r => r.id), ["r"])
  rules[0].is_active = false
  assert.deepEqual(await assignedRequests(), [])
})

test("Aprobación encadenada valida motivo, versión, orden y revisor autenticado", async () => {
  const { request, reviewRequest, profile } = scenario()
  const decide = (status, version = request.updated_at) => reviewRequest("r", version, { status })
  assert.ok((await decide("DESAPROBADA")).error)
  assert.ok((await decide("EJECUTADA")).error)
  assert.equal((await decide("APROBADA")).error, null)
  assert.equal(request.reviewed_by, profile.id)
  assert.ok((await decide("CANCELADA", "v1")).error)
  profile.role = "admin"
  assert.equal((await decide("EJECUTADA")).error, null)
  assert.ok((await decide("APROBADA")).error)
  assert.equal(request.status, "EJECUTADA")
})

test("Una asignación revocada impide guardar aunque la solicitud estuviera abierta", async () => {
  const { request, reviewRequest, rules } = scenario()
  rules[0].is_active = false
  assert.ok((await reviewRequest("r", "v1", { status: "APROBADA" })).error)
  assert.equal(request.status, "INGRESADA")
})

test("Administración también necesita asignación para ejecutar una solicitud aprobada", async () => {
  const { request, reviewRequest, profile, rules } = scenario()
  request.status = "APROBADA"
  profile.role = "admin"
  rules[0].is_active = false
  assert.ok((await reviewRequest("r", "v1", { status: "EJECUTADA" })).error)
  assert.equal(request.status, "APROBADA")
})
