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
    <Card className="border-slate-200/70 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 backdrop-blur-md shadow-sm">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900/60"
            >
              <Compass className="mr-1 h-3 w-3" />
              Vista por función
            </Badge>
            {companyName && (
              <Badge variant="outline" className="text-xs font-medium">
                <Building2 className="mr-1 h-3 w-3" />
                {companyName}
              </Badge>
            )}
          </div>
          <CardTitle className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            {workspace.title}
          </CardTitle>
          <CardDescription className="text-sm">
            {workspace.focusQueue}
          </CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleOpenSearch}
          className="shrink-0 justify-between gap-3 border-slate-300/80 dark:border-slate-700 focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span className="flex items-center gap-2">
            <Search className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Buscar expediente
          </span>
          <kbd className="hidden sm:inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            Ctrl K
          </kbd>
        </Button>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {workspace.actions.map((action) => (
            <Link
              key={action.id}
              href={action.href}
              className="group flex items-start justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/80 p-3.5 transition-all hover:border-indigo-300 hover:bg-indigo-50/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/30"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300 truncate">
                  {action.label}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                  {action.description}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 mt-0.5" />
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
