// Only used on a dedicated demo build. No real Supabase session or credentials.
import { format } from "date-fns"
import { getCurrentDatePeru } from "./date-utils"

const company = { id: "demo", name: "Andes Demo", code: "AND", color: "#354d91" }
const departments = ["Recepción", "Logística", "Contabilidad", "Compras", "Gerencia", "Sistemas"].map((name, i) => ({
  id: "00000000-0000-4000-8000-00000000000" + i, name, company_id: company.id,
  color: ["#2563eb", "#059669", "#9333ea", "#b45309", "#be123c", "#0369a1"][i], is_active: true
}))
export const guest = {
  id: "guest", full_name: "Andrea Demo", email: "demo@example.invalid", role: "supervisor",
  department_id: departments[0].id, departments: departments[0], company_id: company.id, is_active: true
}
type Row = Record<string, any>
type Tables = Record<string, Row[]>
// Route indices refer to the departments above. Every case passes through Recepción.
const cases: [string, string, number, number[], string][] = [
  ["Solicitud de materiales", "pending", 1, [1, 0], "Reponer etiquetas térmicas y sobres para los despachos de la semana."],
  ["Factura de suministros", "in_progress", 3, [0, 1, 2], "Validar la entrega de 48 cajas contra la orden OC-284."],
  ["Informe de inventario", "completed", 5, [0, 1, 4], "Cierre del conteo de la sede Sur. Se conciliaron dos diferencias."],
  ["Licencias de diseño", "pending", 6, [5, 3, 0], "Falta la conformidad para renovar ocho licencias anuales."],
  ["Reposición de lectores QR", "in_progress", 4, [0, 5, 3], "Comparar las propuestas de dos proveedores para almacén."],
  ["Viáticos de supervisión", "completed", 8, [0, 4, 2], "Rendición de la visita a la sede de Arequipa."],
  ["Devolución de mercadería", "pending", 2, [1, 0], "Registrar la devolución parcial del despacho 452 por embalaje dañado."],
  ["Contrato de transporte", "in_progress", 7, [3, 0, 4], "Evaluar la ampliación de la ruta Lima–Ica para entregas semanales."],
  ["Acta de capacitación", "completed", 9, [0, 5, 4], "Constancia del taller sobre trazabilidad con códigos QR."],
  ["Mantenimiento de impresoras", "pending", 5, [5, 0], "Coordinar la visita técnica para dos equipos sin conexión."],
  ["Conciliación de pagos", "in_progress", 3, [0, 2], "Revisar tres comprobantes pendientes del cierre semanal."],
  ["Orden de mobiliario", "completed", 11, [0, 3, 1], "Entrega de seis estaciones de trabajo para la sede Norte."],
  ["Solicitud de cotización", "pending", 1, [4, 0], "Solicitar precios para la digitalización del archivo central."],
  ["Cambio de proveedor", "in_progress", 4, [0, 3, 4], "Revisar condiciones y plazos del nuevo servicio de mensajería."],
  ["Nota de crédito", "completed", 10, [0, 1, 2], "Ajuste por la devolución de doce unidades del lote 806."],
  ["Renovación de seguros", "pending", 3, [4, 0], "Incorporar el anexo de cobertura de los vehículos de reparto."],
  ["Traslado de equipos", "in_progress", 2, [0, 5, 1], "Preparar cinco portátiles para el equipo de distribución."],
  ["Presupuesto de operaciones", "completed", 14, [0, 2, 4], "Presupuesto trimestral aprobado para las dos sedes."],
]

function seed(): Tables {
  const now = Date.now()
  const ago = (hours: number) => new Date(now - hours * 3600000).toISOString()
  const today = getCurrentDatePeru()
  const localDay = format(now, "yyyy-MM-dd")
  const names = ["Mateo Luna", "Nora Vega", "Leo Cárdenas", "Lucía Prado", "Diego Vera",
    "Inés Salas", "Gabriel Ríos", "Ana Soto", "Bruno Paredes", "Valeria Paz", "Julia Torres"]
  const profiles = [guest, ...names.map((full_name, index) => {
    const area = departments[(index + 1) % departments.length]
    return { ...guest, id: "staff-" + index, full_name, email: "equipo" + index + "@example.invalid",
      role: "user", department_id: area.id, departments: area }
  })]
  const movements: Row[] = []
  const documents = cases.map(([title, status, days, route, description], i) => {
    const id = crypto.randomUUID()
    const created_at = ago(days * 24 - i)
    route.forEach((area, step) => {
      const previous = route[Math.max(0, step - 1)]
      const owner = profiles[previous + (i % 2) * departments.length]
      movements.push({
        id: id + "-" + step, document_id: id, moved_by: owner.id,
        from_department_id: departments[previous].id, to_department_id: departments[area].id,
        created_at: ago(days * 24 - i - step * 6),
        notes: step === 0 ? "Registro de expediente" : "Derivado a " + departments[area].name + ". " + description,
      })
    })
    return { id, title, description, status, created_at, updated_at: movements[movements.length - 1].created_at,
      document_number: "AND-" + String(i + 1).padStart(3, "0"), company_id: company.id,
      created_by: profiles[route[0] + (i % 2) * departments.length].id,
      current_department_id: departments[route[route.length - 1]].id }
  })
  const personal = { user_id: guest.id, company_id: company.id }
  const news = [
    ["Inventario de la sede Sur", "El conteo finalizó. Consulta el informe AND-003 antes de solicitar ajustes de existencias."],
    ["Nuevo circuito de compras", "Las cotizaciones deben incluir plazo de entrega y condiciones de garantía antes de pasar a Gerencia."],
    ["Taller de trazabilidad", "Sistemas publicó el acta AND-009 del taller de seguimiento documental."],
  ].map(([title, content], i) => ({ id: crypto.randomUUID(), title, content, published: true,
    company_id: company.id, created_by: profiles[i + 1].id, created_at: ago(2 + i * 24) }))
  const tasks = [
    ["Validar licencias de diseño", "urgent", "pending", 3],
    ["Coordinar visita técnica", "high", "pending", 9],
    ["Revisar devolución del despacho 452", "medium", "in_progress", 6],
    ["Conciliar la factura de suministros", "high", "in_progress", 1],
    ["Archivar acta de capacitación", "low", "completed", 8],
    ["Distribuir informe de inventario", "medium", "completed", 2],
  ].map(([title, priority, status, index], position) => ({
    id: "task-" + position, board_id: "today", title, priority, status, position,
    description: documents[Number(index)].document_number + " · " + documents[Number(index)].description,
    estimated_time: 15 + position * 5, created_by: guest.id, created_at: ago(8), updated_at: ago(1),
    completed_at: status === "completed" ? ago(1) : null,
  }))
  const calendar_events = tasks.map((task, i) => {
    const date = new Date(localDay + "T12:00:00Z")
    date.setUTCDate(date.getUTCDate() + [0, 1, 2, 0, -2, -1][i])
    return { ...personal, id: "event-" + i, title: task.title, description: task.description,
      event_date: date.toISOString().slice(0, 10), importance: "medium", category: "work",
      notification_sent: true, is_completed: task.status === "completed", created_at: ago(8) }
  })
  return {
    companies: [company], departments, profiles, documents, document_movements: movements, news,
    attendance: profiles.slice(0, 10).map((person, i) => ({
      id: "attendance-" + i, user_id: person.id, company_id: company.id, attendance_date: localDay,
      is_late: i === 4, check_in_time: localDay + (i === 4 ? "T08:26:00" : "T07:5" + i + ":00"),
      check_out_time: new Date(now).getHours() >= 18 ? localDay + "T17:45:00" : null,
    })),
    task_boards: [{ ...personal, id: "today", board_date: today, title: "Coordinación de recepción",
      status: "active", user_profile: guest, created_at: ago(8), updated_at: ago(1) }],
    tasks, calendar_events,
    notifications: documents.filter(doc => doc.status === "pending").map((doc, i) => ({
      ...personal, id: "alert-" + i, type: "document_moved", related_id: doc.id, title: doc.title,
      message: doc.document_number + " llegó a Recepción para su revisión.", read: i > 2, created_at: doc.updated_at,
    })),
  }
}

export const demoFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init)
  const { pathname, searchParams } = new URL(request.url)
  const denied = () => Response.json({message:"Operación no disponible en la demo"}, {status: 422})
  if (!pathname.startsWith("/rest/v1/") || typeof window === "undefined" || !sessionStorage.getItem("atlas-guest")) return denied()
  const payload = ["POST", "PATCH"].includes(request.method) ? await request.json() : null
  const db: Tables = JSON.parse(sessionStorage.getItem("atlas-data") || "null") ?? seed()
  if (pathname.endsWith("/rpc/generate_document_number")) return Response.json("AND-" + crypto.randomUUID().slice(0,8))
  const table = pathname.split("/").pop()!
  if (!Object.hasOwn(db,table)) return request.method === "GET" || request.method === "HEAD" ? Response.json([]) : denied()
  const dept = (id: string) => departments.find(area => area.id === id)
  function expand(row: Row): Row {
    if (table === "documents") return { ...row, profiles: db.profiles.find(person => person.id === row.created_by), departments:dept(row.current_department_id),
      companies:company, document_movements:db.document_movements.filter(move => move.document_id === row.id) }
    if (table === "document_movements") return { ...row, profiles: db.profiles.find(person => person.id === row.moved_by),
      documents:db.documents.find(doc => doc.id === row.document_id),
      from_departments:dept(row.from_department_id), to_departments:dept(row.to_department_id) }
    if (table === "news") return { ...row, profiles: db.profiles.find(person => person.id === row.created_by) }
    return row
  }
  let rows = db[table].filter(row => {
    for (const [key, filter] of searchParams) {
      if (!/^(eq|gte|lte|lt|gt)\./.test(filter)) continue
      const value = String(key.split(".").reduce((data, part) => data?.[part], expand(row)))
      if (filter.startsWith("lt.") && value >= filter.slice(3)) return false
      if (filter.startsWith("gt.") && value <= filter.slice(3)) return false
      if (filter.startsWith("eq.") && value !== filter.slice(3)) return false
      if (filter.startsWith("gte.") && value < filter.slice(4)) return false
      if (filter.startsWith("lte.") && value > filter.slice(4)) return false
    }
    return true
  })
  if (!["GET","HEAD"].includes(request.method)) {
    if (!["documents","document_movements","notifications","calendar_events","tasks","task_boards"].includes(table)) return denied()
    if (request.method === "POST") {
      rows = [payload].flat().map(item => ({...item, id:crypto.randomUUID(),created_at:new Date().toISOString()}))
      db[table].unshift(...rows)
    } else if (request.method === "PATCH") {
      rows.forEach(row => Object.assign(row,payload))
    } else if (request.method === "DELETE") {
      db[table] = db[table].filter(row => !rows.includes(row))
    } else return denied()
  }
  sessionStorage.setItem("atlas-data", JSON.stringify(db))
  const headers = {"content-range":"*/" + rows.length}
  if (request.method === "HEAD") return new Response(null,{headers})
  for (const order of (searchParams.get("order") || "").split(",").reverse()) {
    if (!order) continue
    const [field, direction] = order.split(".")
    rows.sort((a, b) => String(a[field]).localeCompare(String(b[field]), "es", { numeric: true }) * (direction === "desc" ? -1 : 1))
  }
  const result = rows.slice(0, Number(searchParams.get("limit") ?? rows.length)).map(expand)
  return Response.json(request.headers.get("accept")?.includes("vnd.pgrst.object") ? result[0] ?? null : result,{headers})
}
