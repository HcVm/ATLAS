"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState, useEffect } from "react"
import { AtlasLogo } from "@/components/brand/atlas-logo"
import { motion, AnimatePresence } from "framer-motion"
import {
  LayoutDashboard,
  FileText,
  Plus,
  Bell,
  BarChart3,
  Users,
  Building2,
  Newspaper,
  User,
  Settings,
  LogOut,
  AlertTriangle,
  MapPin,
  Package,
  PackageOpen,
  Activity,
  Box,
  ClipboardList,
  Headphones,
  ShoppingCart,
  CalendarDays,
  BookText,
  Database,
  CheckSquare,
  Eye,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCheck,
  UserCheck,
  Barcode,
  Wrench,
  DollarSign,
  Landmark,
  MessageCircle,
  Home,
  FolderOpen,
  Store,
  LifeBuoy,
  PieChart,
  ShieldCheck,
  HelpCircle,
} from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useAuth } from "@/lib/auth-context"
import { hasRoleAndDepartmentAccess } from "@/lib/role-capabilities"

export type MenuItem = {
  title: string
  url: string
  icon: React.ComponentType<{ className?: string }>
  roles?: string[]
  departments?: string[]
  excludeDepartments?: string[]
  readOnly?: string[]
}

export type MenuSection = {
  title: string
  sectionIcon: React.ComponentType<{ className?: string }>
  color: string
  items: MenuItem[]
}

// Organizamos los elementos del menú por secciones
export const menuSections: Record<string, MenuSection> = {
  main: {
    title: "PRINCIPAL",
    sectionIcon: Home,
    color: "text-blue-500",
    items: [
      {
        title: "Inicio",
        url: "/dashboard",
        icon: LayoutDashboard,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Tareas Diarias",
        url: "/tasks",
        icon: CheckSquare,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Notificaciones",
        url: "/notifications",
        icon: Bell,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Calendario",
        url: "/calendar",
        icon: CalendarDays,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Chat",
        url: "/chat",
        icon: MessageCircle,
        roles: ["admin", "supervisor", "user"],
      },
    ],
  },
  requests: {
    title: "SOLICITUDES",
    sectionIcon: FileCheck,
    color: "text-orange-500",
    items: [
      {
        title: "Mis Solicitudes",
        url: "/requests",
        icon: FileCheck,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Nueva Solicitud",
        url: "/requests/new",
        icon: Plus,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Aprobaciones",
        url: "/requests/approvals",
        icon: UserCheck,
        roles: ["admin", "supervisor"],
      },
      {
        title: "Administrar Solicitudes",
        url: "/requests/admin",
        icon: Settings,
        roles: ["admin"],
      },
    ],
  },
  documents: {
    title: "DOCUMENTOS",
    sectionIcon: FolderOpen,
    color: "text-indigo-500",
    items: [
      {
        title: "Documentos",
        url: "/documents",
        icon: FileText,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Crear Documento",
        url: "/documents/new",
        icon: Plus,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Movimientos",
        url: "/movements",
        icon: MapPin,
        roles: ["admin", "supervisor", "user"],
      },
    ],
  },
  sales: {
    title: "VENTAS",
    sectionIcon: Store,
    color: "text-emerald-500",
    items: [
      {
        title: "Ventas",
        url: "/sales",
        icon: ShoppingCart,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "ventas",
          "administración",
          "administracion",
          "operaciones",
          "jefatura de ventas",
          "contabilidad",
          "acuerdos marco",
          "acuerdos",
        ],
      },
      {
        title: "Tablero de Entregas",
        url: "/sales/kanban",
        icon: Activity,
        roles: ["admin", "supervisor", "user"],
        departments: ["ventas", "administración", "administracion", "operaciones", "jefatura de ventas"],
      },
      {
        title: "Cotizaciones",
        url: "/quotations",
        icon: FileText,
        roles: ["admin", "supervisor", "user"],
        departments: ["ventas", "administración", "administracion", "operaciones", "jefatura de ventas"],
      },
      {
        title: "Inteligencia Comercial",
        url: "/sales/intelligence",
        icon: BarChart3,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "ventas",
          "administración",
          "administracion",
          "operaciones",
          "jefatura de ventas",
          "acuerdos marco",
          "acuerdos",
          "gerencia",
          "contabilidad",
        ],
      },
      {
        title: "Operaciones Manuales",
        url: "/manual-operations",
        icon: Wrench,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "ventas",
          "administración",
          "administracion",
          "operaciones",
          "jefatura de ventas",
          "contabilidad",
          "acuerdos marco",
          "acuerdos",
        ],
      },
      {
        title: "Cobranzas",
        url: "/collections",
        icon: DollarSign,
        roles: ["admin", "supervisor", "user"],
        departments: ["cobranzas", "contabilidad", "administración", "administracion", "ventas", "operaciones"],
      },
    ],
  },
  warehouse: {
    title: "ALMACÉN",
    sectionIcon: Package,
    color: "text-amber-500",
    items: [
      {
        title: "Almacén",
        url: "/warehouse",
        icon: Package,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "almacén",
          "almacen",
          "contabilidad",
          "administración",
          "administracion",
          "operaciones",
          "gerencia logística",
          "jefatura de ventas",
        ],
        excludeDepartments: ["ventas"],
      },
      {
        title: "Productos",
        url: "/warehouse/products",
        icon: Box,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "almacén",
          "almacen",
          "contabilidad",
          "administración",
          "administracion",
          "operaciones",
          "acuerdos marco",
          "acuerdos",
          "ventas",
          "jefatura de ventas",
          "gerencia logística",
          "gerencia logistica",
        ],
        readOnly: ["ventas"],
      },
      {
        title: "Inventario",
        url: "/warehouse/inventory",
        icon: ClipboardList,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "almacén",
          "almacen",
          "contabilidad",
          "administración",
          "administracion",
          "operaciones",
          "gerencia logística",
          "jefatura de ventas",
        ],
        excludeDepartments: ["ventas"],
      },
      {
        title: "Compras y Logística",
        url: "/warehouse/supply-chain",
        icon: ShoppingCart,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "almacén",
          "almacen",
          "logística",
          "logistica",
          "gerencia logística",
          "gerencia logistica",
          "compras",
          "contabilidad",
          "administración",
          "administracion",
          "operaciones",
          "jefatura de ventas",
          "acuerdos marco",
          "acuerdos",
        ],
        excludeDepartments: ["ventas"],
      },
      {
        title: "Etiquetado",
        url: "/warehouse/etiquetado",
        icon: Barcode,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "almacén",
          "almacen",
          "contabilidad",
          "administración",
          "administracion",
          "operaciones",
          "ventas",
          "jefatura de ventas",
          "acuerdos marco",
          "acuerdos",
        ],
      },
      {
        title: "Lotes y Series",
        url: "/warehouse/lots-serials",
        icon: Package,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "almacén",
          "almacen",
          "contabilidad",
          "administración",
          "administracion",
          "operaciones",
          "gerencia logística",
          "jefatura de ventas",
          "acuerdos marco",
          "acuerdos",
        ],
      },
    ],
  },
  internal_warehouse: {
    title: "ALMACÉN INTERNO",
    sectionIcon: Building2,
    color: "text-amber-600",
    items: [
      {
        title: "Almacén Interno",
        url: "/warehouse/internal",
        icon: PackageOpen,
        roles: ["admin", "supervisor", "user"],
        departments: ["almacén", "almacen", "administración", "administracion", "operaciones", "contabilidad"],
      },
      {
        title: "Productos Internos",
        url: "/warehouse/internal/products",
        icon: Package,
        roles: ["admin", "supervisor", "user"],
        departments: ["almacén", "almacen", "administración", "administracion", "operaciones", "contabilidad"],
      },
      {
        title: "Movimientos Internos",
        url: "/warehouse/internal/movements",
        icon: Activity,
        roles: ["admin", "supervisor", "user"],
        departments: ["almacén", "almacen", "administración", "administracion", "operaciones", "contabilidad"],
      },
      {
        title: "Activos Fijos",
        url: "/warehouse/internal/fixed-assets",
        icon: Landmark,
        roles: ["admin", "supervisor"],
        departments: ["contabilidad", "administración", "administracion", "gerencia"],
      },
    ],
  },
  // hr: {
  //   title: "RECURSOS HUMANOS",
  //   sectionIcon: Users,
  //   color: "text-rose-500",
  //   items: [
  //     {
  //       title: "Panel RRHH",
  //       url: "/hr",
  //       icon: Users,
  //       roles: ["admin", "supervisor", "user"],
  //       departments: ["recursos humanos", "rrhh", "administración", "administracion", "gerencia"],
  //     },
  //     {
  //       title: "Personal",
  //       url: "/hr/personnel",
  //       icon: User,
  //       roles: ["admin", "supervisor", "user"],
  //       departments: ["recursos humanos", "rrhh", "administración", "administracion", "gerencia"],
  //     },
  //     {
  //       title: "Asistencia",
  //       url: "/hr/attendance",
  //       icon: Clock,
  //       roles: ["admin", "supervisor", "user"],
  //       departments: ["recursos humanos", "rrhh", "administración", "administracion", "gerencia"],
  //     },
  //   ],
  // },
  support: {
    title: "SOPORTE",
    sectionIcon: LifeBuoy,
    color: "text-cyan-500",
    items: [
      {
        title: "Soporte",
        url: "/support",
        icon: Headphones,
        roles: ["admin", "supervisor", "user"],
      },
    ],
  },
  analytics: {
    title: "ANÁLISIS",
    sectionIcon: PieChart,
    color: "text-purple-500",
    items: [
      {
        title: "Automatización e IA",
        url: "/automation",
        icon: Activity,
        roles: ["admin", "supervisor", "user"],
        departments: [
          "gerencia",
          "administración",
          "administracion",
          "operaciones",
          "jefatura de ventas",
          "contabilidad",
          "logística",
          "logistica",
          "almacén",
          "almacen",
        ],
      },
      {
        title: "Rentabilidad y Finanzas",
        url: "/finance",
        icon: DollarSign,
        roles: ["admin", "supervisor", "user"],
        departments: ["administración", "administracion", "contabilidad", "finanzas", "gerencia", "cobranzas", "jefatura de ventas"],
      },
      {
        title: "Estadísticas",
        url: "/statistics",
        icon: BarChart3,
        roles: ["admin", "supervisor"],
      },
      {
        title: "Supervisión",
        url: "/supervision",
        icon: Eye,
        roles: ["admin", "supervisor"],
      },
      {
        title: "Asistencia",
        url: "/attendance",
        icon: Clock,
        roles: ["admin", "supervisor"],
      },
      {
        title: "Brechas de Mercado",
        url: "/open-data/gap-analysis",
        icon: BarChart3,
        roles: ["admin", "supervisor", "user"],
      },
    ],
  },
  admin: {
    title: "ADMINISTRACIÓN",
    sectionIcon: ShieldCheck,
    color: "text-slate-500",
    items: [
      {
        title: "Usuarios",
        url: "/users",
        icon: Users,
        roles: ["admin"],
      },
      {
        title: "Departamentos",
        url: "/departments",
        icon: Building2,
        roles: ["admin"],
      },
      {
        title: "Empresas y Perú",
        url: "/settings/company",
        icon: Building2,
        roles: ["admin"],
      },
      {
        title: "Noticias",
        url: "/news",
        icon: Newspaper,
        roles: ["admin", "supervisor"],
      },
      {
        title: "Especificaciones Técnicas",
        url: "/admin/technical-documentation",
        icon: Database,
        roles: ["admin"],
      },
    ],
  },
  help: {
    title: "AYUDA",
    sectionIcon: HelpCircle,
    color: "text-sky-500",
    items: [
      {
        title: "Documentación",
        url: "/documentation",
        icon: BookText,
        roles: ["admin", "supervisor", "user"],
      },
      {
        title: "Datos Abiertos",
        url: "/open-data",
        icon: Database,
        roles: ["admin", "supervisor", "user"],
      },
    ],
  },
}

export type MenuSectionKey = keyof typeof menuSections

export function filterMenuItemsForUser(
  items: MenuItem[],
  user: { role?: string | null; departments?: { name?: string | null } | null } | null | undefined,
): MenuItem[] {
  if (!user) return []
  return items.filter((item) =>
    hasRoleAndDepartmentAccess(user.role, user.departments?.name, {
      roles: item.roles,
      departments: item.departments,
      excludeDepartments: item.excludeDepartments,
    }),
  )
}

export function AppSidebar() {
  const pathname = usePathname()
  const { user, signOut } = useAuth()

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    main: true,
    requests: false,
    documents: false,
    sales: false,
    warehouse: false,
    internal_warehouse: false,
    // hr: false,
    support: false,
    analytics: false,
    admin: false,
    help: false,
  })

  useEffect(() => {
    if (!pathname) return
    const activeSection = Object.entries(menuSections).find(([, section]) =>
      section.items.some(
        (item: any) => pathname === item.url || pathname.startsWith(`${item.url}/`),
      ),
    )?.[0]
    if (activeSection) {
      setExpandedSections((prev) =>
        prev[activeSection] ? prev : { ...prev, [activeSection]: true },
      )
    }
  }, [pathname])

  const toggleSection = (sectionKey: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }))
  }

  const handleSignOut = async () => {
    await signOut()
    window.location.href = "/login"
  }

  // Función para filtrar items de una sección usando reglas centralizadas
  const filterSectionItems = (items: MenuItem[]) => filterMenuItemsForUser(items, user)

  return (
    <Sidebar className="flex flex-col border-r border-sidebar-border bg-sidebar transition-all duration-200">
      <SidebarHeader className="h-[70px] shrink-0 justify-center px-5">
        <Link
          href="/dashboard"
          className="flex items-center rounded-lg px-1 py-1 transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <AtlasLogo size="lg" className="text-primary" />
        </Link>
      </SidebarHeader>

      <SidebarContent className="flex-1 min-h-0 space-y-0.5 overflow-y-auto !overflow-x-hidden px-1 py-3 pb-6 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
        {user?.role ? (
          <AnimatePresence>
            {Object.entries(menuSections).map(([sectionKey, section]) => {
              const filteredItems = filterSectionItems(section.items)

              // Solo mostrar la sección si tiene items visibles
              if (filteredItems.length === 0) return null

              const isExpanded = expandedSections[sectionKey]

              return (
                <Collapsible key={sectionKey} open={isExpanded} onOpenChange={() => toggleSection(sectionKey)}>
                  <SidebarGroup className="py-0">
                    <CollapsibleTrigger asChild>
                      <SidebarGroupLabel asChild className="group flex h-9 w-full cursor-pointer select-none items-center justify-between rounded-md px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground">
                        <button type="button">
                          <span className="flex min-w-0 flex-1 items-center gap-2">
                            {
                              // @ts-ignore
                              section.sectionIcon && <section.sectionIcon className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground/80 group-hover:text-foreground" />
                            }
                            <span className="truncate leading-tight">{section.title.charAt(0) + section.title.slice(1).toLowerCase()}</span>
                          </span>
                          <motion.span
                            animate={{ rotate: isExpanded ? 0 : -90 }}
                            transition={{ duration: 0.16 }}
                            className="ml-1 flex-shrink-0"
                          >
                            <ChevronDown className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
                          </motion.span>
                        </button>
                      </SidebarGroupLabel>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarGroupContent>
                        <SidebarMenu className="relative mt-1 space-y-0.5">
                          {filteredItems.map((item) => {
                            const isActive = pathname === item.url
                            return (
                              <SidebarMenuItem key={item.title}>
                                <SidebarMenuButton asChild isActive={isActive} className="w-full h-9">
                                  <Link
                                    href={item.url} aria-current={isActive ? "page" : undefined}
                                    className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13.5px] transition-colors ${isActive
                                      ? "bg-primary/10 font-semibold text-primary"
                                      : "font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                                      }`}
                                  >
                                    <item.icon className={`h-4 w-4 shrink-0 ${isActive ? "text-current" : "text-muted-foreground"}`} />
                                    <span className="truncate">{item.title}</span>

                                  </Link>
                                </SidebarMenuButton>
                              </SidebarMenuItem>
                            )
                          })}
                        </SidebarMenu>
                      </SidebarGroupContent>
                    </CollapsibleContent>
                  </SidebarGroup>
                </Collapsible>
              )
            })}
          </AnimatePresence>
        ) : (
          <SidebarGroup className="px-2">
            <SidebarGroupContent>
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>Sin rol asignado. Contacta al administrador.</AlertDescription>
              </Alert>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="shrink-0 space-y-2.5 border-t border-sidebar-border bg-sidebar p-3">
        <SidebarGroup className="p-0">
          <SidebarGroupContent>
            <SidebarMenu className="space-y-0.5">
              {[
                { title: "Perfil", url: "/profile", icon: User },
                { title: "Configuración", url: "/settings", icon: Settings }
              ].map((item) => {
                const isActive = pathname === item.url
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isActive} className="h-8">
                      <Link
                        href={item.url} aria-current={isActive ? "page" : undefined}
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${isActive
                          ? "bg-primary/10 font-semibold text-primary"
                          : "font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                          }`}
                      >
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {user && (
          <div className="flex items-center gap-2.5 rounded-lg border border-sidebar-border bg-muted/40 p-2.5">
            <Avatar className="h-8 w-8 shrink-0 border border-border">
              <AvatarImage src={user.avatar_url || ""} />
              <AvatarFallback className="bg-primary text-primary-foreground text-[11px] font-semibold">
                {user.full_name
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 overflow-hidden">
              <p className="truncate text-xs font-semibold text-foreground">{user.full_name}</p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <div className={`h-1.5 w-1.5 rounded-full ${user.role === "admin" ? "bg-primary" : "bg-emerald-500"}`} />
                <span className="truncate text-[11px] capitalize text-muted-foreground">
                  {user.role || "Sin rol"}
                </span>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={handleSignOut}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  )
}
