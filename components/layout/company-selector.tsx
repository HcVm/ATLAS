"use client"

import { useState } from "react"
import { Check, Building2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useAuth } from "@/lib/auth-context"
import { useCompany, type Company } from "@/lib/company-context"
import { toast } from "sonner"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export function CompanySelector({ prompt = false }: { prompt?: boolean }) {
  const { user, setSelectedCompanyId } = useAuth()
  const { allCompanies, selectedCompany, setSelectedCompany, refreshCompanies, createCompany, loading } = useCompany()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [view, setView] = useState<"list" | "create">("list")
  const [newCompany, setNewCompany] = useState<{
    name: string
    code: string
    ruc: string
    color: string
    description: string
    address: string
    logoFile: File | null
  }>({
    name: "",
    code: "",
    ruc: "",
    color: "#1348C7",
    description: "",
    address: "",
    logoFile: null
  })
  const [creating, setCreating] = useState(false)

  const handleCompanySelect = (company: Company | null) => {
    console.log("COMPANY SELECTOR: Selecting company:", company)

    // Actualizar en el contexto de empresa
    setSelectedCompany(company)

    // Actualizar en el contexto de autenticación
    setSelectedCompanyId(company?.id || null)

    if (company) {
      toast.success(`Empresa Seleccionada: ${company.name}`)
    } else {
      toast.success("Modo General Activado - Toda la información es visible")
    }
    setDialogOpen(false)
  }

  const handleCreateCompany = async () => {
    if (!newCompany.name || !newCompany.code) {
      toast.error("Nombre y Código son requeridos")
      return
    }

    setCreating(true)
    const created = await createCompany({
      name: newCompany.name,
      code: newCompany.code,
      ruc: newCompany.ruc || null,
      color: newCompany.color,
      description: newCompany.description || null,
      address: newCompany.address || null
    }, newCompany.logoFile || undefined)

    setCreating(false)
    if (created) {
      setView("list")
      setNewCompany({
        name: "",
        code: "",
        ruc: "",
        color: "#1348C7",
        description: "",
        address: "",
        logoFile: null
      })
    }
  }

  const handleReload = async () => {
    setRefreshing(true)
    toast.info("Recargando lista de empresas...")
    await refreshCompanies()
    setRefreshing(false)
  }

  // No mostrar si no es admin
  if (user?.role !== "admin") {
    return null
  }

  // Mostrar loading si está cargando
  if (loading) {
    return <div className="w-9 md:w-36 h-9 bg-muted animate-pulse rounded-md"></div>
  }

  // Asegurar que allCompanies sea un array
  const companies = Array.isArray(allCompanies) ? allCompanies : []

  return (
    <>
      {/* Botón para abrir el selector visual */}
      <Button
        variant={prompt ? "default" : "outline"}
        aria-label={prompt ? "Seleccionar empresa" : selectedCompany ? "Cambiar empresa, " + selectedCompany.name : "Cambiar empresa, todas"}
        className={prompt ? "rounded-full" : "flex h-9 items-center gap-2 rounded-full border-border bg-card px-2 md:px-3 text-foreground hover:bg-muted"}
        onClick={() => setDialogOpen(true)}
      >
        {prompt ? <><Building2 />Seleccionar empresa</> : selectedCompany ? (
          <>
            <div
              className="flex h-5 min-w-5 max-w-14 items-center justify-center truncate rounded-md px-1 text-[10px] font-semibold text-white"
              style={{ backgroundColor: selectedCompany.color || "#1348C7" }}
            >
              {selectedCompany.code.toUpperCase()}
            </div>
            <span className="hidden md:inline max-w-[130px] truncate text-xs font-medium">{selectedCompany.name}</span>
          </>
        ) : (
          <>
            <div className="flex h-5 w-5 items-center justify-center rounded-md bg-primary text-[10px] font-semibold text-primary-foreground">
              G
            </div>
            <span className="hidden md:inline text-xs font-medium">Todas</span>
          </>
        )}
      </Button>

      <Dialog open={dialogOpen} onOpenChange={(open) => {
        setDialogOpen(open)
        if (!open) setTimeout(() => setView("list"), 300) // Reset after animation
      }}>
        <DialogContent className="sm:max-w-[700px] max-h-[90dvh] overflow-y-auto border-border bg-card p-4 sm:p-6">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-center text-2xl font-bold tracking-tight text-foreground">
              {view === "list" ? "Seleccionar Organización" : "Nueva Organización"}
            </DialogTitle>
            <p className="mt-1 text-center text-sm text-muted-foreground">
              {view === "list"
                ? "Administra múltiples empresas desde una sola cuenta"
                : "Ingresa los datos de la empresa para comenzar a operar"}
            </p>
          </DialogHeader>

          {view === "list" ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {/* Opción General */}
                <Button type="button" variant="ghost"
                  className={`group relative h-auto min-w-0 whitespace-normal flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border p-5 transition-colors ${selectedCompany === null
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                    }`}
                  onClick={() => handleCompanySelect(null)}
                >
                  <div className={`flex h-12 w-12 items-center justify-center rounded-xl transition-colors ${selectedCompany === null ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground group-hover:text-primary"
                    }`}>
                    <Building2 className="h-6 w-6" />
                  </div>
                  <div className="text-center">
                    <h3 className="text-sm font-semibold text-foreground">Vista Global</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">Todas las empresas</p>
                  </div>

                  {selectedCompany === null && (
                    <div className="absolute right-3 top-3 rounded-full bg-primary p-1 text-primary-foreground">
                      <Check className="h-3 w-3" />
                    </div>
                  )}
                </Button>
                {/* Empresas */}
                {companies.map((company) => (
                  <Button type="button" variant="ghost"
                    key={company.id}
                    className={`group relative h-auto min-w-0 whitespace-normal flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border p-5 transition-colors ${selectedCompany?.id === company.id
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                      }`}
                    onClick={() => handleCompanySelect(company)}
                  >
                    <div
                      className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl text-base font-bold text-white"
                      style={{ backgroundColor: !company.logo_url ? (company.color || "#0F172A") : "transparent" }}
                    >
                      {company.logo_url ? (
                        <img src={company.logo_url} alt={company.code} className="h-full w-full object-contain p-1" />
                      ) : (
                        company.code.substring(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="w-full text-center">
                      <h3 className="truncate px-2 font-mono text-sm font-semibold text-foreground">{company.code}</h3>
                      <p className="mt-0.5 w-full truncate text-xs text-muted-foreground">{company.name}</p>
                    </div>

                    {selectedCompany?.id === company.id && (
                      <div className="absolute right-3 top-3 rounded-full bg-primary p-1 text-primary-foreground">
                        <Check className="h-3 w-3" />
                      </div>
                    )}
                  </Button>
                ))}

                {/* Añadir nueva empresa */}
                <Button type="button" variant="ghost"
                  className="group h-auto min-w-0 whitespace-normal flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-5 transition-colors hover:border-primary/50 hover:bg-muted/40"
                  onClick={() => setView("create")}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                    <Plus className="h-6 w-6" />
                  </div>
                  <div className="text-center">
                    <h3 className="text-sm font-semibold text-foreground group-hover:text-primary">Nueva Empresa</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">Registrar organización</p>
                  </div>
                </Button>
              </div>

              <div className="mt-6 flex justify-center border-t border-border pt-4">
                <Button
                  variant="ghost"
                  onClick={handleReload}
                  className="gap-2 text-muted-foreground hover:text-foreground"
                  disabled={refreshing}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`lucide lucide-refresh-cw h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                  >
                    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                    <path d="M21 3v5h-5" />
                    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                    <path d="M8 16H3v5" />
                  </svg>
                  Sincronizar Lista
                </Button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nombre</Label>
                  <Input
                    id="name"
                    placeholder="Ej. Comercial Andina S.A.C."
                    value={newCompany.name}
                    onChange={(e) => setNewCompany({ ...newCompany, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="code">Código</Label>
                  <Input
                    id="code"
                    placeholder="Ej. ANDINA"
                    value={newCompany.code}
                    onChange={(e) => setNewCompany({ ...newCompany, code: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="ruc">RUC (Opcional)</Label>
                <Input
                  id="ruc"
                  placeholder="Ej. 20123456789"
                  value={newCompany.ruc}
                  onChange={(e) => setNewCompany({ ...newCompany, ruc: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Descripción</Label>
                <Textarea
                  id="description"
                  placeholder="Breve descripción de la empresa"
                  value={newCompany.description}
                  onChange={(e) => setNewCompany({ ...newCompany, description: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">Dirección</Label>
                <Input
                  id="address"
                  placeholder="Dirección fiscal"
                  value={newCompany.address}
                  onChange={(e) => setNewCompany({ ...newCompany, address: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="color">Color de Marca</Label>
                <div className="flex gap-2">
                  <Input
                    id="color"
                    type="color"
                    className="w-12 h-10 p-1 cursor-pointer"
                    value={newCompany.color}
                    onChange={(e) => setNewCompany({ ...newCompany, color: e.target.value })}
                  />
                  <Input
                    placeholder="#1348C7"
                    value={newCompany.color}
                    onChange={(e) => setNewCompany({ ...newCompany, color: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="logo">Logo (Imagen)</Label>
                <Input
                  id="logo"
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null
                    setNewCompany({ ...newCompany, logoFile: file })
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  Formatos recomendados: PNG, JPG o SVG.
                </p>
              </div>

              <div className="mt-6 flex justify-end gap-3 border-t border-border pt-4">
                <Button variant="outline" onClick={() => setView("list")} disabled={creating}>
                  Cancelar
                </Button>
                <Button onClick={handleCreateCompany} disabled={creating}>
                  {creating ? "Creando..." : "Crear Empresa"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog >
    </>
  )
}
