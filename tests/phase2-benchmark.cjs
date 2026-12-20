// Ejecutar desde la raíz con node tests/phase2-benchmark.cjs. No usa servicios externos.
const assert = require("node:assert/strict")
const { execFileSync } = require("node:child_process")
const { initialRender, client, load } = require("./phase2-fixtures.cjs")
const baseline = "f08d80464bb5e0b3fc235b89eb52b1c11e429a53"
const previous = file => execFileSync("git", ["show", baseline + ":" + file], { encoding: "utf8" })

async function compare(label, before, after) {
  const timings = [[], []]
  const runs = [before, after]
  for (let round = 0; round < 13; round++) {
    const results = []
    for (const index of round % 2 ? [1, 0] : [0, 1]) {
      const start = performance.now()
      results[index] = await runs[index]()
      if (round >= 2) timings[index].push(performance.now() - start)
    }
    assert.deepEqual(results[1], results[0])
  }
  console.log(label, timings.map(values => values.sort((a, b) => a - b)[5].toFixed(2)), "ms")
}

async function main() {
  // Las alertas se ordenan por hora de generación. Igualar el reloj en las dos versiones.
  const Clock = Date
  const now = Clock.UTC(2026, 11, 19, 12)
  global.Date = class extends Clock {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  const employees = Array.from({ length: 200 }, (_, i) => ({
    id: String(i), full_name: "Demo " + i, role: i % 10 ? "user" : "supervisor",
    department_id: String(i % 20), departments: { name: "D" + (i % 20) },
  }))
  const boards = Array.from({ length: 1000 }, (_, i) => ({
    id: String(i), user_id: String(i % employees.length), company_id: "c",
    board_date: "2025-01-01", status: "active",
    tasks: Array.from({ length: 10 }, (_, j) => ({
      id: i + "-" + j, status: j % 3 ? "completed" : "pending", created_at: "2025-01-01T00:00:00Z",
    })),
  }))
  const db = client((table, query) => {
    const rows = table === "profiles" ? employees : boards
    return { data: query.range ? rows.slice(query.range[0], query.range[1] + 1) : rows }
  })
  for (const [file, name] of [
    ["components/monitoring/real-time-alerts.tsx", "RealTimeAlerts"],
    ["components/monitoring/task-analytics-dashboard.tsx", "TaskAnalyticsDashboard"],
  ]) {
    const run = source => {
      const read = initialRender(file, db, name, source)
      return async () => {
        const [result] = await read()
        if (name === "RealTimeAlerts") {
          assert.equal(result.length, 200)
          return result
        }
        assert.equal(result.totalTasks, 10000)
        return result
      }
    }
    await compare(name, run(previous(file)), run())
  }
  const file = "lib/open-data-processing.ts"
  const companyConfig = load("lib/company-config.ts")
  const process = source => {
    const mod = load(file, { "@/lib/company-config": companyConfig }, source)
    const cols = [...mod.REQUIRED_COLUMNS, "monto_total_entrega", "categoria"]
    const fields = Object.fromEntries(cols.map((key, i) => [key, i]))
    const rows = Array.from({ length: 5000 }, (_, i) =>
      ["OC-" + i + "-1", "Demo", "11111111111", "Test", "22222222222", "10", "Prueba"])
    return () => mod.processDataChunk(rows, fields, "A", "A", 0)
  }
  await compare("processDataChunk", process(previous(file)), process())
}
main().catch(error => { console.error(error.message.slice(0, 500)); process.exitCode = 1 })
