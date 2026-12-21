const test = require("node:test")
const assert = require("node:assert/strict")
const React = require("react")
const { act, create } = require("react-test-renderer")
const ts = require("typescript")
const { readFileSync } = require("node:fs")

// Montar los componentes reales con servicios locales, sin enviar archivos ni avisos.
function load(file, deps = {}, globals = {}) {
  const exports = {}
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
  }).outputText
  const libs = {
    react: React, "react/jsx-runtime": require("react/jsx-runtime"),
    "@/lib/auth-context": { useAuth: () => ({user:{id:"u",role:"admin",full_name:"Ana"}}) },
    sonner: {toast:{success(){},error(){},warning(){}}},
    "date-fns": {format:()=>"fecha"}, "date-fns/locale": {es:{}}, ...deps
  }
  new Function("exports","require",...Object.keys(globals),code)(exports,name=>{
    if (name in libs) return libs[name]
    if (name.startsWith("@/components/") || name==="lucide-react" || name==="./collection-note-form") {
      return new Proxy({}, {get:(_,key)=>key})
    }
    throw new Error(name)
  },...Object.values(globals))
  return exports
}

function client(run) {
  return {from(table){
    const calls = []
    const q = new Proxy({}, {get(_,key){
      if(key==="then") return (resolve,reject)=>Promise.resolve().then(()=>run(table,calls)).then(resolve,reject)
      return (...args)=>{calls.push([key,...args]);return q}
    }})
    return q
  }}
}

test("El tablero recorre 1203 entregas sin descargar historiales, archivos o ventas ajenas",async()=>{
  const offsets=[]
  const supabase=client((table,calls)=>{
    assert.equal(table,"deliveries")
    assert.match(calls[0][1],/sales!deliveries_sale_id_fkey!inner/)
    assert.doesNotMatch(calls[0][1],/delivery_documents|delivery_attachments|delivery_status_history/)
    assert.deepEqual(calls.slice(1,6),[
      ["eq","sales.company_id","A"],["neq","sales.sale_status","rechazada"],
      ["gte","sales.sale_date","2026-01-01"],["lt","sales.sale_date","2027-01-01"],["eq","sales.created_by","u"]
    ])
    const [,start,end]=calls.find(([op])=>op==="range")
    offsets.push(start)
    return {data:Array.from({length:Math.min(end+1,1203)-start},(_,i)=>({id:String(start+i)}))}
  })
  const {readBoard}=load("lib/logistics.ts",{"@/lib/supabase":{supabase}})
  const scope={company:"A",year:"2026",owner:"u"}
  const controller=new AbortController()
  const rows=await readBoard(scope,controller.signal)
  assert.equal(rows.length,1203)
  controller.abort()
  await assert.rejects(readBoard(scope,controller.signal),/abort/i)
  assert.deepEqual(offsets,[0,250,500,750,1000])
})

test("Detalle resuelve autores visibles una sola vez y edición pide adjuntos sin historial",async()=>{
  let authors=0
  const supabase=client((table,calls)=>{
    if(table==="profiles"){
      authors++
      assert.deepEqual(calls[1],["in","id",["a","b"]])
      return {data:[{id:"a",full_name:"Ana"}]}
    }
    assert.equal(table,"deliveries")
    if(calls[0][1].includes("delivery_attachments")){
      assert.doesNotMatch(calls[0][1],/delivery_status_history/)
      return {data:{id:"1",delivery_attachments:[]}}
    }
    return {data:{id:"1",delivery_status_history:["a","a",null,"b"].map(changed_by=>({changed_by}))}}
  })
  const {readDelivery}=load("lib/logistics.ts",{"@/lib/supabase":{supabase}})
  const read=edit=>readDelivery({company:"A",year:"2026"},"1",edit,new AbortController().signal)
  const detail=await read(false)
  assert.deepEqual(detail.delivery_status_history.map(h=>h.changed_by_user?.full_name),["Ana","Ana",undefined,undefined])
  assert.deepEqual((await read(true)).delivery_attachments,[])
  assert.equal(authors,1)
})

test("Una sola consulta de ruta alimenta el mapa y el guardado de la cotización",async t=>{
  const requests=[], rendered=[], updates=[], saved=[]
  const result={routes:[{overview_polyline:"abc",legs:[{distance:{value:12345},duration:{value:7200}}]}]}
  const window={google:{maps:{
    Map:class {},TravelMode:{DRIVING:"DRIVING"},UnitSystem:{METRIC:1},
    DirectionsRenderer:class {setMap(){} set(){} setDirections(data){rendered.push(data)}},
    DirectionsService:class {async route(req){requests.push(req); return result}}
  }}}
  const routes=load("lib/google-maps-utils.ts",{}, {window})
  const supabase=client((table,calls)=>{
    assert.equal(table,"quotations")
    updates.push(calls[0][1])
    return {data:{id:"q"}}
  })
  const Planner=load("components/quotations/route-planner.tsx",{
    "@/lib/google-maps-utils":routes,"@/lib/supabase":{supabase}
  },{window}).default
  let root
  await act(async()=>{root=create(React.createElement(Planner,{
    quotationId:"q",initialOrigin:"Lima",initialDestination:"Ica",onRouteSaved:(...args)=>saved.push(args)
  }),{createNodeMock:()=>({})})})
  t.after(()=>act(()=>root.unmount()))
  const button=label=>root.root.findAllByType("Button").find(b=>b.findAll(n=>n.children.includes(label)).length)
  await act(async()=>button("Calcular Ruta").props.onClick())
  assert.equal(requests.length,1)
  assert.equal(requests[0].origin,"Lima")
  assert.equal(rendered[0],result)
  assert.equal(updates.length,0)
  await act(async()=>button("Guardar Ruta").props.onClick())
  assert.equal(updates[0].route_distance_km,12.35)
  assert.equal(updates[0].route_duration_minutes,120)
  assert.deepEqual(saved,[["q",updates[0]]])
})

test("Seguimiento consulta cada pestaña solo al abrirla y reutiliza los datos",async t=>{
  const queries=[]
  const supabase=client(table=>{queries.push(table);return {data:[]}})
  const {CollectionDetailsModal}=load("components/collections/collection-details-modal.tsx",{"@/lib/supabase":{supabase}})
  let root
  await act(async()=>{root=create(React.createElement(CollectionDetailsModal,{
    open:true, collection:{id:"c",delivery_id:"d",sale_id:"s",collection_status:"pendiente",sales:{}}
  }))})
  t.after(()=>act(()=>root.unmount()))
  assert.deepEqual(queries,[])
  for (const tab of ["archivos","seguimiento","documentos","archivos","seguimiento"]) {
    await act(async()=>root.root.findByType("Tabs").props.onValueChange(tab))
  }
  assert.deepEqual(queries,["delivery_attachments","collection_notes","delivery_documents"])
})

test("Cobranzas no reinicia el estado actual ni repite un cambio obsoleto", async t => {
  const requests = []
  const supabase = client((table,calls) => {
    requests.push({table,calls})
    return {data:[]}
  })
  const {CollectionDetailsModal} = load("components/collections/collection-details-modal.tsx", {"@/lib/supabase":{supabase}})
  const events = []
  let root
  await act(async()=>{root=create(React.createElement(CollectionDetailsModal,{
    open:true, collection:{id:"c",delivery_id:"d",sale_id:"s",collection_status:"pendiente",status_start_date:"inicio",sales:{}},
    onRefresh:()=>events.push("refresh"),onOpenChange:open=>events.push(open)
  }))})
  t.after(()=>act(()=>root.unmount()))
  const status = name => root.root.findAllByType("Button").find(b=>b.children.includes(name))
  assert.equal(status("A ESPERA").props.disabled,true)
  const change = status("ROJO").props.onClick
  await act(async()=>{await Promise.all([change(),change()])})
  assert.equal(requests.length,1)
  assert.equal(requests[0].table,"collection_tracking")
  assert.deepEqual(requests[0].calls.filter(([method])=>method==="eq"),[
    ["eq","id","c"],["eq","sale_id","s"],["eq","collection_status","pendiente"],["eq","status_start_date","inicio"]
  ])
  assert.deepEqual(events,["refresh",false])
})

test("Adjuntos conserva todos los archivos al cargar varios y no repite la consulta al montar",async t=>{
  const files=[]
  const supabase=client((table,calls)=>{
    assert.equal(table,"delivery_attachments")
    assert.equal(calls[0][0],"insert")
    return {data:{...calls[0][1],id:calls[0][1].file_name}}
  })
  supabase.auth={getUser:async()=>({data:{user:{id:"user"}}})}
  supabase.storage={from:()=>({upload:async()=>({}),getPublicUrl:()=>({data:{publicUrl:"local"}})})}
  const {DeliveryAttachments}=load("components/deliveries/delivery-attachments.tsx",{"@/lib/supabase":{supabase}})
  let root
  await act(async()=>{root=create(React.createElement(DeliveryAttachments,{
    deliveryId:"d",attachments:[{id:"existing",file_name:"old"}],onAttachmentsChange:rows=>files.push(rows)
  }))})
  t.after(()=>act(()=>root.unmount()))
  assert.equal(files.length,0)
  await act(async()=>root.root.findByType("Input").props.onChange({target:{files:[{name:"a"},{name:"b"}]}}))
  assert.deepEqual(files[0].map(row=>row.id),["b","a","existing"])
})

for (const mode of ["doble confirmación","rechazo","actualización simultánea","ejercicio cerrado"]) {
  test("Comprobantes: "+mode, async t=>{
    const changes=[]
    const writes=[]
    const original={id:"v",file_name:"test",admin_confirmed:false,accounting_confirmed:false,status:"pending",
      notes:JSON.stringify({general_note:"texto"}),uploaded_at:"2026-01-01"}
    const fresh={...original,accounting_confirmed:true,notes:JSON.stringify({accounting_note:"ok"})}
    const supabase=client((table,calls)=>{
      assert.equal(table,"payment_vouchers")
      if(calls[0][0]==="select") return {data:fresh}
      assert.equal(calls[0][0],"update")
      assert.ok(calls.some(([op,key,value])=>op==="eq" && key==="sale_id" && value==="s"))
      assert.ok(calls.some(([op,key])=>op==="eq" && key==="admin_confirmed"))
      assert.ok(calls.some(([op,key])=>op==="eq" && key==="accounting_confirmed"))
      writes.push(calls[0][1])
      if(mode==="actualización simultánea") return {data:null}
      return {data:{...original,...changes.at(-1),...calls[0][1]}}
    })
    const Dialog=load("components/sales/payment-voucher-dialog.tsx",{
      "@/lib/supabase":{supabase},"@/lib/notifications":{createNotification:assert.fail}
    }).default
    function Screen(){
      const [voucher,set]=React.useState(original)
      return React.createElement(Dialog,{open:true,companyId:"A",readOnly:mode==="ejercicio cerrado",
        sale:{id:"s",sale_date:"2026-01-01",entity_name:"Ejemplo",total_sale:10,payment_vouchers:[voucher]},
        onVoucherUploaded:(id,v)=>{assert.equal(id,"s");changes.push(v);set(v)}
      })
    }
    let root
    await act(async()=>{root=create(React.createElement(Screen))})
    t.after(()=>act(()=>root.unmount()))
    const buttons=label=>root.root.findAllByType("Button").filter(b=>b.children.includes(label))
    if(mode==="ejercicio cerrado"){
      assert.equal(buttons("Confirmar").length+buttons("Rechazar").length,0)
      return
    }
    await act(async()=>buttons(mode==="rechazo"?"Rechazar":"Confirmar")[0].props.onClick())
    if(mode==="actualización simultánea"){
      assert.equal(writes.length,1)
      assert.equal(changes[0].notes,fresh.notes)
      assert.equal(changes[0].accounting_confirmed,true)
    }else if(mode==="rechazo"){
      assert.equal(changes[0].status,"rejected")
      assert.equal(buttons("Confirmar").length,0)
    }else{
      assert.equal(changes[0].status,"pending")
      assert.equal(changes[0].admin_confirmed,true)
      assert.equal(buttons("Confirmar").length,1)
      await act(async()=>buttons("Confirmar")[0].props.onClick())
      assert.equal(changes[1].status,"confirmed")
      assert.equal(JSON.parse(changes[1].notes).general_note,"texto")
    }
  })
}

test("Los adjuntos aceptan rutas privadas y URL antiguas de la misma entrega", () => {
  const { attachmentPath } = load("components/deliveries/delivery-attachments.tsx", {"@/lib/supabase": {}})
  const prefix = "https://example.org/storage/v1/object/public/delivery-attachments/"
  assert.equal(attachmentPath("a", "a/file.pdf"), "a/file.pdf")
  assert.equal(attachmentPath("a", prefix + "a/gu%C3%ADa.pdf"), "a/guía.pdf")
  for (const path of ["b/file.pdf", prefix + "b/file.pdf", prefix + "a/%2E%2E", "a/../b"]) {
    assert.throws(() => attachmentPath("a", path))
  }
})
