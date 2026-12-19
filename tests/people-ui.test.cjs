const test = require("node:test")
const assert = require("node:assert/strict")
const React = require("react")
const { act, create } = require("react-test-renderer")
const { readFileSync } = require("node:fs")
const ts = require("typescript")

function load(file, supabase) {
  const exports = {}
  const code = ts.transpileModule(readFileSync(file,"utf8"),{
    compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText
  new Function("exports","require",code)(exports,name=>{
    if (name==="react") return React
    assert.equal(name,"@/lib/supabase")
    return {supabase}
  })
  return exports
}

for (const kind of ["users","departments","personnel"]) {
  test(kind+" cancela resultados tardíos, reinicia la página y respeta la sesión",async t=>{
    const requests=[]
    const {useDirectory}=load("hooks/use-people.ts",{
      rpc(name,args){
        return {abortSignal:signal=>new Promise(resolve=>{
          requests.push({name,args,signal,finish:id=>resolve({data:{page:args.p_page,total:60,rows:[{id}]}})})
        })}
      }
    })
    let state,root
    function Screen({actor,company,term}){
      state=useDirectory(kind,actor,company,term,"on_leave")
      return null
    }
    const screen=(company,term="",actor="admin")=>React.createElement(Screen,{actor,company,term})
    await act(async()=>{root=create(screen("A"))})
    t.after(()=>act(()=>root.unmount()))
    assert.equal(requests[0].name,"atlas_"+kind+"_page")
    assert.equal(requests[0].args.p_status,kind==="personnel"?"on_leave":undefined)
    await act(async()=>requests[0].finish("A"))
    await act(async()=>state.pagination.onChange(2))
    assert.equal(requests[1].args.p_page,2)
    await act(async()=>root.update(screen("B")))
    assert.equal(requests[1].signal.aborted,true)
    assert.equal(state.rows.length,0)
    assert.equal(requests[2].args.p_page,1)
    await act(async()=>requests[2].finish("B"))
    await act(async()=>requests[1].finish("A"))
    assert.equal(state.rows[0].id,"B")
    await act(async()=>root.update(screen("B","a")))
    await act(async()=>root.update(screen("B","ana")))
    await act(async()=>new Promise(resolve=>setTimeout(resolve,350)))
    assert.equal(requests.length,4)
    assert.equal(requests[3].args.p_search,"ana")
    await act(async()=>requests[3].finish("B2"))
    await act(async()=>state.refresh())
    assert.equal(requests.length,5)
    await act(async()=>root.update(screen("B","ana",null)))
    assert.ok(requests[4].signal.aborted)
    assert.equal(state.rows.length,0)
    assert.equal(requests.length,5)
  })
}

test("Las comprobaciones de borrado usan las relaciones correctas y se detienen ante fallos",async()=>{
  const calls=[]
  let fail=false
  const {checkPeopleLinks}=load("lib/people-links.ts",{
    from(table){
      return {select:field=>({eq:(key,id)=>({limit:n=>{
        calls.push([table,key,id])
        assert.equal(field,"id")
        assert.equal(n,1)
        if(fail && table==="documents") return {error:Error("fallo"),data:null}
        return {data:table==="profiles"?[]:[{id:"1"}]}
      }})})}
    }
  })
  assert.deepEqual(await checkPeopleLinks("department","d"),{hasDocuments:true,hasRelated:false})
  assert.deepEqual(await checkPeopleLinks("user","u"),{hasDocuments:true,hasRelated:true})
  assert.deepEqual(calls,[
    ["documents","current_department_id","d"],["profiles","department_id","d"],
    ["documents","created_by","u"],["document_movements","moved_by","u"]
  ])
  fail=true
  await assert.rejects(checkPeopleLinks("department","d"),/verificar/)
  await assert.rejects(checkPeopleLinks("user","u"),/verificar/)
})
