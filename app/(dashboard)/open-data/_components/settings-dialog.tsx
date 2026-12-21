"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Settings, Plus, Archive, Trash2, Edit2, Check, RefreshCw, Save } from "lucide-react"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import { OpenDataCatalog, SystemConfig, CATALOG_ICONS, CATALOG_COLORS } from "@/types/open-data"
import { useRouter } from "next/navigation"

interface SettingsDialogProps {
    initialConfig: {
        year: string
        catalogs: OpenDataCatalog[]
    }
}

export function SettingsDialog({ initialConfig }: SettingsDialogProps) {
    const router = useRouter()
    const [open, setOpen] = useState(false)
    const [currentYear, setCurrentYear] = useState(initialConfig.year)
    const [catalogs, setCatalogs] = useState<OpenDataCatalog[]>(initialConfig.catalogs)
    const [isLoading, setIsLoading] = useState(false)

    // New Catalog Form State
    const [newCatalog, setNewCatalog] = useState<{
        id: string
        name: string
        description: string
        color: string
        icon: string
        full_name: string
    }>({
        id: "",
        name: "",
        description: "",
        color: CATALOG_COLORS[0].value,
        icon: CATALOG_ICONS[0].icon,
        full_name: "",
    })

    // Refresh data when dialog opens
    useEffect(() => {
        if (open) {
            refreshData()
        }
    }, [open])

    const refreshData = async () => {
        // Re-fetch catalogs
        const { data: catData } = await supabase
            .from("open_data_catalogs")
            .select("*")
            .order("created_at", { ascending: false })

        if (catData) setCatalogs(catData as OpenDataCatalog[])

        // Re-fetch Year
        const { data: confData } = await supabase
            .from("system_config")
            .select("value")
            .eq("key", "current_fiscal_year")
            .single()

        if (confData) setCurrentYear(confData.value)
    }

    const handleUpdateYear = async () => {
        setIsLoading(true)
        try {
            const { error } = await supabase
                .from("system_config")
                .upsert({ key: "current_fiscal_year", value: currentYear })

            if (error) throw error
            toast.success("Año fiscal actualizado correctamente")
            router.refresh()
        } catch (error) {
            console.error(error)
            toast.error("Error al actualizar año fiscal")
        } finally {
            setIsLoading(false)
        }
    }

    const handleToggleStatus = async (id: string, currentStatus: string) => {
        const newStatus = currentStatus === 'active' ? 'inactive' : 'active'
        try {
            const { error } = await supabase
                .from("open_data_catalogs")
                .update({ status: newStatus })
                .eq("id", id)

            if (error) throw error

            setCatalogs(prev => prev.map(c => c.id === id ? { ...c, status: newStatus } : c))
            toast.success(`Catálogo ${newStatus === 'active' ? 'activado' : 'archivado'}`)
            router.refresh()
        } catch (error) {
            toast.error("Error al cambiar estado")
        }
    }

    const handleCreateCatalog = async () => {
        if (!newCatalog.id || !newCatalog.name || !newCatalog.full_name) {
            toast.error("Por favor complete los campos obligatorios")
            return
        }

        setIsLoading(true)
        try {
            const { error } = await supabase
                .from("open_data_catalogs")
                .insert([{ ...newCatalog, status: 'active' }])

            if (error) throw error

            toast.success("Catálogo creado exitosamente")

            // Reset form
            setNewCatalog({
                id: "",
                name: "",
                description: "",
                color: CATALOG_COLORS[0].value,
                icon: CATALOG_ICONS[0].icon,
                full_name: "",
            })

            refreshData()
            router.refresh()
        } catch (error) {
            console.error(error)
            toast.error("Error al crear catálogo")
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size="icon" className="h-10 w-10">
                    <Settings className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent className="atlas-dialog sm:max-w-3xl">
                <DialogHeader className="atlas-dialog-header">
                    <DialogTitle className="flex items-center gap-2">
                        <Settings className="h-5 w-5 text-primary shrink-0" />
                        Configuración de Datos Abiertos
                    </DialogTitle>
                    <DialogDescription>
                        Administre catálogos, vigencia y parámetros del sistema.
                    </DialogDescription>
                </DialogHeader>

                <Tabs defaultValue="catalogs" className="flex-1 min-h-0 flex flex-col">
                    <div className="shrink-0 px-4 sm:px-6 py-2.5 bg-card border-b border-border">
                        <TabsList className="grid w-full grid-cols-2 max-w-[400px]">
                            <TabsTrigger value="catalogs">Catálogos Electrónicos</TabsTrigger>
                            <TabsTrigger value="general">Configuración General</TabsTrigger>
                        </TabsList>
                    </div>

                    <TabsContent value="catalogs" className="flex-1 min-h-0 m-0 overflow-hidden data-[state=active]:flex">
                        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                            {/* List Section */}
                            <div className="flex-1 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-border overflow-hidden">
                                <div className="px-4 py-2.5 border-b border-border bg-muted/40 flex justify-between items-center shrink-0">
                                    <span className="text-xs font-medium text-muted-foreground font-mono tracking-tight uppercase">
                                        Catálogos Existentes ({catalogs.length})
                                    </span>
                                    <Button variant="ghost" size="icon" onClick={refreshData} disabled={isLoading} className="h-7 w-7">
                                        <RefreshCw className={`h-3.5 w-3.5 text-muted-foreground ${isLoading ? 'animate-spin' : ''}`} />
                                    </Button>
                                </div>
                                <ScrollArea className="flex-1 min-h-0">
                                    <div className="divide-y divide-border">
                                        {catalogs.map((catalog) => (
                                            <div key={catalog.id} className="p-4 hover:bg-muted/35 transition-colors">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex gap-3 min-w-0">
                                                        <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${catalog.color} flex items-center justify-center text-lg select-none shrink-0 ring-1 ring-inset ring-black/10 dark:ring-white/10`}>
                                                            {catalog.icon}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <h4 className="font-semibold text-foreground text-sm">
                                                                    {catalog.name}
                                                                </h4>
                                                                {catalog.status === 'inactive' && (
                                                                    <Badge variant="secondary" className="text-[10px] h-4 px-1.5">Histórico</Badge>
                                                                )}
                                                            </div>
                                                            <p className="text-xs text-muted-foreground font-mono mt-0.5">{catalog.id}</p>
                                                            <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{catalog.description}</p>
                                                        </div>
                                                    </div>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className={`shrink-0 h-7 px-2.5 text-xs ${
                                                            catalog.status === 'active'
                                                                ? 'text-amber-700 dark:text-amber-300 border-amber-500/25 hover:bg-amber-500/10'
                                                                : 'text-emerald-700 dark:text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/10'
                                                        }`}
                                                        onClick={() => handleToggleStatus(catalog.id, catalog.status)}
                                                    >
                                                        {catalog.status === 'active' ? (
                                                            <><Archive className="h-3 w-3 mr-1" /> Archivar</>
                                                        ) : (
                                                            <><Check className="h-3 w-3 mr-1" /> Activar</>
                                                        )}
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </ScrollArea>
                            </div>

                            {/* Create Section */}
                            <div className="w-full lg:w-[310px] shrink-0 bg-muted/30 overflow-y-auto">
                                <div className="p-5 space-y-5">
                                    <div>
                                        <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5 mb-0.5">
                                            <Plus className="h-4 w-4 text-primary" /> Nuevo Catálogo
                                        </h3>
                                        <p className="text-xs text-muted-foreground">Agregue un nuevo Acuerdo Marco al sistema.</p>
                                    </div>

                                    <div className="space-y-3.5">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs">ID Acuerdo (Ej: EXT-CE-2026-1)</Label>
                                            <Input
                                                value={newCatalog.id}
                                                onChange={(e) => setNewCatalog(prev => ({ ...prev, id: e.target.value }))}
                                                className="h-9 bg-background"
                                                placeholder="EXT-CE-YYYY-X"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs">Nombre Corto</Label>
                                            <Input
                                                value={newCatalog.name}
                                                onChange={(e) => setNewCatalog(prev => ({ ...prev, name: e.target.value }))}
                                                className="h-9 bg-background"
                                                placeholder="Ej: Materiales de Aseo"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs">Nombre Completo (Oficial)</Label>
                                            <Input
                                                value={newCatalog.full_name}
                                                onChange={(e) => setNewCatalog(prev => ({ ...prev, full_name: e.target.value }))}
                                                className="h-9 bg-background"
                                                placeholder="Nombre completo del acuerdo..."
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs">Descripción</Label>
                                            <Input
                                                value={newCatalog.description}
                                                onChange={(e) => setNewCatalog(prev => ({ ...prev, description: e.target.value }))}
                                                className="h-9 bg-background"
                                                placeholder="Breve descripción..."
                                            />
                                        </div>

                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="space-y-1.5">
                                                <Label className="text-xs">Icono</Label>
                                                <Select value={newCatalog.icon} onValueChange={(val) => setNewCatalog(prev => ({ ...prev, icon: val }))}>
                                                    <SelectTrigger className="h-9 bg-background">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {CATALOG_ICONS.map((item) => (
                                                            <SelectItem key={item.icon} value={item.icon}>
                                                                <span className="mr-2">{item.icon}</span> {item.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label className="text-xs">Color</Label>
                                                <Select value={newCatalog.color} onValueChange={(val) => setNewCatalog(prev => ({ ...prev, color: val }))}>
                                                    <SelectTrigger className="h-9 bg-background">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {CATALOG_COLORS.map((item) => (
                                                            <SelectItem key={item.value} value={item.value}>
                                                                <div className="flex items-center gap-2">
                                                                    <div className={`w-3 h-3 rounded-full bg-gradient-to-br ${item.value}`} />
                                                                    {item.label}
                                                                </div>
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>

                                        <Button className="w-full mt-2" disabled={isLoading} onClick={handleCreateCatalog}>
                                            {isLoading ? "Creando..." : "Crear Catálogo"}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </TabsContent>

                    <TabsContent value="general" className="m-0 flex-1 min-h-0 overflow-y-auto p-6 data-[state=active]:block">
                        <div className="max-w-md space-y-4">
                            <div className="space-y-2">
                                <h3 className="text-base font-semibold text-foreground">Año Fiscal Vigente</h3>
                                <p className="text-sm text-muted-foreground">
                                    Este valor determina qué año se muestra como &quot;Año Vigente&quot; en el dashboard principal y se utiliza para cálculos de tendencias.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                <Input
                                    value={currentYear}
                                    onChange={(e) => setCurrentYear(e.target.value)}
                                    className="w-32 text-base font-mono tabular-nums"
                                    type="number"
                                />
                                <Button onClick={handleUpdateYear} disabled={isLoading}>
                                    <Save className="h-4 w-4 mr-1.5" />
                                    {isLoading ? "Guardando..." : "Guardar Cambios"}
                                </Button>
                            </div>
                        </div>
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    )
}
