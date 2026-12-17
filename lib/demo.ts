// Only used on a dedicated demo build. No real Supabase session or credentials.
const company = { id: "demo", name: "Andes Demo", code: "AND", color: "#354d91" }
const departments = ["Recepción", "Logística", "Contabilidad"].map((name, i) => ({
  id: "00000000-0000-4000-8000-00000000000" + i, name, company_id: company.id,
  color: ["#2563eb", "#059669", "#9333ea"][i], is_active: true
}))
export const guest = {
  id: "guest", full_name: "Andrea Demo", email: "demo@example.invalid", role: "supervisor",
  department_id: departments[0].id, departments: departments[0], company_id: company.id, is_active: true
}
type Row = Record<string, any>
type Tables = Record<string, Row[]>
function seed(): Tables {
  const documents = ["Solicitud de materiales", "Factura de suministros", "Informe de inventario"].map((title,i) => ({
    id: "document-" + i, title, description: "Expediente de prueba de Andes Demo",
    document_number: "AND-00" + (i+1), status: ["pending","in_progress","completed"][i],
    created_by: guest.id, company_id: company.id, current_department_id: departments[i].id,
    created_at: new Date(Date.now() - i * 86400000).toISOString()
  }))
  return { companies:[company], departments, profiles:[guest], documents,
    document_movements: documents.map(doc => ({
      id: "move-" + doc.id, document_id: doc.id, from_department_id: guest.department_id,
      to_department_id: doc.current_department_id, moved_by: guest.id, created_at: doc.created_at,
      notes:"Registro de documento"
    })) }
}

export const demoFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init)
  const { pathname, searchParams } = new URL(request.url)
  const denied = () => Response.json({message:"Operación no disponible en la demo"}, {status: 422})
  if (!pathname.startsWith("/rest/v1/") || typeof window === "undefined" || !sessionStorage.getItem("atlas-guest")) return denied()
  const db: Tables = JSON.parse(sessionStorage.getItem("atlas-data") || "null") ?? seed()
  if (pathname.endsWith("/rpc/generate_document_number")) return Response.json("AND-" + crypto.randomUUID().slice(0,8))
  const table = pathname.split("/").pop()!
  if (!Object.hasOwn(db,table)) return request.method === "GET" || request.method === "HEAD" ? Response.json([]) : denied()
  const dept = (id: string) => departments.find(area => area.id === id)
  function expand(row: Row): Row {
    if (table === "documents") return { ...row, profiles: guest, departments:dept(row.current_department_id),
      companies:company, document_movements:db.document_movements.filter(move => move.document_id === row.id) }
    if (table === "document_movements") return { ...row, profiles:guest,
      documents:db.documents.find(doc => doc.id === row.document_id),
      from_departments:dept(row.from_department_id), to_departments:dept(row.to_department_id) }
    return row
  }
  let rows = db[table].filter(row => {
    for (const [key, filter] of searchParams) {
      const value = String(key.split(".").reduce((data, part) => data?.[part], expand(row)))
      if (filter.startsWith("eq.") && value !== filter.slice(3)) return false
      if (filter.startsWith("gte.") && value < filter.slice(4)) return false
      if (filter.startsWith("lte.") && value > filter.slice(4)) return false
    }
    return true
  })
  if (!["GET","HEAD"].includes(request.method)) {
    if (!["documents","document_movements"].includes(table)) return denied()
    if (request.method === "POST") {
      const data = await request.json()
      rows = [data].flat().map(item => ({...item, id:crypto.randomUUID(),created_at:new Date().toISOString()}))
      db[table].unshift(...rows)
    } else if (request.method === "PATCH") {
      const patch = await request.json()
      rows.forEach(row => Object.assign(row,patch))
    } else if (request.method === "DELETE") {
      db[table] = db[table].filter(row => !rows.includes(row))
    } else return denied()
  }
  sessionStorage.setItem("atlas-data", JSON.stringify(db))
  const headers = {"content-range":"*/" + rows.length}
  if (request.method === "HEAD") return new Response(null,{headers})
  const result = rows.slice(0, Number(searchParams.get("limit") ?? rows.length)).map(expand)
  return Response.json(request.headers.get("accept")?.includes("vnd.pgrst.object") ? result[0] ?? null : result,{headers})
}
