const test = require("node:test")
const assert = require("node:assert/strict")
const { load, client, lists } = require("./phase2-fixtures.cjs")
const { absenceDate, attendanceExclusions } = load("lib/attendance-alerts.ts", {
  "./automation-engine": load("lib/automation-engine.ts"),
  "./list-reads": lists,
})

test("Las ausencias se comprueban desde las 17:30 de Lima, excepto domingos", () => {
  assert.equal(absenceDate(new Date("2026-12-19T22:29Z")), null)
  assert.equal(absenceDate(new Date("2026-12-19T22:30Z")), "2026-12-19")
  assert.equal(absenceDate(new Date("2026-12-20T04:59Z")), "2026-12-19")
  assert.equal(absenceDate(new Date("2026-12-20T23:00Z")), null)
})

test("Excluir marcaciones y avisos de ambos formatos, incluso pasada la página 1", async () => {
  const db = client((table, q, calls) => {
    assert.deepEqual(q.order, ["id"])
    if (table === "attendance") {
      assert.deepEqual(q.eq, ["attendance_date","2026-12-19"])
      return { data: q.range[0] === 0 ? Array(500).fill({user_id:"a"}) : [{user_id:"b"}] }
    }
    assert.equal(table, "notifications")
    assert.deepEqual(q.in, ["type", ["attendance_missing","attendance_absence"]])
    assert.deepEqual(q.gte, ["created_at","2026-12-19T05:00:00Z"])
    assert.deepEqual(q.lt, ["created_at","2026-12-20T05:00:00Z"])
    assert.doesNotMatch(JSON.stringify(calls), /metadata/)
    return { data: [{user_id:"c"}] }
  })
  assert.deepEqual([...(await attendanceExclusions(db, "2026-12-19"))], ["a","b","c"])
})

test("Una lectura fallida no genera ausencias y el widget limita ambas consultas al usuario", async () => {
  for (const failure of ["attendance","notifications"]) {
    const db = client((table, q) => {
      assert.deepEqual(q.eq, ["user_id","demo"])
      return table === failure ? { error: new Error("corte") } : { data: [] }
    })
    await assert.rejects(attendanceExclusions(db,"2026-12-19","demo"), /corte/)
  }
})
