"use client"

import { ClarityPageHeader } from "@/components/ui/clarity-header"

import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

import { useState, useEffect } from "react"
import { CommercialPagination } from "@/components/commercial-pagination"
import { useDirectory } from "@/hooks/use-people"
import { checkPeopleLinks } from "@/lib/people-links"
import { Plus, Search, Building2, Edit, Trash2, Users, Home, AlertCircle, MoreHorizontal, Calendar } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useRouter } from "next/navigation"
import { toast } from "@/hooks/use-toast"
import { useCompany } from "@/lib/company-context"

export default function DepartmentsPage() {
  const { user } = useAuth()

  const [searchTerm, setSearchTerm] = useState("")
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean
    department: any | null
    isDeleting: boolean
  }>({
    open: false,
    department: null,
    isDeleting: false,
  })
  const router = useRouter()
  const { selectedCompany } = useCompany()

  // Determinar si estamos en vista general
  const isGeneralView = !selectedCompany || selectedCompany.code === "general" || !selectedCompany.id
  const canCreateDepartment = !isGeneralView && selectedCompany?.id

  type Department = {
    id: string; name: string; description: string | null; color: string; created_at: string
    userCount: number; groupTotal: number; companies: { id: string; name: string; code: string } | null
  }
  const { rows: filteredDepartments, pagination, loading, failed, refresh: fetchDepartments } =
    useDirectory<Department>("departments", user?.role === "admin" ? user.id : undefined,
      isGeneralView ? null : selectedCompany?.id, searchTerm)
  useEffect(() => {
    setDeleteDialog({ open: false, department: null, isDeleting: false })
  }, [user?.id, selectedCompany?.id])

  const handleCreateDepartment = () => {
    if (!canCreateDepartment) {
      toast({
        title: "Selecciona una empresa",
        description: "Debes seleccionar una empresa específica para crear departamentos.",
        variant: "destructive",
      })
      return
    }
    router.push("/departments/new")
  }

  const handleDeleteClick = (department: any) => {
    setDeleteDialog({
      open: true,
      department,
      isDeleting: false,
    })
  }

  const handleDeleteConfirm = async () => {
    if (!deleteDialog.department) return

    try {
      setDeleteDialog((prev) => ({ ...prev, isDeleting: true }))

      const { hasDocuments, hasRelated } = await checkPeopleLinks("department", deleteDialog.department.id)
      if (hasRelated) {
        toast({
          title: "No se puede eliminar",
          description: "Este departamento tiene usuarios asignados. Reasigna o elimina los usuarios primero.",
          variant: "destructive",
        })
        setDeleteDialog((prev) => ({ ...prev, isDeleting: false }))
        return
      }

      if (hasDocuments) {
        toast({
          title: "No se puede eliminar",
          description: "Este departamento tiene documentos asociados. Reasigna o elimina los documentos primero.",
          variant: "destructive",
        })
        setDeleteDialog((prev) => ({ ...prev, isDeleting: false }))
        return
      }

      const { error } = await supabase.from("departments").delete().eq("id", deleteDialog.department.id)
      if (error) throw error

      fetchDepartments()
      toast({
        title: "Departamento eliminado",
        description: "El departamento ha sido eliminado correctamente.",
      })

      setDeleteDialog({ open: false, department: null, isDeleting: false })
    } catch (error: any) {
      console.error("Error deleting department:", error)
      toast({
        title: "Error al eliminar",
        description: "No se pudo eliminar el departamento: " + error.message,
        variant: "destructive",
      })
      setDeleteDialog((prev) => ({ ...prev, isDeleting: false }))
    }
  }


  // Group departments by company
  const groupedDepartments = filteredDepartments.reduce((acc, dept) => {
    const companyId = dept.companies?.id || "unknown"
    const companyName = dept.companies?.name || "Sin Empresa Asignada"
    const companyCode = dept.companies?.code
    
    if (!acc[companyId]) {
      acc[companyId] = {
        name: companyName,
        code: companyCode,
        departments: []
      }
    }
    acc[companyId].departments.push(dept)
    return acc
  }, {} as Record<string, { name: string, code?: string, departments: Department[] }>)

  const sortedCompanyIds = Object.keys(groupedDepartments).sort((a, b) => {
    // Put "Sin Empresa" at the end
    if (a === "unknown") return 1
    if (b === "unknown") return -1
    return groupedDepartments[a].name.localeCompare(groupedDepartments[b].name)
  })

  if (user?.role !== "admin") {
    return (
      <div className="text-center py-10">
        <h1 className="atlas-heading">Acceso Denegado</h1>
        <p className="text-muted-foreground">No tienes permisos para acceder a esta página.</p>
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-6">
      <Breadcrumb className="hidden md:flex">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/dashboard" className="flex items-center gap-2 hover:text-slate-900 dark:hover:text-slate-100 transition-colors">
              <Home className="h-4 w-4" />
              Dashboard
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="flex items-center gap-2 font-medium">
              <Building2 className="h-4 w-4" />
              Departamentos
              {isGeneralView && (
                <Badge variant="outline" className="ml-2 bg-muted text-foreground border-border">
                  Vista General
                </Badge>
              )}
              {!isGeneralView && selectedCompany && (
                <Badge variant="outline" className="ml-2 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25">
                  {selectedCompany.name}
                </Badge>
              )}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <ClarityPageHeader
          eyebrow="Administración"
          title="Departamentos"
          description={
            isGeneralView
              ? "Gestiona los departamentos de todas las empresas"
              : `Gestiona los departamentos de ${selectedCompany?.name || "la empresa seleccionada"}`
          }
        />

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div>
                <Button
                  size="sm"
                  onClick={handleCreateDepartment}
                  disabled={!canCreateDepartment}
                  className="h-9 px-4"
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  <span className="sm:hidden">Nuevo depto</span>
                  <span className="hidden sm:inline">Nuevo departamento</span>
                </Button>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              {canCreateDepartment
                ? `Crear nuevo departamento para ${selectedCompany?.name}`
                : "Selecciona una empresa específica para crear departamentos"}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      {isGeneralView && (
        <Card className="border-amber-200/60 bg-amber-50/50 dark:bg-amber-900/10 dark:border-amber-800/30 backdrop-blur-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-500 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-amber-800 dark:text-amber-400">Vista General Activa</p>
                <p className="text-xs text-amber-700 dark:text-amber-500/80 mt-1">
                  Para crear departamentos, selecciona una empresa específica en el selector de empresas.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Inline Search */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar departamentos..."
          className="pl-9 bg-card"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {failed ? (
        <div role="alert" className="rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-sm text-foreground">No se pudieron cargar los departamentos.</p>
          <Button variant="outline" size="sm" className="mt-3 rounded-xl" onClick={fetchDepartments}>Reintentar</Button>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-border bg-card py-20 text-center">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-border border-t-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">Cargando departamentos...</p>
        </div>
      ) : filteredDepartments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card py-16 px-4 text-center">
          <Building2 className="mx-auto mb-3 h-7 w-7 text-muted-foreground/60" />
          <h3 className="text-base font-semibold text-foreground">No hay departamentos</h3>
          <p className="mt-1 max-w-sm mx-auto text-sm text-muted-foreground">
            {isGeneralView
              ? "No se encontraron departamentos en el sistema."
              : `No hay departamentos para ${selectedCompany?.name || "esta empresa"}.`}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {sortedCompanyIds.map((companyId) => {
            const group = groupedDepartments[companyId]
            return (
              <div key={companyId} className="space-y-3">
                {isGeneralView && (
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-semibold tracking-tight text-foreground">{group.name}</h3>
                    <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                      {group.departments[0].groupTotal}
                    </span>
                    {group.code && <span className="font-mono text-xs text-muted-foreground">{group.code}</span>}
                  </div>
                )}

                <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
                  {group.departments.map((dept) => (
                    <div
                      key={dept.id}
                      className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-black/10"
                          style={{ backgroundColor: dept.color || "#71717A" }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">{dept.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {dept.description || "Sin descripción"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-muted-foreground sm:shrink-0">
                        <span className="tabular-nums font-medium text-foreground/85">
                          {dept.userCount || 0} usuario{dept.userCount === 1 ? "" : "s"}
                        </span>
                        <span className="hidden sm:inline tabular-nums">
                          {new Date(dept.created_at).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 sm:shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-lg px-3 text-xs"
                          onClick={() => router.push(`/departments/edit/${dept.id}`)}
                        >
                          Editar
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44 rounded-xl">
                            <DropdownMenuItem onClick={() => router.push(`/departments/edit/${dept.id}`)}>
                              <Edit className="mr-2 h-4 w-4" /> Editar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => handleDeleteClick(dept)}
                              className="text-red-600 focus:text-red-600"
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Eliminar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <CommercialPagination {...pagination} label="departamentos" />
      <DeleteConfirmationDialog
        open={deleteDialog.open}
        onOpenChange={(open) => setDeleteDialog((prev) => ({ ...prev, open }))}
        onConfirm={handleDeleteConfirm}
        title="Eliminar Departamento"
        description="¿Estás seguro de que deseas eliminar este departamento? Se verificará que no tenga usuarios o documentos asociados antes de proceder."
        itemName={deleteDialog.department?.name}
        isDeleting={deleteDialog.isDeleting}
      />
    </div>
  )
}
