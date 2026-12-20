const test = require("node:test")
const assert = require("node:assert/strict")
const { load, lists, client } = require("./phase2-fixtures.cjs")

test("El traslado respeta un pizarrón por usuario y fecha, aísla empresas y reintenta sin duplicar", async () => {
  const actor = "10000000-0000-4000-8000-000000000001"
  const todayBoard = { id: "10000000-0000-4000-8000-000000000002", company_id: "company-0", status: "active" }
  const pending = [
    {
      id: "task-0", title: "Prueba Norte", status: "pending", created_by: actor,
      task_boards: { id: "past-0", company_id: "company-0", board_date: "2026-01-01" },
    },
    {
      id: "task-1", title: "Prueba Sur", status: "pending", created_by: actor,
      task_boards: { id: "past-1", company_id: "company-1", board_date: "2026-01-02" },
    },
  ]
  const db = client((table, methods) => {
    if (table === "profiles") {
      assert.deepEqual(methods.eq, ["id", actor])
      return { data: { company_id: "company-0" } }
    }
    assert.equal(table, "tasks")
    assert.deepEqual(methods.eq, ["task_boards.user_id", actor])
    assert.deepEqual(methods.range, [0, 499])
    return { data: pending.slice() }
  })
  db.auth.getUser = async () => ({ data: { user: { id: actor } } })
  const targets = new Map()
  let createdBoard = null
  let boardUpserts = 0
  let fail = true
  const admin = client((table, methods, calls) => {
    if (table === "task_boards") {
      if (methods.upsert) {
        boardUpserts++
        assert.equal(methods.upsert[1].onConflict, "user_id,board_date")
        assert.equal(methods.upsert[1].ignoreDuplicates, true)
        if (createdBoard) return { data: [] }
        createdBoard = todayBoard
        return { data: [todayBoard] }
      }
      assert.ok(calls.some(([name, args]) => name === "eq" && args[0] === "user_id" && args[1] === actor))
      assert.ok(!calls.some(([name, args]) => name === "eq" && args[0] === "company_id"))
      return { data: createdBoard }
    }
    if (methods.upsert) {
      const [rows, options] = methods.upsert
      assert.equal(options.ignoreDuplicates, true)
      for (const row of rows) if (!targets.has(row.id)) targets.set(row.id, row)
      return { data: null }
    }
    if (methods.update) {
      if (fail) { fail = false; return { error: new Error("red") } }
      const ids = calls.find(([name, args]) => name === "in" && args[0] === "id")[1][1]
      for (const id of ids) {
        const idx = pending.findIndex(t => t.id === id)
        if (idx >= 0) pending.splice(idx, 1)
      }
      return { data: ids.map(id => ({ id })) }
    }
    return { data: [{ position: 0 }] }
  })
  const { POST } = load("app/api/migrate-pending-tasks/route.ts", {
    "next/server": { NextResponse: Response },
    "@/lib/list-reads": lists,
    "@supabase/supabase-js": { createClient: () => admin },
    "@/lib/supabase-server": { createAuthenticatedServerClient: async () => db },
    "@/lib/automation-engine": load("lib/automation-engine.ts"),
  })
  assert.equal((await POST()).status, 500)
  const retry = await (await POST()).json()
  assert.equal(retry.data.migratedTasks, 1)
  assert.equal(retry.data.createdBoards, 0)
  assert.deepEqual(pending.map(t => t.id), ["task-1"])
  assert.deepEqual([...targets.values()].map(t => [t.board_id, t.position, t.migrated_from_board]),
    [[todayBoard.id, 1, "past-0"]])
  const third = await (await POST()).json()
  assert.equal(third.data.migratedTasks, 0)
  assert.equal(third.data.createdBoards, 0)
  assert.equal(boardUpserts, 1)
})

test("El traslado omite tareas de otra empresa o cuando el pizarrón de hoy está cerrado", async () => {
  const actor = "10000000-0000-4000-8000-000000000001"
  for (const existing of [
    { id: "today-c0", company_id: "company-0", status: "active" },
    { id: "today-closed", company_id: "company-1", status: "closed" },
  ]) {
    let writes = 0
    const db = client((table) => {
      assert.equal(table, "tasks")
      return {
        data: [{
          id: "task-c1", title: "Prueba Sur", status: "pending", created_by: actor,
          task_boards: { id: "past-c1", company_id: "company-1", board_date: "2026-01-01" },
        }],
      }
    })
    db.auth.getUser = async () => ({ data: { user: { id: actor } } })
    const admin = client((table, methods) => {
      if (methods.upsert || methods.insert || methods.update) writes++
      if (table === "task_boards") return { data: existing }
      return { data: [] }
    })
    const { POST } = load("app/api/migrate-pending-tasks/route.ts", {
      "next/server": { NextResponse: Response },
      "@/lib/list-reads": lists,
      "@supabase/supabase-js": { createClient: () => admin },
      "@/lib/supabase-server": { createAuthenticatedServerClient: async () => db },
      "@/lib/automation-engine": load("lib/automation-engine.ts"),
    })
    const res = await POST()
    assert.equal(res.status, 200)
    const json = await res.json()
    assert.equal(json.data.migratedTasks, 0)
    assert.equal(json.data.createdBoards, 0)
    assert.equal(writes, 0)
  }
})
