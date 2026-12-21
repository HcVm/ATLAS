"use client"

import type React from "react"
import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  menuSections,
  filterMenuItemsForUser,
  type MenuItem,
} from "@/components/layout/app-sidebar"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import {
  Cog,
  User,
  RefreshCw,
  Search,
  ScanBarcode,
  LogOut,
  Menu,
  ChevronDown,
  Building2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { NotificationBadge } from "@/components/notifications/notification-badge"
import { ThemeToggle } from "@/components/theme-toggle"
import { CompanySelector } from "@/components/layout/company-selector"
import {
  GlobalCommandPalette,
  OPEN_COMMAND_PALETTE_EVENT,
} from "@/components/layout/global-command-palette"
import { AtlasLogo, AtlasMark } from "@/components/brand/atlas-logo"
import { cn } from "@/lib/utils"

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

type DomainDef = {
  id: string
  label: string
  sectionKeys: string[]
}

const PRIMARY_DOMAINS: DomainDef[] = [
  { id: "inicio", label: "Inicio", sectionKeys: ["main"] },
  { id: "comercial", label: "Comercial", sectionKeys: ["sales"] },
  { id: "almacen", label: "Almacén", sectionKeys: ["warehouse", "internal_warehouse"] },
  { id: "documentos", label: "Documentos", sectionKeys: ["documents", "requests"] },
  { id: "analisis", label: "Análisis", sectionKeys: ["analytics"] },
]

const MORE_SECTION_KEYS = ["support", "admin", "help"]

function pathMatchesItem(pathname: string | null, url: string): boolean {
  if (!pathname) return false
  return pathname === url || pathname.startsWith(`${url}/`)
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
  const [density, setDensity] = useState("comfortable")
  useEffect(() => {
    try {
      if (localStorage.getItem("atlas:density") === "compact") setDensity("compact")
    } catch { /* La preferencia sigue disponible durante esta sesión. */ }
  }, [])

  function changeDensity(value: string) {
    setDensity(value)
    try {
      localStorage.setItem("atlas:density", value)
    } catch { /* El navegador puede bloquear el almacenamiento local. */ }
  }

  const [redirecting, setRedirecting] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    if (!loading && !user && !error && !redirecting) {
      setRedirecting(true)
      router.push("/login")
    }
  }, [user, loading, error, router, redirecting])

  useEffect(() => {
    setMobileNavOpen(false)
  }, [pathname])

  const filteredSections = useMemo(() => {
    const map: Record<string, MenuItem[]> = {}
    for (const [key, section] of Object.entries(menuSections)) {
      const allowed = filterMenuItemsForUser(section.items, user)
      if (allowed.length > 0) {
        map[key] = allowed
      }
    }
    return map
  }, [user])

  const availableDomains = useMemo(() => {
    return PRIMARY_DOMAINS.map((domain) => {
      const items = domain.sectionKeys.flatMap((key) => filteredSections[key] || [])
      return {
        ...domain,
        items,
        defaultUrl: items[0]?.url ?? "/dashboard",
      }
    }).filter((domain) => domain.items.length > 0)
  }, [filteredSections])

  const moreSections = useMemo(() => {
    return MORE_SECTION_KEYS.map((key) => {
      const section = menuSections[key]
      const items = filteredSections[key] || []
      if (!section || items.length === 0) return null
      return {
        key,
        title: section.title.charAt(0) + section.title.slice(1).toLowerCase(),
        items,
      }
    }).filter((s): s is NonNullable<typeof s> => Boolean(s))
  }, [filteredSections])

  // Longest-prefix match to identify exact active item & domain
  const { activeDomainId, activeMoreSectionKey, activeItemUrl } = useMemo(() => {
    let bestLen = -1
    let bestDomain = availableDomains[0]?.id ?? "inicio"
    let bestMoreKey: string | null = null
    let bestUrl: string | null = null

    for (const domain of availableDomains) {
      for (const item of domain.items) {
        if (pathMatchesItem(pathname, item.url) && item.url.length > bestLen) {
          bestLen = item.url.length
          bestDomain = domain.id
          bestMoreKey = null
          bestUrl = item.url
        }
      }
    }

    for (const sec of moreSections) {
      for (const item of sec.items) {
        if (pathMatchesItem(pathname, item.url) && item.url.length > bestLen) {
          bestLen = item.url.length
          bestDomain = "mas"
          bestMoreKey = sec.key
          bestUrl = item.url
        }
      }
    }

    return {
      activeDomainId: bestDomain,
      activeMoreSectionKey: bestMoreKey,
      activeItemUrl: bestUrl,
    }
  }, [pathname, availableDomains, moreSections])

  const subbarItems = useMemo(() => {
    if (activeDomainId === "mas" && activeMoreSectionKey) {
      return filteredSections[activeMoreSectionKey] || []
    }
    const match = availableDomains.find((d) => d.id === activeDomainId)
    return match?.items || []
  }, [activeDomainId, activeMoreSectionKey, availableDomains, filteredSections])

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
          <AtlasMark size={40} className="animate-pulse text-foreground" />
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            Cargando ATLAS...
          </p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6">
          <div className="flex items-center gap-3">
            <AtlasMark size={28} className="text-foreground" />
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
          <AtlasMark size={36} className="text-foreground" />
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
        <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6">
          <div className="flex items-center gap-3">
            <AtlasMark size={28} className="text-foreground" />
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
    <div className="flex min-h-screen flex-col bg-background">
      <GlobalCommandPalette />

      {/* Primary Topbar */}
      <header className="atlas-topbar sticky top-0 z-30 h-14 w-full backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 lg:gap-5">
            {/* Mobile Drawer Trigger */}
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0 lg:hidden"
                  aria-label="Abrir navegación"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="flex w-[300px] flex-col gap-0 border-r border-border bg-card p-0"
              >
                <SheetHeader className="shrink-0 border-b border-border px-5 py-4 text-left">
                  <SheetTitle className="flex items-center">
                    <AtlasLogo size="sm" className="text-foreground" />
                  </SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto px-3 py-4">
                  <div className="space-y-5">
                    {Object.entries(menuSections).map(([key, section]) => {
                      const items = filteredSections[key]
                      if (!items || items.length === 0) return null
                      return (
                        <div key={key} className="space-y-1">
                          <p className="px-2.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                            {section.title}
                          </p>
                          <div className="space-y-0.5">
                            {items.map((item) => {
                              const isActive = activeItemUrl === item.url
                              const Icon = item.icon
                              return (
                                <Link
                                  key={item.url}
                                  href={item.url}
                                  onClick={() => setMobileNavOpen(false)}
                                  className={cn(
                                    "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                                    isActive
                                      ? "bg-accent font-semibold text-foreground"
                                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                  )}
                                >
                                  <Icon
                                    className={cn(
                                      "h-4 w-4 shrink-0",
                                      isActive ? "text-primary" : "text-muted-foreground",
                                    )}
                                  />
                                  <span className="truncate">{item.title}</span>
                                </Link>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div className="shrink-0 border-t border-border bg-background/60 p-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-8 w-8 border border-border">
                      <AvatarImage src={user.avatar_url || ""} alt={user.full_name} />
                      <AvatarFallback className="bg-foreground text-background text-[11px] font-semibold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {user.full_name}
                      </p>
                      <p className="truncate text-[11px] capitalize text-muted-foreground">
                        {user.role}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={handleSignOut}
                      aria-label="Cerrar sesión"
                    >
                      <LogOut className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            {/* Brand Logo */}
            <Link
              href="/dashboard"
              className="flex shrink-0 items-center rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <AtlasLogo size="sm" className="text-foreground" />
            </Link>

            <div className="hidden h-5 w-px bg-border lg:block" />

            {/* Desktop Primary Domains */}
            <nav
              aria-label="Navegación principal"
              className="hidden h-full items-center gap-1 lg:flex"
            >
              {availableDomains.map((domain) => {
                const isActive = activeDomainId === domain.id
                return (
                  <Link
                    key={domain.id}
                    href={domain.defaultUrl}
                    className={cn(
                      "inline-flex h-14 items-center border-b-2 px-3 text-[13.5px] transition-colors",
                      isActive
                        ? "border-coral font-semibold text-foreground"
                        : "border-transparent font-medium text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {domain.label}
                  </Link>
                )
              })}

              {moreSections.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        "inline-flex h-14 items-center gap-1 border-b-2 px-3 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        activeDomainId === "mas"
                          ? "border-coral font-semibold text-foreground"
                          : "border-transparent font-medium text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Más
                      <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-60 p-1.5">
                    {moreSections.map((sec, idx) => (
                      <div key={sec.key}>
                        {idx > 0 && <DropdownMenuSeparator />}
                        <DropdownMenuLabel className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                          {sec.title}
                        </DropdownMenuLabel>
                        {sec.items.map((item) => {
                          const Icon = item.icon
                          const isActive = activeItemUrl === item.url
                          return (
                            <DropdownMenuItem key={item.url} asChild>
                              <Link
                                href={item.url}
                                className={cn(
                                  "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm",
                                  isActive && "bg-accent font-semibold text-foreground",
                                )}
                              >
                                <Icon
                                  className={cn(
                                    "h-4 w-4 shrink-0",
                                    isActive ? "text-primary" : "text-muted-foreground",
                                  )}
                                />
                                <span className="truncate">{item.title}</span>
                              </Link>
                            </DropdownMenuItem>
                          )
                        })}
                      </div>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </nav>
          </div>

          {/* Right Utilities */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
              aria-label="Abrir búsqueda global (Ctrl+K)"
              className="h-8 gap-2 border-border bg-background px-2.5 text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden text-xs font-normal sm:inline">Buscar...</span>
              <kbd className="hidden rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
                Ctrl K
              </kbd>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent(OPEN_COMMAND_PALETTE_EVENT, { detail: { mode: "scan" } }),
                )
              }
              aria-label="Escanear serie o buscar código"
              title="Escanear serie o buscar código"
              className="h-8 w-8 text-muted-foreground hover:text-primary"
            >
              <ScanBarcode className="h-4 w-4" />
            </Button>

            {user.role === "admin" && (
              <div className="hidden sm:flex items-center">
                <Suspense
                  fallback={
                    <div className="h-8 w-[140px] animate-pulse rounded-md bg-muted" />
                  }
                >
                  <CompanySelector />
                </Suspense>
              </div>
            )}

            <div className="hidden h-4 w-px bg-border sm:block" />

            <ThemeToggle />
            <NotificationBadge />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="relative h-8 w-8 rounded-full p-0 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Menú de cuenta"
                >
                  <Avatar className="h-7 w-7 border border-border">
                    <AvatarImage src={user.avatar_url || ""} alt={user.full_name} />
                    <AvatarFallback className="bg-foreground text-background text-[10px] font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 border-border bg-popover p-1" align="end" forceMount>
                <DropdownMenuLabel className="px-2.5 py-2 font-normal">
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
                {user.role === "admin" && (
                  <div className="px-1.5 py-1 sm:hidden">
                    <Suspense fallback={null}>
                      <CompanySelector />
                    </Suspense>
                  </div>
                )}
                <DropdownMenuLabel className="text-xs text-muted-foreground">Densidad de listas</DropdownMenuLabel>
                <DropdownMenuRadioGroup aria-label="Densidad de listas" value={density} onValueChange={changeDensity}>
                  <DropdownMenuRadioItem value="comfortable">Cómoda</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="compact">Compacta</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push("/profile")} className="cursor-pointer">
                  <User className="mr-2 h-4 w-4 text-primary" />
                  <span>Perfil</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/settings")} className="cursor-pointer">
                  <Cog className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>Configuración</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  className="cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Cerrar sesión</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* Contextual Sub-Bar */}
      <div className="atlas-subbar sticky top-14 z-20 h-10 w-full backdrop-blur-sm">
        <div className="mx-auto flex h-full w-full max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <nav
            aria-label="Submódulos"
            className="no-scrollbar flex h-full min-w-0 items-center gap-1 overflow-x-auto"
          >
            {subbarItems.map((item) => {
              const isActive = activeItemUrl === item.url
              const Icon = item.icon
              return (
                <Link
                  key={item.url}
                  href={item.url}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] transition-colors",
                    isActive
                      ? "font-semibold text-foreground"
                      : "font-medium text-muted-foreground hover:text-foreground",
                  )}
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-coral"
                    />
                  ) : (
                    <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                  )}
                  {item.title}
                </Link>
              )
            })}
          </nav>

          <div className="hidden shrink-0 items-center gap-2 text-xs text-muted-foreground xl:flex">
            {selectedCompany?.name && (
              <span className="inline-flex items-center gap-1 text-foreground">
                <Building2 className="h-3.5 w-3.5 text-coral-ink" />
                {selectedCompany.name}
              </span>
            )}
            <span className="text-border">·</span>
            <span>{moduleTitle}</span>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <main
        className="atlas-shell mx-auto flex w-full max-w-[1360px] flex-1 flex-col px-4 py-7 sm:px-6 sm:py-8 lg:px-8"
        data-density={density}
        data-module={pathname?.split("/")[1]}
      >
        <div className="atlas-workspace w-full flex-1" data-page={pathname}>
          {children}
        </div>
      </main>
    </div>
  )
}
