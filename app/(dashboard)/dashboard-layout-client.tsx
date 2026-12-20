"use client"

import type React from "react"
import { Suspense, useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { SidebarProvider, SidebarTrigger, SidebarInset } from "@/components/ui/sidebar"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { Cog, User, RefreshCw, Building2, Search, ScanBarcode, LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { NotificationBadge } from "@/components/notifications/notification-badge"
import { ThemeToggle } from "@/components/theme-toggle"
import { CompanySelector } from "@/components/layout/company-selector"
import { GlobalCommandPalette, OPEN_COMMAND_PALETTE_EVENT } from "@/components/layout/global-command-palette"
import { AtlasMark } from "@/components/brand/atlas-logo"

const MODULE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/documentation", title: "Centro de ayuda" },
  { prefix: "/admin/technical-documentation", title: "Documentación técnica" },
  { prefix: "/sales/intelligence", title: "Inteligencia Comercial" },
  { prefix: "/sales/kanban", title: "Tablero de Entregas" },
  { prefix: "/sales/crm", title: "CRM Comercial" },
  { prefix: "/sales", title: "Ventas" },
  { prefix: "/quotations", title: "Cotizaciones" },
  { prefix: "/collections", title: "Cobranzas" },
  { prefix: "/finance", title: "Finanzas y Rentabilidad" },
  { prefix: "/warehouse/supply-chain", title: "Compras y Disponibilidad ATP" },
  { prefix: "/warehouse/lots-serials", title: "Lotes y Series" },
  { prefix: "/warehouse/internal/fixed-assets", title: "Activos Fijos" },
  { prefix: "/warehouse/internal", title: "Almacén Interno" },
  { prefix: "/warehouse/etiquetado", title: "Etiquetado" },
  { prefix: "/warehouse", title: "Almacén General" },
  { prefix: "/automation", title: "Automatización y Copiloto" },
  { prefix: "/documents", title: "Documentos" },
  { prefix: "/movements", title: "Movimientos" },
  { prefix: "/requests", title: "Solicitudes" },
  { prefix: "/tasks", title: "Tareas Diarias" },
  { prefix: "/calendar", title: "Calendario" },
  { prefix: "/notifications", title: "Notificaciones" },
  { prefix: "/chat", title: "Chat Corporativo" },
  { prefix: "/open-data", title: "Datos Abiertos" },
  { prefix: "/supervision", title: "Supervisión" },
  { prefix: "/support", title: "Soporte Técnico" },
  { prefix: "/hr", title: "Recursos Humanos" },
  { prefix: "/users", title: "Usuarios" },
  { prefix: "/departments", title: "Departamentos" },
  { prefix: "/manual-operations", title: "Operaciones Manuales" },
  { prefix: "/statistics", title: "Estadísticas" },
  { prefix: "/settings/company", title: "Configuración de Empresas" },
  { prefix: "/settings", title: "Configuración" },
  { prefix: "/profile", title: "Mi Perfil" },
  { prefix: "/dashboard", title: "Inicio" },
]

function resolveModuleTitle(pathname: string | null): string {
  if (!pathname) return "ATLAS"
  const match = MODULE_TITLES.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`),
  )
  return match?.title ?? "ATLAS"
}

export default function DashboardLayoutClient({
  children,
}: {
  children: React.ReactNode
}) {
  const { user, loading, error, refreshUser, signOut } = useAuth()
  const { selectedCompany } = useCompany()
  const router = useRouter()
  const pathname = usePathname()
  const [redirecting, setRedirecting] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (!loading && !user && !error && !redirecting) {
      setRedirecting(true)
      router.push("/login")
    }
  }, [user, loading, error, router, redirecting])

  const handleSignOut = async () => {
    await signOut()
    router.push("/login")
  }

  const handleRefresh = async () => {
    try {
      setRefreshing(true)
      await refreshUser()
    } finally {
      setRefreshing(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <AtlasMark size={40} className="animate-pulse" />
          <p className="text-sm font-medium text-muted-foreground">Cargando ATLAS...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <AtlasMark size={28} />
            <span className="text-base font-bold tracking-tight">ATLAS</span>
          </div>
          <Alert variant="destructive">
            <AlertDescription>Error: {error}</AlertDescription>
          </Alert>
          <div className="space-y-2">
            <Button onClick={handleRefresh} className="w-full" disabled={refreshing}>
              <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Actualizando..." : "Reintentar"}
            </Button>
            <Button onClick={() => router.push("/login")} variant="outline" className="w-full">
              Volver al inicio de sesión
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4 text-center">
          <AtlasMark size={36} />
          <p className="text-sm text-muted-foreground">Redirigiendo al inicio de sesión...</p>
          <Button onClick={() => router.push("/login")} size="sm">
            Ir al inicio de sesión
          </Button>
        </div>
      </div>
    )
  }

  if (!user.role) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <AtlasMark size={28} />
            <span className="text-base font-bold tracking-tight">ATLAS</span>
          </div>
          <Alert variant="destructive">
            <AlertDescription>
              Tu cuenta no tiene un rol asignado. Contacta al administrador para que configure tu acceso.
            </AlertDescription>
          </Alert>
          <div className="space-y-2">
            <Button onClick={() => router.push("/user-debug")} className="w-full">
              Diagnóstico de usuario
            </Button>
            <Button onClick={handleSignOut} variant="outline" className="w-full">
              Cerrar sesión
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const moduleTitle = resolveModuleTitle(pathname)
  const initials = (user.full_name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase()

  return (
    <SidebarProvider>
      <GlobalCommandPalette />
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-1 border-b bg-card/95 backdrop-blur-md transition-all ease-linear group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-1 pl-2 sm:gap-2.5 sm:pl-4 min-w-0">
            <SidebarTrigger className="-ml-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors" />
            <div className="h-5 w-px bg-border hidden sm:block" />
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden truncate text-sm font-semibold tracking-tight text-foreground min-[410px]:block">
                {moduleTitle}
              </span>
              {selectedCompany?.code && (
                <span className="hidden md:inline-flex items-center rounded-md border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  {selectedCompany.code}
                </span>
              )}
            </div>
          </div>

          <div className="ml-auto flex items-center gap-1 pr-2 sm:gap-2 sm:pr-5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent(OPEN_COMMAND_PALETTE_EVENT, { detail: { mode: "scan" } }),
                )
              }
              aria-label="Escanear serie o buscar código"
              title="Escanear serie o buscar código"
              className="h-9 w-9 rounded-full border-transparent bg-card text-muted-foreground hover:bg-muted hover:text-primary"
            >
              <ScanBarcode className="h-4 w-4" />
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
              aria-label="Abrir búsqueda global (Ctrl+K)"
              className="h-9 gap-2 rounded-full border-transparent bg-muted xl:w-64 xl:justify-between text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Search className="h-4 w-4" />
              <span className="hidden xl:inline text-xs font-normal">
                Buscar operación o RUC
              </span>
              <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                Ctrl K
              </kbd>
            </Button>

            {user.role === "admin" && (
              <div className="flex items-center gap-1.5">
                <Suspense
                  fallback={
                    <div className="h-9 w-9 md:w-[160px] animate-pulse rounded-lg bg-muted" />
                  }
                >
                  <CompanySelector />
                </Suspense>
              </div>
            )}

            <div className="mx-1 hidden h-5 w-px bg-border sm:block" />

            <ThemeToggle />
            <NotificationBadge />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="relative h-9 w-9 rounded-full p-0 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Menú de cuenta"
                >
                  <Avatar className="h-8 w-8 border border-border">
                    <AvatarImage src={user.avatar_url || ""} alt={user.full_name} />
                    <AvatarFallback className="bg-primary text-primary-foreground text-[11px] font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 rounded-xl border-border bg-popover shadow-lg" align="end" forceMount>
                <DropdownMenuLabel className="p-3 font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-semibold leading-none text-foreground">
                      {user.full_name}
                    </p>
                    <p className="truncate text-xs leading-none text-muted-foreground">
                      {user.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push("/profile")} className="cursor-pointer rounded-lg m-1">
                  <User className="mr-2 h-4 w-4 text-primary" />
                  <span>Perfil</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/settings")} className="cursor-pointer rounded-lg m-1">
                  <Cog className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>Configuración</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  className="cursor-pointer rounded-lg m-1 text-destructive focus:bg-destructive/10 focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Cerrar sesión</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <div className="flex min-w-0 flex-1 flex-col px-3 pt-4 sm:px-5 xl:px-7 xl:pt-6">
          <div className="atlas-workspace mx-auto w-full max-w-full flex-1">{children}</div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
