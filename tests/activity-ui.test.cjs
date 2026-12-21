const test = require("node:test")
const assert = require("node:assert/strict")
const React = require("react")
const { act, create } = require("react-test-renderer")
const { readFileSync } = require("node:fs")
const ts = require("typescript")

function mountModule(file, modules, globals) {
  const exports = {}
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const deps = { react: React, "react/jsx-runtime": require("react/jsx-runtime"), ...modules }
  new Function("exports","require",...Object.keys(globals),code)(exports,name=>{
    assert.ok(name in deps, name)
    return deps[name]
  }, ...Object.values(globals))
  return exports
}

test("Chat cancela la sala anterior, combina historial y eventos y evita duplicados", async t => {
  const user = { id: "me" }
  const conversations = ["a","b"].map(id=>({ id, participants:[{user_id:"u", full_name:"Ana"}] }))
  const channels = {}
  let connected
  const requests = []
  const reads = []
  const supabase = {
    channel(name) {
      return {
        on(event, opts, handle) { channels[name] = handle; return this },
        subscribe(fn) { if (name === "chat_messages_me") connected = fn; return this },
        unsubscribe() { delete channels[name] }
      }
    }
  }
  const response = body=>({ ok:true, json:async()=>body })
  const fetch = async (url, options) => {
    if (url === "/api/chat/conversations") return response({conversations})
    if (url === "/api/chat/presence") return response({})
    if (url.endsWith("mark-read")) {
      reads.push(JSON.parse(options.body).conversation_id)
      return response({})
    }
    return new Promise(resolve=>requests.push({
      url, signal:options.signal, done:messages=>resolve(response({messages}))
    }))
  }
  const chat = mountModule("lib/chat-context.tsx", {
    "./auth-context":{useAuth:()=>({user})}, "./supabase":{supabase}
  }, { fetch, Audio:class {async play(){}}, window:{location:{pathname:"/chat"}},
    document:{hidden:false,addEventListener(){},removeEventListener(){}} })
  let state,root
  function Screen() { state = chat.useChat(); return null }
  await act(async()=>{root=create(React.createElement(chat.ChatProvider,null,React.createElement(Screen)))})
  t.after(()=>act(()=>root.unmount()))
  let a,b
  await act(async()=>{ a=state.selectConversation(conversations[0]) })
  await act(async()=>{ b=state.selectConversation(conversations[1]) })
  assert.ok(requests[0].signal.aborted)
  const message = { id:"50",sender_id:"u",conversation_id:"b", created_at:"2026-01-01" }
  const send = row=>channels.chat_messages_me({new: row})
  await act(async()=>{await send(message); await send(message)})
  assert.equal(state.messages.length,1)
  assert.equal(state.messages[0].sender.full_name,"Ana")
  await act(async()=>{
    requests[1].done(Array.from({length:50},(_,i)=>({...message,id:String(i+1)})))
    requests[0].done([{id:"unrelated"}])
    await Promise.all([a,b])
  })
  assert.equal(state.messages.length,50)
  assert.equal(state.hasOlderMessages,true)
  assert.ok(!reads.includes("a"))
  let older
  await act(async()=>{ older=state.loadMoreMessages() })
  assert.match(requests[2].url,/offset=50/)
  await act(async()=>{requests[2].done([{...message,id:"0"}]); await older})
  assert.equal(state.messages[0].id,"0")
  assert.equal(state.hasOlderMessages,false)
  await act(async()=>{await send({...message,conversation_id:"a",id:"51",sender_id:"me"})})
  assert.equal(state.unreadTotal,0)
  await act(async()=>{await send({...message,conversation_id:"a",id:"52"})})
  assert.equal(state.unreadTotal,1)
  assert.equal(requests.length,3)
  await act(async () => {
    connected("CHANNEL_ERROR")
    connected("SUBSCRIBED")
  })
  assert.match(requests[3].url, /conversation_id=b&offset=0/)
  await act(async () => {
    await send({ ...message, id: "live" })
    requests[3].done([{ ...message, id: "50" }, { ...message, id: "missed" }])
  })
  assert.deepEqual(state.messages.map(m => m.id), ["50", "missed", "live"])
  await act(async () => {
    connected("TIMED_OUT")
    connected("SUBSCRIBED")
  })
  await act(async () => {
    requests[4].done(Array.from({length:50}, (_,i) => ({ ...message, id: "recent"+i })))
  })
  assert.equal(state.messages.length,50)
  assert.equal(state.hasOlderMessages,true)
})

test("Los borradores de chat aíslan salas, adjuntos y envíos tardíos", async t => {
  const { useChatDraft } = mountModule("hooks/use-chat-draft.ts", {}, {})
  let draft, root
  function Screen({room}) { draft = useChatDraft(room); return null }
  const show = room => React.createElement(Screen, {room})
  await act(async () => { root = create(show("a")) })
  t.after(() => act(() => root.unmount()))
  const file = new File(["a"], "prueba.txt")
  await act(async () => { draft.setMessageInput("primera"); draft.setAttachedFile(file) })
  const sentA = draft.sent
  await act(async () => root.update(show("b")))
  assert.equal(draft.messageInput, "")
  assert.equal(draft.attachedFile, null)
  await act(async () => draft.setMessageInput("segunda"))
  await act(async () => root.update(show("a")))
  assert.equal(draft.messageInput, "primera")
  assert.equal(draft.attachedFile, file)
  await act(async () => draft.setMessageInput("actualizada"))
  await act(async () => sentA())
  assert.equal(draft.messageInput, "actualizada")
  const updated = draft.sent
  await act(async () => root.update(show("b")))
  await act(async () => updated())
  assert.equal(draft.messageInput, "segunda")
  await act(async () => root.update(show("a")))
  assert.equal(draft.attachedFile, null)
})

test("Campana agrupa eventos, omite el sondeo en segundo plano y libera la suscripción", async t=>{
  let count=0, listener, poll, pending, root
  const document = { hidden:false, addEventListener(){}, removeEventListener(){} }
  const channel = { on(event,opts,fn){listener=fn;return this},subscribe(){return this} }
  const { NotificationBadge } = mountModule("components/notifications/notification-badge.tsx", {
    "@/lib/auth-context":{useAuth:()=>({user:{id:"user",role:"admin"}})},
    "@/lib/company-context":{useCompany:()=>({selectedCompany:{id:"A"}})},
    "@/lib/notifications":{async getUnreadNotificationsCount(user,company){
      assert.equal(company,"A"); return ++count
    }},
    "@/lib/supabase":{supabase:{channel:()=>channel,removeChannel(){listener=null}}},
    "lucide-react":{Bell:"i"}, "@/components/ui/button":{Button:"button"},
    "@/components/ui/badge":{Badge:"span"}, "./notification-dropdown":{NotificationDropdown:"aside"},
    "@/components/ui/dropdown-menu":{DropdownMenu:"menu",DropdownMenuTrigger:"div",DropdownMenuContent:"section"}
  }, { document, window:document, setInterval:fn=>{poll=fn;return 1}, clearInterval(){},
    setTimeout:fn=>{pending=fn;return 1},clearTimeout(){} })
  await act(async()=>{root=create(React.createElement(NotificationBadge))})
  assert.equal(count,1)
  assert.equal(root.root.findAllByType("aside").length,0)
  document.hidden=true
  poll()
  assert.equal(pending,undefined)
  document.hidden=false
  await act(async()=>{listener();listener();listener();pending()})
  assert.equal(count,2)
  await act(async()=>root.root.findByType("menu").props.onOpenChange(true))
  await act(async()=>{listener();pending()})
  assert.equal(count,2)
  assert.equal(root.root.findAllByType("aside").length,1)
  await act(async()=>root.unmount())
  assert.equal(listener,null)
})

test("La reconexión notifica una vez por lote y la presencia sigue la pestaña", async t => {
  const visible = []
  const listeners = {}
  const user = { id: "reader" }
  const events = {}
  let sounds = 0
  let inbox = [{ id: "room", participants: [], unread_count: 0 }]
  const browser = {
    addEventListener(name, fn) { (listeners[name] ??= new Set()).add(fn) },
    removeEventListener(name, fn) { listeners[name].delete(fn) },
    hidden: false, location: { pathname: "/dashboard" },
  }
  const fire = event => act(async () => {
    await Promise.all([...listeners[event]].map(listener => listener()))
  })
  const supabase = {
    channel(name) {
      return {
        on(event, opts, fn) { events[name] = fn; return this },
        subscribe() { return this }, unsubscribe() {},
        track() { visible.push(true) }, untrack() { visible.push(false) },
      }
    },
  }
  const module = mountModule("lib/chat-context.tsx", {
    "./auth-context": { useAuth: () => ({ user }) }, "./supabase": { supabase },
  }, {
    fetch: async () => ({ ok: true, json: async () => ({ conversations: inbox }) }),
    Audio: class { async play() { sounds++ } }, window: browser, document: browser,
  })
  let root, state
  function Screen() { state = module.useChat(); return null }
  await act(async () => { root = create(React.createElement(module.ChatProvider, null, React.createElement(Screen))) })
  t.after(() => act(() => root.unmount()))
  browser.hidden = true
  await fire("visibilitychange")
  browser.hidden = false
  await fire("visibilitychange")
  assert.deepEqual(visible, [false, true])
  const last = { id: "missed", sender_id: "other", conversation_id: "room", created_at: "2026-12-20" }
  inbox = [{ ...inbox[0], unread_count: 2, last_message: last }]
  await fire("online")
  await fire("online")
  await act(async () => events.chat_messages_reader({ new: last }))
  assert.equal(sounds, 1)
  assert.equal(state.unreadTotal, 2)
  await act(async () => events.chat_messages_reader({ new: { ...last, id: "fresh" } }))
  assert.equal(sounds, 2)
  assert.equal(state.unreadTotal, 3)
})

test("El mantenimiento del chat rechaza solicitudes sin credencial antes de consultar la base", async () => {
  const route = mountModule("app/api/chat/cleanup/route.ts", {
    "next/server": { NextResponse: Response },
    "@/lib/supabase-admin": { supabaseAdmin: {} },
    "@/lib/automation-engine": { isAuthorizedAutomationRequest: opts => !!opts.authorizationHeader },
  }, { process: { env: {} } })
  for (const method of ["GET", "POST"]) {
    const result = await route[method](new Request("https://example.org/api/chat/cleanup", { method }))
    assert.equal(result.status, 401)
  }
})
