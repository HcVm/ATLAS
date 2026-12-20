"use client"

import Link from "next/link"
import { ArrowRight, Building2, Compass, Search } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getWorkspaceSummary, resolveWorkspaceProfile } from "@/lib/role-capabilities"
import { OPEN_COMMAND_PALETTE_EVENT } from "@/components/layout/global-command-palette"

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
    <Card className="border-border/80 bg-card shadow-sm">
      <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="border-primary/20 bg-primary/10 text-primary hover:bg-primary/10"
            >
              <Compass className="mr-1 h-3 w-3" />
              Vista por función
            </Badge>
            {companyName && (
              <Badge variant="outline" className="text-xs font-medium text-muted-foreground">
                <Building2 className="mr-1 h-3 w-3" />
                {companyName}
              </Badge>
            )}
          </div>
          <CardTitle className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
            {workspace.title}
          </CardTitle>
          <CardDescription className="text-sm">{workspace.focusQueue}</CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleOpenSearch}
          className="shrink-0 justify-between gap-3 border-border bg-background hover:bg-muted"
        >
          <span className="flex items-center gap-2">
            <Search className="h-4 w-4 text-primary" />
            Buscar expediente
          </span>
          <kbd className="hidden items-center rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
            Ctrl K
          </kbd>
        </Button>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {workspace.actions.map((action) => (
            <Link
              key={action.id}
              href={action.href}
              className="group flex items-start justify-between gap-2 rounded-xl border border-border/70 bg-background/60 p-3.5 transition-colors hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                  {action.label}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                  {action.description}
                </p>
              </div>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
