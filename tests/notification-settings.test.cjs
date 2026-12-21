const test = require("node:test")
const assert = require("node:assert/strict")
const React = require("react")
const { act, create } = require("react-test-renderer")
const { load } = require("./phase2-fixtures.cjs")

async function mount(t, read, save) {
  const messages = []
  const db = {
    from(table) {
      assert.equal(table, "user_settings")
      return {
        select: () => ({ eq: (_, id) => ({ maybeSingle: () => read(id) }) }),
        upsert: (row, options) => ({ select: () => ({ single: () => save(row, options) }) }),
      }
    },
  }
  const { useNotificationSettings } = load("app/(dashboard)/settings/_components/use-notification-settings.ts", {
    react: React, "@/lib/supabase": { supabase: db },
    sonner: { toast: { success: () => messages.push("ok"), error: () => messages.push("error") } },
  })
  let root, state
  function Probe({ id }) {
    state = useNotificationSettings(id)
    return null
  }
  await act(async () => { root = create(React.createElement(Probe)) })
  t.after(() => act(() => root.unmount()))
  return {
    get state() { return state },
    messages,
    login: id => act(async () => root.update(React.createElement(Probe, { id }))),
    save: (key, value) => act(async () => state.handleNotificationChange(key, value)),
  }
}

test("Preferencias esperan la sesión y guardan solo el campo modificado por user_id", async t => {
  const rows = {}
  const writes = []
  const ui = await mount(t, id => ({ data: rows[id] || null }), (row, options) => {
    writes.push({ row, options })
    rows[row.user_id] = { ...rows[row.user_id], ...row }
    return { data: rows[row.user_id] }
  })
  assert.equal(ui.state.disabled, true)
  await ui.login("A")
  for (const [key, value] of Object.entries({ email: false, push: true, documents: false, movements: false, sales: true })) {
    await ui.save(key, value)
  }
  assert.equal(writes.length, 5)
  assert.deepEqual(writes[4], { row: { user_id: "A", notifications_sales: true }, options: { onConflict: "user_id" } })
  await ui.login("B")
  assert.equal(ui.state.notifications.sales, false)
  await ui.login("A")
  assert.deepEqual(ui.state.notifications, { email: false, push: true, documents: false, movements: false, sales: true })
})

test("Error de lectura permite reintentar y un rechazo de RLS no anuncia éxito", async t => {
  let fail = true
  const ui = await mount(t, () => fail ? { error: { code: "42501" } } : { data: null },
    () => ({ data: null, error: { code: "42501" } }))
  await ui.login("A")
  assert.equal(ui.state.loadFailed, true)
  assert.equal(ui.state.disabled, true)
  fail = false
  await act(async () => ui.state.retry())
  assert.equal(ui.state.disabled, false)
  await ui.save("email", false)
  assert.equal(ui.state.notifications.email, true)
  assert.deepEqual(ui.messages, ["error"])
})

test("Una respuesta tardía no modifica los interruptores de otra sesión", async t => {
  let finish
  const ui = await mount(t, () => ({ data: null }), () => new Promise(resolve => { finish = resolve }))
  await ui.login("A")
  let pending
  act(() => { pending = ui.state.handleNotificationChange("sales", true) })
  assert.equal(ui.state.disabled, true)
  await ui.login("B")
  await act(async () => {
    finish({ data: { notifications_sales: true } })
    await pending
  })
  assert.equal(ui.state.notifications.sales, false)
  assert.deepEqual(ui.messages, [])
})
