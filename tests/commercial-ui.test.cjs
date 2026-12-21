const test = require("node:test")
const assert = require("node:assert/strict")
const React = require("react")
const { create, act } = require("react-test-renderer")
const { readFileSync } = require("node:fs")
const ts = require("typescript")

// Monta el hook real. El doble permite resolver las respuestas fuera de orden.
for (const moduleName of ["sales","quotations"]) {
  test(moduleName + ": paginación, búsqueda y cambio de empresa no mezclan resultados", async t => {
    const requests = []
    const supabase = {
      rpc(name, args) {
        return { abortSignal: signal => new Promise(resolve => {
          requests.push({name,args,signal,done: id => resolve({data:{
            stages:{all:{amount:123,count:70}},rows:[{id}],page:args.p_page,total:70,stats:{amount:123}
          }})})
        }) }
      }
    }
    const exports = {}
    const code = ts.transpileModule(readFileSync("hooks/use-commercial-page.ts","utf8"), {
      compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
    }).outputText
    new Function("exports","require",code)(exports, name => {
      if (name==="react") return React
      assert.equal(name,"@/lib/supabase")
      return {supabase}
    })
    let state, root
    const base = {module:moduleName,companyId:"A",userId:"1",year:"2026",own:true}
    function Screen({scope,search}) {
      state=exports.useCommercialPage(scope,search)
      return null
    }
    const screen=(scope=base,search="")=>React.createElement(Screen,{scope,search})
    await act(async()=>{root=create(screen())})
    t.after(()=>act(()=>root.unmount()))
    assert.equal(requests.length,1)
    assert.equal(requests[0].name,"atlas_"+moduleName+"_page_v2")
    assert.equal(requests[0].args.p_own,true)
    await act(async()=>requests[0].done(1))
    await act(async()=>state.pagination.onChange(2))
    assert.equal(requests[1].args.p_page,2)
    assert.equal(requests[1].args.p_stage,"all")
    assert.equal(state.stats.amount,123)
    await act(async()=>root.update(screen({...base,companyId:"B"})))
    assert.ok(requests[1].signal.aborted)
    assert.equal(state.stats,undefined)
    assert.equal(requests[2].args.p_page,1)
    await act(async()=>requests[2].done(3))
    await act(async()=>requests[1].done(2))
    assert.equal(state.rows[0].id,3)
    await act(async()=>root.update(screen(base,"a")))
    await act(async()=>root.update(screen(base,"abc")))
    await act(async()=>new Promise(resolve=>setTimeout(resolve,350)))
    assert.equal(requests.length,5)
    assert.equal(requests[4].args.p_search,"abc")
    assert.equal(requests[4].args.p_page,1)
    await act(async()=>requests[4].done(4))
    await act(async()=>state.refresh())
    assert.equal(requests.length,6)
    await act(async()=>root.update(screen({...base,companyId:null})))
    assert.ok(requests[5].signal.aborted)
    assert.equal(state.rows.length,0)
    assert.equal(requests.length,6)
    await act(async()=>root.update(screen({...base,stage:"approved"})))
    assert.equal(requests.at(-1).args.p_stage,"approved")
    assert.equal(requests.at(-1).args.p_page,1)
  })
}
