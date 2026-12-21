"use client"

import { ClarityPageHeader } from "@/components/ui/clarity-header"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  FileText,
  CalendarDays,
  Users,
  Package,
  ShoppingCart,
  LifeBuoy,
  Newspaper,
  Building2,
  BarChart,
  Warehouse,
  MessageSquare,
  FileCheck,
  Briefcase,
  Monitor,
  Clock,
  ArrowRight,
  Database,
  CheckCircle,
  Settings,
} from "lucide-react"

const documentationSections = [
  {
    title: "Gestión de Documentos",
    description: "Guías para crear, subir, buscar y gestionar documentos en la plataforma.",
    icon: FileText,
    pages: [
      { title: "Crear un nuevo documento", href: "/documentation/documents/create-document" },
      { title: "Subir archivos adjuntos", href: "/documentation/documents/upload-attachments" },
      { title: "Buscar y filtrar documentos", href: "/documentation/documents/search-documents" },
      { title: "Generar códigos QR", href: "/documentation/documents/generate-qr" },
    ],
  },
  {
    title: "Uso del Calendario",
    description: "Cómo añadir, editar y gestionar eventos en el calendario de la plataforma.",
    icon: CalendarDays,
    pages: [
      { title: "Añadir un nuevo evento", href: "/documentation/calendar/add-event" },
      { title: "Editar y eliminar eventos", href: "/documentation/calendar/edit-delete-events" },
      { title: "Filtrar eventos por categoría", href: "/documentation/calendar/filter-by-category" },
    ],
  },
  {
    title: "Administración de Usuarios",
    description: "Procedimientos para la gestión de usuarios, roles y permisos.",
    icon: Users,
    pages: [
      { title: "Crear nuevas cuentas de usuario", href: "/documentation/users/create-user-accounts" },
      { title: "Asignar roles y departamentos", href: "/documentation/users/assign-roles-departments" },
      { title: "Restablecer contraseñas", href: "/documentation/users/reset-passwords" },
    ],
  },
  {
    title: "Gestión de Departamentos",
    description: "Cómo crear, editar y administrar los departamentos de la organización.",
    icon: Building2,
    pages: [{ title: "Crear un nuevo departamento", href: "/documentation/departments/create-new-department" }],
  },
  {
    title: "Almacén General",
    description: "Guías para gestionar productos, movimientos e inventario en el almacén principal.",
    icon: Package,
    pages: [
      { title: "Gestionar productos", href: "/documentation/warehouse/manage-products" },
      { title: "Seguimiento de movimientos", href: "/documentation/warehouse/track-movements" },
      { title: "Visualizar el inventario", href: "/documentation/warehouse/view-inventory" },
    ],
  },
  {
    title: "Almacén Interno",
    description: "Guías específicas para la gestión de productos y movimientos dentro del almacén interno.",
    icon: Warehouse,
    pages: [
      { title: "Gestionar productos internos", href: "/documentation/internal-warehouse/manage-internal-products" },
      {
        title: "Seguimiento de movimientos internos",
        href: "/documentation/internal-warehouse/track-internal-movements",
      },
      { title: "Visualizar inventario interno", href: "/documentation/internal-warehouse/view-internal-inventory" },
    ],
  },
  {
    title: "Ventas y Cotizaciones",
    description: "Procedimientos para crear ventas, generar cotizaciones y exportar datos.",
    icon: ShoppingCart,
    pages: [
      { title: "Crear una nueva venta", href: "/documentation/sales-quotations/create-sale" },
      { title: "Generar una cotización", href: "/documentation/sales-quotations/generate-quotation" },
      { title: "Exportar datos de ventas", href: "/documentation/sales-quotations/export-sales-data" },
    ],
  },
  {
    title: "Sistema de Soporte",
    description: "Cómo crear, gestionar y añadir comentarios a los tickets de soporte.",
    icon: LifeBuoy,
    pages: [
      { title: "Crear un ticket de soporte", href: "/documentation/support/create-support-ticket" },
      { title: "Gestionar tickets de soporte", href: "/documentation/support/manage-tickets" },
      { title: "Añadir comentarios a un ticket", href: "/documentation/support/add-ticket-comments" },
    ],
  },
  {
    title: "Noticias y Anuncios",
    description: "Guías para crear y visualizar publicaciones en el feed de noticias.",
    icon: Newspaper,
    pages: [
      { title: "Crear una nueva publicación", href: "/documentation/news/create-news-post" },
      { title: "Visualizar el feed de noticias", href: "/documentation/news/view-news-feed" },
    ],
  },
  {
    title: "Estadísticas de la Plataforma",
    description: "Accede y comprende las métricas clave y el rendimiento general del sistema.",
    icon: BarChart,
    pages: [
      { title: "Visualizar estadísticas del panel", href: "/documentation/statistics/view-dashboard-statistics" },
    ],
  },
  {
    title: "Chat Corporativo",
    description: "Guía para el uso del sistema de mensajería interna y colaboración.",
    icon: MessageSquare,
    pages: [{ title: "Uso del chat y grupos", href: "/documentation/chat/use-chat" }],
  },
  {
    title: "Solicitudes y Aprobaciones",
    description: "Gestión de solicitudes administrativas, permisos y flujos de aprobación.",
    icon: FileCheck,
    pages: [
      { title: "Crear una solicitud", href: "/documentation/requests/create-request" },
      { title: "Gestionar aprobaciones", href: "/documentation/requests/manage-approvals" },
    ],
  },
  {
    title: "Ventas Avanzadas y CRM",
    description: "Herramientas de seguimiento de clientes, Kanban de ventas y cobranzas.",
    icon: Briefcase,
    pages: [
      { title: "Gestión de oportunidades (CRM)", href: "/documentation/sales/crm-guide" },
      { title: "Tablero Kanban de entregas", href: "/documentation/sales/kanban-guide" },
      { title: "Gestión de cobranzas", href: "/documentation/collections/manage-collections" },
    ],
  },
  {
    title: "Activos Fijos",
    description: "Control, depreciación y seguimiento de activos fijos de la empresa.",
    icon: Monitor,
    pages: [
      { title: "Gestión de activos fijos", href: "/documentation/internal-warehouse/fixed-assets" },
    ],
  },
  {
    title: "Asistencia y Supervisión",
    description: "Control de asistencia de personal y herramientas de supervisión.",
    icon: Clock,
    pages: [
      { title: "Registro de asistencia", href: "/documentation/attendance/track-attendance" },
      { title: "Monitoreo Remoto y Alertas", href: "/documentation/supervision/remote-monitoring" },
    ],
  },
  {
    title: "Recursos Humanos",
    description: "Gestión de contratos, postulantes, pagos y legajos del personal.",
    icon: Users,
    pages: [
      { title: "Gestión de postulantes (ATS)", href: "/documentation/hr/applicant-tracking" },
      { title: "Administración de contratos", href: "/documentation/hr/contracts-management" },
      { title: "Generación de pagos", href: "/documentation/hr/payments-processing" },
      { title: "Control de vacaciones", href: "/documentation/hr/vacation-control" },
    ],
  },
  {
    title: "Datos Abiertos (Open Data)",
    description: "Análisis de mercado, alertas de marca y reportes PDF de Perú Compras.",
    icon: Database,
    pages: [
      { title: "Introducción y Fuentes", href: "/documentation/open-data/getting-started" },
      { title: "Gestión de Alertas de Marca", href: "/documentation/open-data/brand-alerts" },
      { title: "Análisis de Mercado y Rankings", href: "/documentation/open-data/market-analysis" },
    ],
  },
  {
    title: "Tareas y Productividad",
    description: "Gestión personal de tareas y sistema de migración automática.",
    icon: CheckCircle,
    pages: [
      { title: "Guía de Gestión de Tareas", href: "/documentation/tasks" },
    ],
  },
  {
    title: "Perfil y Configuración",
    description: "Gestión de cuenta, preferencias de notificaciones y seguridad.",
    icon: Settings,
    pages: [
      { title: "Mi Perfil", href: "/documentation/profile" },
      { title: "Preferencias del Sistema", href: "/documentation/settings" },
    ],
  },
]

export default function DocumentationPage() {
  const [area, setArea] = useState("")
  const [query, setQuery] = useState("")
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const needle = normalize(query.trim())
  const sections = documentationSections.map(section => ({
    ...section,
    pages: section.pages.filter(page => normalize(section.title + " " + page.title).includes(needle)),
  })).filter(section => section.pages.length)

  return (
    <div className="space-y-5">
      <div className="space-y-5">
        <header className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 xl:flex-row xl:items-center xl:justify-between">
          <ClarityPageHeader
            eyebrow="Ayuda"
            title="Centro de ayuda"
            description="Busca un procedimiento o elige un área de trabajo"
          />
          <Input type="search" className="xl:max-w-sm bg-background" aria-label="Buscar guías" placeholder="Buscar por módulo o tarea…"
            value={query} onChange={event => { setQuery(event.target.value); setArea("") }} />
        </header>
        {!sections.length && <p role="status">No hay guías para esa búsqueda.</p>}
        <div className="atlas-library">
          <nav aria-label="Áreas de trabajo" className="flex gap-1 overflow-x-auto rounded-2xl border bg-card p-2">
            <Button variant={area ? "ghost" : "secondary"} className="justify-start" onClick={() => setArea("")}>Todas las guías</Button>
            {sections.map(section => (
              <Button key={section.title} variant={area === section.title ? "secondary" : "ghost"}
                aria-pressed={area === section.title} className="justify-start" onClick={() => setArea(section.title)}>
                <section.icon />{section.title}<span className="ml-auto text-xs">{section.pages.length}</span>
              </Button>
            ))}
          </nav>
          <div className="atlas-directory">
            {sections.filter(section => !area || section.title === area).map((section) => (
              <div key={section.title}>
                <Card className="group h-full border-border bg-card hover:border-primary/40 transition-colors overflow-hidden">
                  <CardHeader>
                    <div className="flex items-center gap-3 mb-2">
                      <div className="p-2 rounded-lg bg-accent">
                        <section.icon className="h-5 w-5 text-primary" />
                      </div>
                      <CardTitle className="text-lg font-bold text-foreground">
                        {section.title}
                      </CardTitle>
                    </div>
                    <CardDescription className="text-sm text-muted-foreground line-clamp-2">
                      {section.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="divide-y">
                      {section.pages.map((page, pageIndex) => (
                        <li key={pageIndex}>
                          <Link
                            href={page.href}
                            className="group/link flex items-center py-3 text-sm font-medium hover:text-primary transition-colors"
                          >
                            <ArrowRight className="h-4 w-4 mr-3 shrink-0 text-primary group-hover/link:translate-x-1 transition-all duration-300" />
                            <span className="text-balance">{page.title}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
