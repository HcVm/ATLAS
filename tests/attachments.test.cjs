const test = require("node:test")
const assert = require("node:assert/strict")
const { persistAttachment } = require("../lib/attachment-retry.ts")

test("Un corte entre Storage y la tabla no vuelve a subir el adjunto", async () => {
  let uploads = 0
  const rows = []
  const table = {
    insert: async row => {
      rows.push(row)
      if (rows.length === 1) throw Error("sin conexión")
      return { error: { code: "23505" } }
    },
    select() { return this },
    eq(field, value) { assert.equal(rows[0][field], value); return this },
    maybeSingle: async () => ({ data: { id: "abc" } }),
  }
  const bucket = {
    upload: async () => { uploads++; return { error: null } },
    getPublicUrl: path => ({ data: { publicUrl: path } }),
  }
  const client = { storage: { from: () => bucket }, from: () => table }
  const file = new File(["demo"],"demo.pdf")
  const pending = new Set()
  const retry = () => persistAttachment(client,"mov","user",{id:"abc",file,type:"factura"},pending)
  await assert.rejects(retry(), /sin conexión/)
  await retry()
  assert.equal(uploads,1)
  assert.deepEqual(rows[0],rows[1])
  assert.equal(pending.size,0)
})

test("Un conflicto de Storage solo acepta el mismo contenido", async () => {
  let bytes = "otro"
  let inserts = 0
  const bucket = {
    upload: async () => ({ error: { statusCode: "409" } }),
    download: async () => ({ data: new Blob([bytes]) }),
    getPublicUrl: path => ({ data: { publicUrl: path } }),
  }
  const client = { storage: { from: () => bucket }, from: () => ({
    insert: async () => { inserts++; return {error:null} }
  }) }
  const file = new File(["demo"],"demo.pdf")
  const retry = () => persistAttachment(client,"mov","user",{id:"abc",file,type:"adjunto"},new Set())
  await assert.rejects(retry())
  assert.equal(inserts,0)
  bytes="demo"
  await retry()
  assert.equal(inserts,1)
})
