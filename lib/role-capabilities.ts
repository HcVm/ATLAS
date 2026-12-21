export type WorkspaceProfile =
  | "gerencia"
  | "comercial"
  | "logistica"
  | "cobranza"
  | "jefatura"
  | "rrhh_soporte"
  | "general"

export interface QuickAction {
  id: string
  label: string
  description: string
  href: string
  badge?: string
  keywords: string[]
}

export interface WorkspaceSummary {
  profile: WorkspaceProfile
  title: string
  subtitle: string
  focusQueue: string
  actions: QuickAction[]
}

export const DELIVERY_STATUS_LABELS: Record<string, string> = {
  pending: "Entrega Pendiente",
  preparing: "En Preparación",
  shipped: "Enviado",
  delivered: "Entregado",
  signed_guide: "Guía Firmada",
  cancelled: "Cancelado",
}

export function getDeliveryStatusLabel(status?: string | null): string {
  if (!status) return "Sin estado"
  return DELIVERY_STATUS_LABELS[status] ?? status
}

export const SALE_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  in_progress: "En proceso",
  delivered: "Entregada",
  completed: "Completada",
  paid: "Pagada",
  cancelled: "Cancelada",
  rejected: "Rechazada",
}

export function getSaleStatusLabel(status?: string | null): string {
  if (!status) return "Sin estado"
  return SALE_STATUS_LABELS[status] ?? status
}

export function normalizeDepartment(name?: string | null): string {
  if (!name) return ""
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
}

function matchesExactDepartment(normalizedDept: string, candidates: string[]): boolean {
  if (!normalizedDept) return false
  return candidates.some((candidate) => normalizeDepartment(candidate) === normalizedDept)
}

export function matchesDepartment(
  departmentName?: string | null,
  allowedDepartments: string[] = [],
): boolean {
  const normalizedDept = normalizeDepartment(departmentName)
  if (!normalizedDept) return false
  return allowedDepartments.some((candidate) => {
    const normalizedCandidate = normalizeDepartment(candidate)
    if (!normalizedCandidate) return false
    return (
      normalizedDept === normalizedCandidate ||
      normalizedDept.includes(normalizedCandidate) ||
      normalizedCandidate.includes(normalizedDept)
    )
  })
}

export interface RoleDepartmentAccessOptions {
  roles?: string[]
  departments?: string[]
  excludeDepartments?: string[]
}

export function hasRoleAndDepartmentAccess(
  role: string | null | undefined,
  departmentName: string | null | undefined,
  options: RoleDepartmentAccessOptions = {},
): boolean {
  if (!role) return false
  if (options.roles && !options.roles.includes(role)) return false
  if (role === "admin" || role === "supervisor") return true

  const normalizedDept = normalizeDepartment(departmentName)
  const hasExactAllowed =
    Boolean(options.departments?.length) &&
    matchesExactDepartment(normalizedDept, options.departments ?? [])

  if (options.excludeDepartments?.length && normalizedDept) {
    const isExactExcluded = matchesExactDepartment(normalizedDept, options.excludeDepartments)
    const isPartialExcluded =
      !hasExactAllowed && matchesDepartment(normalizedDept, options.excludeDepartments)
    if (isExactExcluded || isPartialExcluded) return false
  }

  if (options.departments) {
    return matchesDepartment(normalizedDept, options.departments)
  }

  return true
}

export interface CommercialPermissions {
  isAdminOrSupervisor: boolean
  isAcuerdosMarco: boolean
  hasSalesAccess: boolean
  canViewAllSales: boolean
  canEditSales: boolean
  canGenerateLots: boolean
  hasQuotationsAccess: boolean
  canViewAllQuotations: boolean
  canReviewSentQuotations: boolean
  canAccessCollections: boolean
  canEditDeliveryStatus: boolean
  canAccessManualOps: boolean
  canAccessCrm: boolean
  canAccessFinance: boolean
  canAccessSupplyChain: boolean
  canAccessCommercialIntelligence: boolean
  canAccessAutomation: boolean
}

export function getProductPermissions(role?: string | null, department?: string | null) {
  const privileged = role === "admin" || role === "supervisor"
  const dept = normalizeDepartment(department)
  const canView = privileged || (role === "user" && matchesExactDepartment(dept, [
    "almacen", "contabilidad", "operaciones", "acuerdos marco", "acuerdos",
    "administracion", "ventas", "gerencia logistica", "jefatura de ventas",
  ]))
  return { canView, canEdit: canView && (privileged || dept !== "ventas") }
}

export function getCommercialPermissions(
  role?: string | null,
  departmentName?: string | null,
): CommercialPermissions {
  const isAdminOrSupervisor = role === "admin" || role === "supervisor"
  const dept = normalizeDepartment(departmentName)
  const isAcuerdosMarco = matchesExactDepartment(dept, ["acuerdos marco", "acuerdos"])

  const hasSalesAccess =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, [
      "ventas",
      "administracion",
      "operaciones",
      "jefatura de ventas",
      "contabilidad",
      "acuerdos marco",
      "acuerdos",
    ])
  const canViewAllSales =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, [
      "administracion",
      "operaciones",
      "jefatura de ventas",
      "contabilidad",
      "acuerdos marco",
      "acuerdos",
    ])
  const canEditSales =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, ["ventas", "administracion", "operaciones", "jefatura de ventas"])
  const canGenerateLots = isAdminOrSupervisor || isAcuerdosMarco
  const hasQuotationsAccess =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, ["ventas", "administracion", "operaciones", "jefatura de ventas"])
  const canViewAllQuotations =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, ["administracion", "operaciones", "jefatura de ventas"])
  const canReviewSentQuotations =
    isAdminOrSupervisor || matchesExactDepartment(dept, ["jefatura de ventas"])
  const canAccessCollections =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, [
      "contabilidad",
      "administracion",
      "cobranzas",
      "cobranza",
      "ventas",
      "operaciones",
    ])
  const canEditDeliveryStatus =
    isAdminOrSupervisor || matchesExactDepartment(dept, ["ventas"])
  const canAccessFinance =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, [
      "administracion",
      "contabilidad",
      "finanzas",
      "gerencia",
      "cobranzas",
      "cobranza",
      "jefatura de ventas",
    ])
  const canAccessSupplyChain =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, [
      "almacen",
      "logistica",
      "gerencia logistica",
      "compras",
      "operaciones",
      "administracion",
      "contabilidad",
      "jefatura de ventas",
      "acuerdos marco",
      "acuerdos",
    ])
  const canAccessCommercialIntelligence =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, [
      "ventas",
      "administracion",
      "operaciones",
      "jefatura de ventas",
      "acuerdos marco",
      "acuerdos",
      "gerencia",
      "contabilidad",
    ])
  const canAccessAutomation =
    isAdminOrSupervisor ||
    matchesExactDepartment(dept, [
      "gerencia",
      "administracion",
      "operaciones",
      "jefatura de ventas",
      "contabilidad",
      "logistica",
      "almacen",
      "gerencia logistica",
    ])

  return {
    isAdminOrSupervisor,
    isAcuerdosMarco,
    hasSalesAccess,
    canViewAllSales,
    canEditSales,
    canGenerateLots,
    hasQuotationsAccess,
    canViewAllQuotations,
    canReviewSentQuotations,
    canAccessCollections,
    canEditDeliveryStatus,
    canAccessManualOps: hasSalesAccess,
    canAccessCrm: hasQuotationsAccess,
    canAccessFinance,
    canAccessSupplyChain,
    canAccessCommercialIntelligence,
    canAccessAutomation,
  }
}

export function resolveWorkspaceProfile(
  role?: string | null,
  departmentName?: string | null,
): WorkspaceProfile {
  if (role === "admin") return "gerencia"

  const dept = normalizeDepartment(departmentName)
  if (
    dept.includes("ventas") ||
    dept.includes("comercial") ||
    dept.includes("acuerdos marco")
  ) {
    return "comercial"
  }
  if (
    dept.includes("almacen") ||
    dept.includes("logistica") ||
    dept.includes("despacho") ||
    dept.includes("operaciones")
  ) {
    return "logistica"
  }
  if (
    dept.includes("cobranza") ||
    dept.includes("contabilidad") ||
    dept.includes("finanzas") ||
    dept.includes("administracion")
  ) {
    return "cobranza"
  }
  if (
    dept.includes("recursos humanos") ||
    dept.includes("rrhh") ||
    dept.includes("rr. hh.") ||
    dept.includes("tecnologia") ||
    dept.includes("soporte")
  ) {
    return "rrhh_soporte"
  }

  if (role === "supervisor") return "jefatura"
  return "general"
}

const WORKSPACES: Record<WorkspaceProfile, WorkspaceSummary> = {
  gerencia: {
    profile: "gerencia",
    title: "Centro de Control de Gerencia",
    subtitle: "Supervisión integral de ventas, entregas, cobranza y operación.",
    focusQueue: "Prioriza excepciones, cartera abierta y entregas críticas de la empresa activa.",
    actions: [
      { id: "sales", label: "Ventas y Pedidos", description: "Seguimiento anual y comprobantes", href: "/sales", keywords: ["ventas", "pedidos", "ocam", "siaf"] },
      { id: "finance", label: "Rentabilidad y Finanzas", description: "Margen real, cartera y flujo de caja", href: "/finance", keywords: ["finanzas", "rentabilidad", "margen", "cartera", "flujo de caja"] },
      { id: "kanban", label: "Tablero de Entregas", description: "Estado operativo y guías firmadas", href: "/sales/kanban", keywords: ["entregas", "kanban", "despacho", "guia"] },
      { id: "collections", label: "Cobranzas", description: "Cartera abierta de todos los años", href: "/collections", keywords: ["cobranza", "pagos", "cartera", "abono"] },
      { id: "statistics", label: "Estadísticas", description: "Indicadores y tendencias del periodo", href: "/statistics", keywords: ["estadisticas", "kpi", "reportes"] },
      { id: "open-data", label: "Datos Abiertos", description: "Oportunidades y alertas de marca", href: "/open-data", keywords: ["datos abiertos", "peru compras", "rankings"] },
    ],
  },
  comercial: {
    profile: "comercial",
    title: "Espacio Comercial y Acuerdos Marco",
    subtitle: "Seguimiento ágil desde la oportunidad hasta la venta.",
    focusQueue: "Atiende cotizaciones activas, oportunidades de Perú Compras y clientes sin seguimiento.",
    actions: [
      { id: "quotations", label: "Cotizaciones", description: "Prepara, duplica y genera PDFs", href: "/quotations", keywords: ["cotizaciones", "proforma", "pdf"] },
      { id: "intelligence", label: "Inteligencia Comercial", description: "Win rate, embudo y precios Perú Compras", href: "/sales/intelligence", keywords: ["inteligencia", "conversion", "win rate", "embudo", "precios", "mercado"] },
      { id: "crm", label: "CRM de Clientes", description: "Último seguimiento y cartas", href: "/sales/crm", keywords: ["crm", "clientes", "entidades", "seguimiento"] },
      { id: "sales", label: "Mis Ventas", description: "Pedidos confirmados y comprobantes", href: "/sales", keywords: ["ventas", "pedidos", "ocam"] },
      { id: "kanban", label: "Despachos", description: "Estado de entrega de tus pedidos", href: "/sales/kanban", keywords: ["despachos", "entregas", "kanban"] },
      { id: "open-data-alerts", label: "Alertas de Marca", description: "Órdenes recientes por revisar", href: "/open-data/brand-alerts", keywords: ["alertas", "marca", "peru compras"] },
      { id: "open-data-rankings", label: "Rankings", description: "Precios y tendencias de mercado", href: "/open-data/rankings", keywords: ["rankings", "precios", "mercado"] },
    ],
  },
  logistica: {
    profile: "logistica",
    title: "Espacio de Logística y Almacén",
    subtitle: "Control de existencias, lotes, series y entregas.",
    focusQueue: "Revisa entregas pendientes de hoy, stock mínimo y series listas para despacho.",
    actions: [
      { id: "kanban", label: "Tablero de Entregas", description: "Avanza estados y guías firmadas", href: "/sales/kanban", keywords: ["entregas", "kanban", "despacho"] },
      { id: "inventory", label: "Inventario", description: "Movimientos, ingresos y salidas", href: "/warehouse/inventory", keywords: ["inventario", "kardex", "movimientos"] },
      { id: "supply-chain", label: "Compras y Logística", description: "Disponible prometible, faltantes y proveedores", href: "/warehouse/supply-chain", keywords: ["compras", "proveedores", "logistica", "disponible", "reservas", "faltantes"] },
      { id: "products", label: "Productos", description: "Stock disponible y códigos", href: "/warehouse/products", keywords: ["productos", "stock", "catalogo"] },
      { id: "lots", label: "Lotes y Series", description: "Trazabilidad de unidades", href: "/warehouse/lots-serials", keywords: ["lotes", "series", "trazabilidad"] },
      { id: "labels", label: "Etiquetado", description: "Impresión de stickers y QR", href: "/warehouse/etiquetado", keywords: ["etiquetas", "stickers", "qr"] },
      { id: "warehouse", label: "Resumen de Almacén", description: "Alertas de stock bajo", href: "/warehouse", keywords: ["almacen", "resumen"] },
    ],
  },
  cobranza: {
    profile: "cobranza",
    title: "Espacio de Cobranza y Contabilidad",
    subtitle: "Cartera abierta, comprobantes y cierre documental.",
    focusQueue: "Prioriza guías firmadas pendientes de cobro, abonos y documentación faltante.",
    actions: [
      { id: "collections", label: "Cobranzas", description: "Abiertas de todos los ejercicios", href: "/collections", keywords: ["cobranza", "cartera", "pagos"] },
      { id: "finance", label: "Rentabilidad y Finanzas", description: "Bloqueo documental, mora y margen", href: "/finance", keywords: ["finanzas", "rentabilidad", "margen", "cartera", "dso"] },
      { id: "sales", label: "Ventas y Comprobantes", description: "Revisión de vouchers y facturas", href: "/sales", keywords: ["ventas", "comprobantes", "vouchers"] },
      { id: "documents", label: "Documentos", description: "Seguimiento y semáforo por área", href: "/documents", keywords: ["documentos", "tramites"] },
      { id: "kanban", label: "Guías Firmadas", description: "Entregas listas para cobro", href: "/sales/kanban", keywords: ["guias", "firmada", "entregas"] },
      { id: "manual-ops", label: "Cartas CCI Manuales", description: "Documentos bancarios rápidos", href: "/manual-operations", keywords: ["cci", "manual", "banco"] },
    ],
  },
  jefatura: {
    profile: "jefatura",
    title: "Espacio de Jefatura y Aprobaciones",
    subtitle: "Control del equipo, aprobaciones y seguimiento operativo.",
    focusQueue: "Revisa solicitudes pendientes, tareas vencidas y avance de tu empresa.",
    actions: [
      { id: "approvals", label: "Aprobaciones", description: "Solicitudes en espera de decisión", href: "/requests/approvals", keywords: ["aprobaciones", "solicitudes"] },
      { id: "automation", label: "Automatización e IA", description: "Acciones prioritarias y copiloto operativo", href: "/automation", keywords: ["automatizacion", "ia", "copiloto", "alertas", "prioridades"] },
      { id: "supervision", label: "Supervisión", description: "Productividad y alertas del equipo", href: "/supervision", keywords: ["supervision", "equipo", "alertas"] },
      { id: "tasks", label: "Pizarrones de Tareas", description: "Actividades del día", href: "/tasks", keywords: ["tareas", "pizarron"] },
      { id: "documents", label: "Documentos", description: "Pendientes y urgentes por área", href: "/documents", keywords: ["documentos", "urgentes"] },
      { id: "sales", label: "Ventas", description: "Seguimiento comercial de la empresa", href: "/sales", keywords: ["ventas", "comercial"] },
    ],
  },
  rrhh_soporte: {
    profile: "rrhh_soporte",
    title: "Espacio de RR. HH. y Soporte",
    subtitle: "Atención interna, asistencia, tickets y solicitudes.",
    focusQueue: "Atiende tickets sin asignar, incidencias de asistencia y solicitudes en trámite.",
    actions: [
      { id: "hr", label: "Panel de RR. HH.", description: "Indicadores diarios y documentos", href: "/hr", keywords: ["rrhh", "recursos humanos"] },
      { id: "attendance", label: "Asistencia", description: "Marcaciones, tardanzas y reportes", href: "/attendance", keywords: ["asistencia", "tardanzas"] },
      { id: "personnel", label: "Personal", description: "Directorio y expedientes", href: "/hr/personnel", keywords: ["personal", "empleados"] },
      { id: "support", label: "Soporte Técnico", description: "Tickets abiertos y asignación", href: "/support", keywords: ["soporte", "tickets"] },
      { id: "requests-admin", label: "Gestión de Solicitudes", description: "Revisión y seguimiento", href: "/requests/admin", keywords: ["solicitudes", "permisos"] },
    ],
  },
  general: {
    profile: "general",
    title: "Accesos Rápidos del Día",
    subtitle: "Tus herramientas principales a un clic.",
    focusQueue: "Revisa tus documentos pendientes, tareas del día y solicitudes activas.",
    actions: [
      { id: "documents", label: "Documentos", description: "Consulta y deriva tus trámites", href: "/documents", keywords: ["documentos", "tramites"] },
      { id: "tasks", label: "Mis Tareas", description: "Pizarrón diario de actividades", href: "/tasks", keywords: ["tareas", "pizarron"] },
      { id: "requests", label: "Mis Solicitudes", description: "Permisos y requerimientos", href: "/requests", keywords: ["solicitudes", "permisos"] },
      { id: "attendance", label: "Asistencia", description: "Registro diario y calendario", href: "/attendance", keywords: ["asistencia", "marcacion"] },
      { id: "support", label: "Soporte", description: "Crea o sigue un ticket", href: "/support", keywords: ["soporte", "ticket"] },
      { id: "notifications", label: "Notificaciones", description: "Avisos recientes", href: "/notifications", keywords: ["notificaciones", "avisos"] },
    ],
  },
}

export function getWorkspaceSummary(profile: WorkspaceProfile): WorkspaceSummary {
  return WORKSPACES[profile] ?? WORKSPACES.general
}

export function getAccessibleModules(
  role?: string | null,
  departmentName?: string | null,
): QuickAction[] {
  const isAdmin = role === "admin"
  const isSupervisor = role === "supervisor"
  const dept = normalizeDepartment(departmentName)

  const canSales =
    isAdmin ||
    isSupervisor ||
    ["ventas", "comercial", "administracion", "operaciones", "jefatura de ventas", "contabilidad", "acuerdos marco"].some((d) =>
      dept.includes(d),
    )
  const canWarehouse =
    isAdmin ||
    isSupervisor ||
    ["almacen", "logistica", "operaciones", "despacho", "administracion"].some((d) => dept.includes(d))
  const canHR =
    isAdmin ||
    isSupervisor ||
    ["recursos humanos", "rrhh", "administracion"].some((d) => dept.includes(d))
  const canFinance = getCommercialPermissions(role, departmentName).canAccessFinance
  const canSupplyChain = getCommercialPermissions(role, departmentName).canAccessSupplyChain
  const canCommercialIntelligence = getCommercialPermissions(role, departmentName).canAccessCommercialIntelligence
  const canAutomation = getCommercialPermissions(role, departmentName).canAccessAutomation

  const modules: QuickAction[] = [
    { id: "mod-dashboard", label: "Inicio", description: "Panel principal y resumen", href: "/dashboard", keywords: ["inicio", "dashboard", "home"] },
    { id: "mod-documents", label: "Documentos", description: "Seguimiento y derivaciones", href: "/documents", keywords: ["documentos", "tramites", "qr"] },
    { id: "mod-tasks", label: "Tareas", description: "Pizarrones diarios", href: "/tasks", keywords: ["tareas", "pizarron"] },
    { id: "mod-attendance", label: "Asistencia", description: "Marcación y reportes", href: "/attendance", keywords: ["asistencia", "marcacion"] },
    { id: "mod-requests", label: "Solicitudes", description: "Permisos y requerimientos", href: "/requests", keywords: ["solicitudes", "permisos"] },
    { id: "mod-support", label: "Soporte", description: "Tickets de ayuda", href: "/support", keywords: ["soporte", "tickets"] },
    { id: "mod-calendar", label: "Calendario", description: "Eventos y recordatorios", href: "/calendar", keywords: ["calendario", "eventos"] },
    { id: "mod-news", label: "Noticias", description: "Comunicados internos", href: "/news", keywords: ["noticias", "comunicados"] },
    { id: "mod-chat", label: "Chat Interno", description: "Mensajes del equipo", href: "/chat", keywords: ["chat", "mensajes"] },
    { id: "mod-notifications", label: "Notificaciones", description: "Centro de avisos", href: "/notifications", keywords: ["notificaciones", "avisos"] },
  ]

  if (canSales || canCommercialIntelligence) {
    modules.push({
      id: "mod-sales-intelligence",
      label: "Inteligencia Comercial",
      description: "Embudo de conversión, win rate, CRM y precios Perú Compras",
      href: "/sales/intelligence",
      keywords: ["inteligencia", "conversion", "win rate", "embudo", "precios", "mercado", "oportunidades", "crm"],
    })
  }

  if (canSales) {
    modules.push(
      { id: "mod-sales", label: "Ventas", description: "Pedidos, comprobantes y estados", href: "/sales", keywords: ["ventas", "pedidos", "ocam", "siaf"] },
      { id: "mod-quotations", label: "Cotizaciones", description: "Ofertas comerciales y PDFs", href: "/quotations", keywords: ["cotizaciones", "proforma"] },
      { id: "mod-kanban", label: "Kanban de Entregas", description: "Despachos y guías firmadas", href: "/sales/kanban", keywords: ["kanban", "entregas", "despacho"] },
      { id: "mod-crm", label: "CRM de Clientes", description: "Entidades y seguimientos", href: "/sales/crm", keywords: ["crm", "clientes", "entidades"] },
      { id: "mod-collections", label: "Cobranzas", description: "Cartera y pagos", href: "/collections", keywords: ["cobranza", "cartera", "pagos"] },
      { id: "mod-open-data", label: "Datos Abiertos", description: "Rankings y alertas de marca", href: "/open-data", keywords: ["datos abiertos", "peru compras"] },
    )
  }

  if (canWarehouse) {
    modules.push(
      { id: "mod-warehouse", label: "Almacén Comercial", description: "Resumen y alertas de stock", href: "/warehouse", keywords: ["almacen", "stock"] },
      { id: "mod-inventory", label: "Inventario", description: "Movimientos y kárdex", href: "/warehouse/inventory", keywords: ["inventario", "movimientos", "kardex"] },
      { id: "mod-products", label: "Productos", description: "Catálogo comercial", href: "/warehouse/products", keywords: ["productos", "catalogo"] },
      { id: "mod-lots", label: "Lotes y Series", description: "Trazabilidad de series", href: "/warehouse/lots-serials", keywords: ["lotes", "series"] },
      { id: "mod-internal-wh", label: "Almacén Interno", description: "Equipos y activos fijos", href: "/warehouse/internal", keywords: ["almacen interno", "activos"] },
    )
  }

  if (canWarehouse || canSupplyChain) {
    modules.push({
      id: "mod-supply-chain",
      label: "Compras y Logística",
      description: "Disponible prometible (ATP), faltantes, proveedores y SLA",
      href: "/warehouse/supply-chain",
      keywords: ["compras", "proveedores", "logistica", "disponible", "reservas", "faltantes", "atp", "sla"],
    })
  }

  if (canFinance) {
    modules.push({
      id: "mod-finance",
      label: "Rentabilidad y Finanzas",
      description: "Margen real vs cotizado, cartera y flujo de caja",
      href: "/finance",
      keywords: ["finanzas", "rentabilidad", "margen", "cartera", "flujo de caja", "dso"],
    })
  }

  if (canAutomation) {
    modules.push({
      id: "mod-automation",
      label: "Automatización e IA",
      description: "Acciones prioritarias, copiloto operativo y cron jobs",
      href: "/automation",
      keywords: ["automatizacion", "ia", "copiloto", "alertas", "cron", "acciones", "prioridades", "asistente"],
    })
  }

  if (canHR) {
    modules.push(
      { id: "mod-hr", label: "Recursos Humanos", description: "Panel de personal", href: "/hr", keywords: ["rrhh", "personal"] },
      { id: "mod-personnel", label: "Directorio de Personal", description: "Fichas y expedientes", href: "/hr/personnel", keywords: ["personal", "empleados"] },
    )
  }

  if (isAdmin || isSupervisor) {
    modules.push(
      { id: "mod-supervision", label: "Supervisión", description: "Productividad y monitoreo", href: "/supervision", keywords: ["supervision", "monitoreo"] },
      { id: "mod-approvals", label: "Aprobaciones", description: "Bandeja de revisión", href: "/requests/approvals", keywords: ["aprobaciones", "revisar"] },
    )
  }

  if (isAdmin) {
    modules.push(
      { id: "mod-users", label: "Usuarios", description: "Cuentas y roles", href: "/users", keywords: ["usuarios", "roles"] },
      { id: "mod-departments", label: "Departamentos", description: "Áreas de la empresa", href: "/departments", keywords: ["departamentos", "areas"] },
      { id: "mod-statistics", label: "Estadísticas", description: "KPIs globales", href: "/statistics", keywords: ["estadisticas", "kpi"] },
    )
  }

  return modules
}
