const { readFileSync } = require("node:fs")
const ts = require("typescript")

function load(file, deps = {}, source = readFileSync(file, "utf8")) {
  const exports = {}
  const code = ts.transpileModule(source, {
    fileName: file, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText
  new Function("exports", "require", "console", code)(exports, name =>
    Object.hasOwn(deps, name) ? deps[name] : require(name), { ...console, log() {} })
  return exports
}

const lists = load("lib/list-reads.ts")
function client(run) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: "demo" } } }) },
    from(table) {
      const calls = []
      const builder = new Proxy({}, {
        get(_, method) {
          if (method === "then") return (resolve, reject) => Promise.resolve().then(() =>
            run(table, Object.fromEntries(calls), calls)).then(resolve, reject)
          return (...args) => { calls.push([method, args]); return builder }
        },
      })
      return builder
    },
  }
}

// Run the page's own initial effects with a local data adapter. No browser or hosted writes.
function initialRender(file, db, component, source) {
  const ui = new Proxy({}, { get: (_, name) => name })
  const effects = [], state = []
  const react = {
    useState(initial) {
      const index = state.push(initial) - 1
      return [initial, value => { state[index] = typeof value === "function" ? value(state[index]) : value }]
    },
    useEffect(fn) { effects.push(fn) },
  }
  const deps = {
    react, "react/jsx-runtime": require("react/jsx-runtime"),
    "@/lib/company-context": { useCompany: () => ({ selectedCompany: { id: "c" } }) },
    "@/lib/auth-context": { useAuth: () => ({ user: { id: "u", role: "admin" } }) },
    "@/lib/supabase": { supabase: db }, "@/lib/list-reads": lists,
    "@/lib/use-latest-read": { useLatestRead: () => () => new AbortController().signal },
    "next/navigation": { useParams: () => ({ id: "t" }), useRouter: () => ({}) },
    "next/link": ui, sonner: { toast: { error() {} } }, "framer-motion": { motion: ui },
    "lucide-react": ui, recharts: ui,
  }
  for (const name of ["card", "select", "avatar", "badge", "button", "progress", "input", "textarea", "separator", "workbench"]) {
    deps["@/components/ui/" + name] = ui
  }
  const render = load(file, deps, source)[component]
  return async () => {
    state.length = effects.length = 0
    render({})
    for (const effect of effects) effect()
    await new Promise(resolve => setImmediate(resolve))
    return state.slice()
  }
}


module.exports = { load, lists, client, initialRender }
