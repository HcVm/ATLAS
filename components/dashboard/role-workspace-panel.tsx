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
    <Card className="atlas-shortcuts">
      <CardHeader className="flex flex-col gap-3 p-0 pb-4 sm:flex-row sm:items-center sm:justify-between sm:flex-wrap">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-xl">{workspace.title}</CardTitle>
            {companyName && (
              <Badge variant="secondary" className="max-w-full">
                <Building2 className="mr-1 h-3 w-3 shrink-0" />
                <span className="truncate">{companyName}</span>
              </Badge>
            )}
          </div>
          <CardDescription className="text-sm">{workspace.focusQueue}</CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleOpenSearch}
          className="shrink-0 self-start rounded-full 2xl:self-center"
        >
          <span className="flex items-center gap-2">
            <Search className="h-4 w-4 text-primary" />
            Buscar expediente
          </span>
          <kbd className="sr-only">
            Ctrl K
          </kbd>
        </Button>
      </CardHeader>

      <CardContent className="p-0">
        <div className="atlas-links">
          {workspace.actions.map((action) => {
            const Icon = icons[action.id] ?? LayoutGrid
            return (
            <Link
              key={action.id}
              href={action.href}
              className="group flex items-center justify-between gap-1 rounded-2xl border bg-card p-3 lg:gap-2 transition-colors hover:border-primary/50 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="atlas-symbol"><Icon size={19} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground group-hover:text-primary">
                  {action.label}
                </p>
                <p className="mt-0.5 hidden sm:line-clamp-2 text-xs text-muted-foreground">
                  {action.description}
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
            </Link>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
