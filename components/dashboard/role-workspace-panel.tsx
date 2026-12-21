"use client"

import Link from "next/link"
import { ArrowUpRight, Building2, Search, ShoppingBag, ChartPie, Truck, Wallet, ChartColumn, Database, Package, ClipboardList, FileText, CalendarDays, Headset, Users, LayoutGrid, Bell, Warehouse, type LucideIcon } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getWorkspaceSummary, resolveWorkspaceProfile } from "@/lib/role-capabilities"
import { OPEN_COMMAND_PALETTE_EVENT } from "@/components/layout/global-command-palette"

const icons: Record<string, LucideIcon> = {
  sales: ShoppingBag, finance: ChartPie, kanban: Truck, collections: Wallet, statistics: ChartColumn,
  "open-data": Database, inventory: Package, products: Package, documents: FileText, requests: ClipboardList,
  tasks: ClipboardList, calendar: CalendarDays, support: Headset, personnel: Users, warehouse: Warehouse,
  quotations: FileText, supervision: Users, approvals: Bell, attendance: CalendarDays,
}

interface RoleWorkspacePanelProps {
  role?: string | null
  departmentName?: string | null
  companyName?: string | null
}

export function RoleWorkspacePanel({
  role,
  departmentName,
  companyName,
}: RoleWorkspacePanelProps) {
  const profile = resolveWorkspaceProfile(role, departmentName)
  const workspace = getWorkspaceSummary(profile)

  const handleOpenSearch = () => {
    window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))
  }

  return (
    <Card className="atlas-shortcuts overflow-hidden border-border">
      <CardHeader className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base font-bold tracking-tight">{workspace.title}</CardTitle>
            {companyName && (
              <Badge
                variant="outline"
                className="max-w-full rounded border-border bg-background font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground"
              >
                <Building2 className="mr-1 h-3 w-3 shrink-0 text-primary" />
                <span className="truncate">{companyName}</span>
              </Badge>
            )}
          </div>
          <CardDescription className="text-xs">{workspace.focusQueue}</CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleOpenSearch}
          className="h-8 shrink-0 self-start gap-2 bg-background text-xs sm:self-center"
        >
          <Search className="h-3.5 w-3.5 text-primary" />
          <span>Buscar expediente</span>
          <kbd className="sr-only">Ctrl K</kbd>
        </Button>
      </CardHeader>

      <CardContent className="p-0">
        <div className="atlas-links grid grid-cols-1 gap-px bg-border sm:grid-cols-2">
          {workspace.actions.map((action) => {
            const Icon = icons[action.id] ?? LayoutGrid
            return (
              <Link
                key={action.id}
                href={action.href}
                className="group flex items-center gap-3.5 bg-card px-5 py-4 transition-colors hover:bg-accent/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span className="atlas-symbol">
                  <Icon size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                    {action.label}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {action.description}
                  </p>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
