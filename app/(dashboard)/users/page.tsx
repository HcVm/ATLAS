"use client"

import { ClarityPageHeader } from "@/components/ui/clarity-header"

import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useState, useEffect } from "react"
import { CommercialPagination } from "@/components/commercial-pagination"
import { useDirectory } from "@/hooks/use-people"
import { checkPeopleLinks } from "@/lib/people-links"
import { Search, Filter, User, Edit, Trash2, Users, Mail, Calendar, Building2, MoreHorizontal, LayoutGrid, List, KeyRound } from "lucide-react"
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
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { useRouter } from "next/navigation"
import { toast } from "@/hooks/use-toast"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { resetUserPassword } from "@/app/actions/reset-password"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

export default function UsersPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()

  const [searchTerm, setSearchTerm] = useState("")
  const [viewMode, setViewMode] = useState<"table" | "grid">("grid")
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean
    user: any | null
    isDeleting: boolean
  }>({
    open: false,
    user: null,
    isDeleting: false,
  })

  const [resettingPassword, setResettingPassword] = useState(false)
  const [resetResult, setResetResult] = useState<{ message: string } | null>(null)

  const [confirmResetDialog, setConfirmResetDialog] = useState<{
    open: boolean
    userId: string | null
    company: any | null
  }>({
    open: false,
    userId: null,
    company: null
  })

  const router = useRouter()

  const allowed = user?.role === "admin" || (user?.role as string) === "support"
  const { rows: filteredUsers, pagination, loading, failed, refresh: fetchUsers } = useDirectory<{
    id: string; full_name: string; email: string; avatar_url: string | null; role: string; created_at: string
    departments: { name: string } | null
    companies: { id: string; name: string; code: string; color: string } | null
  }>("users", allowed ? user?.id : undefined, selectedCompany?.id, searchTerm)
  useEffect(() => {
    setDeleteDialog({ open: false, user: null, isDeleting: false })
    setConfirmResetDialog({ open: false, company: null, userId: null })
    setResetResult(null)
  }, [user?.id, selectedCompany?.id])

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "admin":
        return <Badge className="bg-gradient-to-r from-slate-600 to-slate-700 text-white shadow-sm">Administrador</Badge>
      case "supervisor":
        return <Badge className="bg-gradient-to-r from-slate-500 to-slate-600 text-white shadow-sm">Supervisor</Badge>
      case "user":
        return <Badge variant="secondary" className="bg-gradient-to-r from-slate-100 to-slate-200 text-slate-700 shadow-sm">Usuario</Badge>
      case "support":
        return <Badge className="bg-gradient-to-r from-indigo-500 to-indigo-600 text-white shadow-sm">Soporte</Badge>
      default:
        return <Badge variant="outline">{role}</Badge>
    }
  }

  const getCompanyBadge = (company: any) => {
    if (!company) return <Badge variant="outline">Sin empresa</Badge>
    return (
      <Badge
        className="inline-flex items-center gap-1.5"
        style={{
          backgroundColor: company.color ? `${company.color}20` : "#e2e8f0",
          color: company.color || "#475569",
        }}
      >
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: company.color || "#475569" }}></span>
        {company.code || company.name}
      </Badge>
    )
  }

  const handleDeleteClick = (userToDelete: any) => {
    setDeleteDialog({
      open: true,
      user: userToDelete,
      isDeleting: false,
    })
  }

  const handleDeleteConfirm = async () => {
    if (!deleteDialog.user) return

    try {
      setDeleteDialog((prev) => ({ ...prev, isDeleting: true }))

      const { hasDocuments, hasRelated } = await checkPeopleLinks("user", deleteDialog.user.id)
      if (hasDocuments) {
        toast({ title: "No se puede eliminar", description: "Este usuario tiene documentos asociados. Transfiere o elimina los documentos primero.", variant: "destructive" })
        setDeleteDialog((prev) => ({ ...prev, isDeleting: false }))
        return
      }

      if (hasRelated) {
        toast({ title: "No se puede eliminar", description: "Este usuario tiene movimientos de documentos asociados.", variant: "destructive" })
        setDeleteDialog((prev) => ({ ...prev, isDeleting: false }))
        return
      }

      const { error } = await supabase.from("profiles").delete().eq("id", deleteDialog.user.id)
      if (error) throw error

      fetchUsers()
      toast({ title: "Usuario eliminado", description: "El usuario ha sido eliminado correctamente." })
      setDeleteDialog({ open: false, user: null, isDeleting: false })
    } catch (error: any) {
      console.error("Error deleting user:", error)
      toast({ title: "Error al eliminar", description: "No se pudo eliminar el usuario: " + error.message, variant: "destructive" })
      setDeleteDialog((prev) => ({ ...prev, isDeleting: false }))
    }
  }

  const handlePasswordResetClick = (userId: string, company: any) => {
    if (!company?.code) {
      toast({ title: "Error", description: "El usuario no tiene una empresa asignada o código de empresa para determinar la contraseña predeterminada.", variant: "destructive" })
      return
    }
    setConfirmResetDialog({ open: true, userId, company })
  }

  const executePasswordReset = async () => {
    const { userId, company } = confirmResetDialog
    if (!userId || !company) return

    setResettingPassword(true)
    try {
      const result = await resetUserPassword(userId, company.code)
      if (result.success) {
        toast({
          title: "Contraseña Restablecida Exitosamente",
          description: "La contraseña ha sido actualizada.",
          className: "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400"
        })

        try {
          const pass = result.message?.split(': ')[1]
          if (pass) {
            await navigator.clipboard.writeText(pass.trim())
            toast({ title: "Copiado", description: "Nueva contraseña copiada al portapapeles" })
          }
        } catch (e) {
          console.error("Clipboard error", e)
        }
        alert(result.message)
      } else {
        toast({ title: "Error", description: result.error, variant: "destructive" })
      }
    } catch (err) {
      toast({ title: "Error", description: "Ocurrió un error inesperado al contactar con el servidor.", variant: "destructive" })
    } finally {
      setResettingPassword(false)
      setConfirmResetDialog({ open: false, userId: null, company: null })
    }
  }


  // Allow admin AND support
  if (user?.role !== "admin" && (user?.role as string) !== "support") {
    return (
      <div className="text-center py-10">
        <h1 className="atlas-heading">Acceso Denegado</h1>
        <p className="text-muted-foreground">No tienes permisos para acceder a esta página. Se requiere rol de Administrador o Soporte.</p>
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-6">
      <ClarityPageHeader
        eyebrow={selectedCompany ? selectedCompany.name : "Administración"}
        title="Usuarios"
        description={selectedCompany ? `Gestión de cuentas para ${selectedCompany.name}` : "Administración global de usuarios"}
        actions={
          <div className="text-xs bg-muted border border-border rounded-full px-3.5 py-2 text-muted-foreground inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-coral-ink" />
            Alta desde la página pública de registro
          </div>
        }
      />

      {/* Inline Search & View Switch */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nombre, email, empresa o departamento..."
            className="pl-9 bg-card"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-border bg-card p-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setViewMode("table")}
              className={`h-8 w-8 rounded-lg ${viewMode === "table" ? "bg-muted text-foreground" : "text-muted-foreground"}`}
              title="Vista de lista"
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setViewMode("grid")}
              className={`h-8 w-8 rounded-lg ${viewMode === "grid" ? "bg-muted text-foreground" : "text-muted-foreground"}`}
              title="Vista de tarjetas"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
          <Button variant="outline" size="icon" className="h-10 w-10 rounded-xl" onClick={fetchUsers} title="Actualizar">
            <Filter className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      </div>

      {failed ? (
        <div role="alert" className="rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-sm text-foreground">No se pudieron cargar los usuarios.</p>
          <Button variant="outline" size="sm" className="mt-3 rounded-xl" onClick={fetchUsers}>Reintentar</Button>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-border bg-card py-20 text-center">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-border border-t-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">Cargando usuarios...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card py-16 px-4 text-center">
          <Users className="mx-auto mb-3 h-7 w-7 text-muted-foreground/60" />
          <h3 className="text-base font-semibold text-foreground">No se encontraron usuarios</h3>
          <p className="mt-1 max-w-sm mx-auto text-sm text-muted-foreground">
            {searchTerm
              ? "Intenta ajustar los términos de búsqueda."
              : selectedCompany
                ? `No hay usuarios registrados en ${selectedCompany.name}.`
                : "No hay usuarios en el sistema actualmente."}
          </p>
        </div>
      ) : viewMode === "table" ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
          {filteredUsers.map((userItem) => (
            <div
              key={userItem.id}
              className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <Avatar className="h-9 w-9 shrink-0 border border-border">
                  <AvatarImage src={userItem.avatar_url || ""} />
                  <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
                    {userItem.full_name?.split(" ").map((n: string) => n[0]).join("").toUpperCase() || "??"}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{userItem.full_name || "Sin nombre"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {userItem.email}
                    {userItem.departments?.name ? ` · ${userItem.departments.name}` : " · Sin depto."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                {getCompanyBadge(userItem.companies)}
                {getRoleBadge(userItem.role)}
              </div>

              <div className="flex items-center justify-end gap-1.5 sm:shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg px-3 text-xs"
                  onClick={() => router.push(`/users/edit/${userItem.id}`)}
                >
                  Editar
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52 rounded-xl">
                    <DropdownMenuItem onClick={() => router.push(`/users/edit/${userItem.id}`)}>
                      <Edit className="mr-2 h-4 w-4" /> Editar Perfil
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handlePasswordResetClick(userItem.id, userItem.companies)}>
                      <KeyRound className="mr-2 h-4 w-4" /> Restablecer Contraseña
                    </DropdownMenuItem>
                    {userItem.id !== user?.id && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => handleDeleteClick(userItem)} className="text-red-600 focus:text-red-600">
                          <Trash2 className="mr-2 h-4 w-4" /> Eliminar Usuario
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredUsers.map((userItem) => (
            <div key={userItem.id} className="flex flex-col rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar className="h-10 w-10 shrink-0 border border-border">
                    <AvatarImage src={userItem.avatar_url || ""} />
                    <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
                      {userItem.full_name?.split(" ").map((n: string) => n[0]).join("").toUpperCase() || "??"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-foreground">{userItem.full_name || "Sin nombre"}</h3>
                    <p className="truncate text-xs text-muted-foreground">{userItem.email}</p>
                  </div>
                </div>
                {getRoleBadge(userItem.role)}
              </div>
              <div className="space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
                <div className="flex items-center justify-between gap-2">
                  <span>Departamento</span>
                  <span className="truncate font-medium text-foreground">{userItem.departments?.name || "N/A"}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Empresa</span>
                  {getCompanyBadge(userItem.companies)}
                </div>
              </div>
              <div className="mt-auto flex items-center justify-end gap-1 border-t border-border pt-3">
                <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg" onClick={() => handlePasswordResetClick(userItem.id, userItem.companies)} title="Restablecer contraseña">
                  <KeyRound className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg" onClick={() => router.push(`/users/edit/${userItem.id}`)} title="Editar">
                  <Edit className="h-4 w-4" />
                </Button>
                {userItem.id !== user?.id && (
                  <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg text-red-600" onClick={() => handleDeleteClick(userItem)} title="Eliminar">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <CommercialPagination {...pagination} label="usuarios" />
      <DeleteConfirmationDialog
        open={deleteDialog.open}
        onOpenChange={(open) => setDeleteDialog((prev) => ({ ...prev, open }))}
        onConfirm={handleDeleteConfirm}
        title="Eliminar Usuario"
        description="¿Estás seguro de que deseas eliminar este usuario? Se verificará que no tenga documentos o movimientos asociados antes de proceder."
        itemName={deleteDialog.user?.full_name}
        isDeleting={deleteDialog.isDeleting}
      />

      <AlertDialog open={confirmResetDialog.open} onOpenChange={(open) => !resettingPassword && setConfirmResetDialog(prev => ({ ...prev, open }))}>
        <AlertDialogContent className="bg-white dark:bg-slate-950 border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-500">
              <KeyRound className="h-5 w-5" />
              Restablecer Contraseña
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3 pt-2 text-muted-foreground">
              <p>
                Estás a punto de restablecer la contraseña para un usuario de la empresa <span className="font-bold text-foreground bg-muted px-1.5 py-0.5 rounded">{confirmResetDialog.company?.name || confirmResetDialog.company?.code}</span>.
              </p>
              <div className="bg-amber-50 dark:bg-amber-950/30 p-3 rounded-lg border border-amber-100 dark:border-amber-900/50 text-amber-800 dark:text-amber-200 text-sm">
                <strong>Advertencia de Seguridad:</strong> La contraseña actual dejará de funcionar inmediatamente. La nueva contraseña se generará basada en el patrón predeterminado de la empresa.
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resettingPassword}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                executePasswordReset()
              }}
              disabled={resettingPassword}
              className="bg-amber-600 hover:bg-amber-700 text-white border-none"
            >
              {resettingPassword ? "Restableciendo..." : "Confirmar Restablecimiento"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
