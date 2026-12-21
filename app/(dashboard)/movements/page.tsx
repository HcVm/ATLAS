"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { ArrowRight, FileText, Search, RefreshCw, Filter, ArrowUpRight, User, Calendar, MessageSquare, Info } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { ClarityPageHeader } from "@/components/ui/clarity-header"
import { cn } from "@/lib/utils"

// Variantes de animación
const containerVariants = {
   hidden: { opacity: 0 },
   visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
   }
}

const itemVariants = {
   hidden: { opacity: 0, y: 20 },
   visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.4 }
   }
}

// Departamentos hardcodeados con sus colores estándar
const STANDARD_DEPARTMENTS = [
   { id: "admin", name: "Administración", color: "#FF8C00" },
   { id: "almacen", name: "Almacén", color: "#20B2AA" },
   { id: "certificaciones", name: "Certificaciones", color: "#9370DB" },
   { id: "contabilidad", name: "Contabilidad", color: "#4169E1" },
   { id: "legal", name: "Legal", color: "#8A2BE2" },
   { id: "operaciones", name: "Operaciones", color: "#9ACD32" },
   { id: "recursos-humanos", name: "Recursos Humanos", color: "#FF6347" },
   { id: "tecnologia", name: "Tecnología", color: "#00CED1" },
]

// Función para obtener el color de texto basado en el color de fondo
const getTextColor = (backgroundColor: string) => {
   const hex = backgroundColor.replace("#", "")
   const r = Number.parseInt(hex.substr(0, 2), 16)
   const g = Number.parseInt(hex.substr(2, 2), 16)
   const b = Number.parseInt(hex.substr(4, 2), 16)
   const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
   return luminance > 0.5 ? "#000000" : "#FFFFFF"
}

const DepartmentBadge = ({ department, isDestination = false }: { department: any; isDestination?: boolean }) => {
   if (!department) {
      return (
         <Badge variant="outline" className="bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
            {isDestination ? "Destino desconocido" : "Origen desconocido"}
         </Badge>
      )
   }

   const backgroundColor = department.color || "#6B7280"
   const textColor = getTextColor(backgroundColor)

   return (
      <Badge
         className={cn(
            "transition-all duration-200 shadow-sm hover:shadow-md border-0 px-3 py-1 text-xs font-medium",
            isDestination && "ring-2 ring-offset-1 dark:ring-offset-slate-900"
         )}
         style={{
            backgroundColor,
            color: textColor,
            // borderColor: isDestination ? backgroundColor : undefined,
            // Forzamos el color del anillo para que coincida con el fondo si es destino
            boxShadow: isDestination ? `0 0 0 2px ${backgroundColor}` : undefined
         }}
      >
         {department.name}
         {isDestination && <ArrowUpRight className="ml-1 h-3 w-3 opacity-80" />}
      </Badge>
   )
}

export default function MovementsPage() {
   const { user } = useAuth()
   const { selectedCompany } = useCompany()
   const { toast } = useToast()

   const [movements, setMovements] = useState<any[]>([])
   const [departments, setDepartments] = useState<any[]>([])
   const [loading, setLoading] = useState(true)
   const [refreshing, setRefreshing] = useState(false)
   const [searchQuery, setSearchQuery] = useState("")
   const [departmentFilter, setDepartmentFilter] = useState<string>("all")

   useEffect(() => {
      if (user) {
         fetchMovements()
         fetchDepartments()
      }
   }, [user, selectedCompany])

   const fetchMovements = async (showRefreshing = false) => {
      try {
         if (showRefreshing) setRefreshing(true)
         else setLoading(true)

         // Determinar filtro de empresa
         const isAdmin = user?.role === "admin" || user?.role === "supervisor"
         const shouldFilterByCompany = !isAdmin || selectedCompany !== null
         const companyFilter = isAdmin ? selectedCompany?.id : user?.company_id

         // Para usuarios no admin, necesitamos hacer múltiples consultas debido a las limitaciones de Supabase
         let allMovements: any[] = []

         if (user && !isAdmin && user.department_id) {
            // Consulta 1: Movimientos donde el usuario creó el documento
            const { data: userCreatedMovements } = await supabase
               .from("document_movements")
               .select(`
            *,
            documents!inner (id, title, document_number, status, company_id, created_by, current_department_id),
            from_departments:departments!document_movements_from_department_id_fkey (id, name, color),
            to_departments:departments!document_movements_to_department_id_fkey (id, name, color),
            profiles!document_movements_moved_by_fkey (id, full_name, email)
          `)
               .eq("documents.created_by", user.id)
               .eq(shouldFilterByCompany && companyFilter ? "documents.company_id" : "id", shouldFilterByCompany && companyFilter ? companyFilter : "dummy") // Simplificado para evitar error en primera carga vacía

            // Consulta 2: Movimientos desde el departamento del usuario
            const { data: fromDeptMovements } = await supabase
               .from("document_movements")
               .select(`
             *,
             documents!inner (id, title, document_number, status, company_id, created_by, current_department_id),
             from_departments:departments!document_movements_from_department_id_fkey (id, name, color),
             to_departments:departments!document_movements_to_department_id_fkey (id, name, color),
             profiles!document_movements_moved_by_fkey (id, full_name, email)
          `)
               .eq("from_department_id", user.department_id)
               .eq(shouldFilterByCompany && companyFilter ? "documents.company_id" : "id", shouldFilterByCompany && companyFilter ? companyFilter : "dummy")

            // Consulta 3: Movimientos hacia el departamento del usuario
            const { data: toDeptMovements } = await supabase
               .from("document_movements")
               .select(`
             *,
             documents!inner (id, title, document_number, status, company_id, created_by, current_department_id),
             from_departments:departments!document_movements_from_department_id_fkey (id, name, color),
             to_departments:departments!document_movements_to_department_id_fkey (id, name, color),
             profiles!document_movements_moved_by_fkey (id, full_name, email)
          `)
               .eq("to_department_id", user.department_id)
               .eq(shouldFilterByCompany && companyFilter ? "documents.company_id" : "id", shouldFilterByCompany && companyFilter ? companyFilter : "dummy")

            const combinedMovements = [
               ...(userCreatedMovements || []),
               ...(fromDeptMovements || []),
               ...(toDeptMovements || []),
            ]

            // Eliminar duplicados basado en el ID
            const uniqueMovements = combinedMovements.filter(
               (movement, index, self) => index === self.findIndex((m) => m.id === movement.id),
            )
            allMovements = uniqueMovements

         } else if (user && !isAdmin && !user.department_id) {
            // Usuario sin departamento: solo documentos que creó
            const { data } = await supabase
               .from("document_movements")
               .select(`
             *,
             documents!inner (id, title, document_number, status, company_id, created_by, current_department_id),
             from_departments:departments!document_movements_from_department_id_fkey (id, name, color),
             to_departments:departments!document_movements_to_department_id_fkey (id, name, color),
             profiles!document_movements_moved_by_fkey (id, full_name, email)
          `)
               .eq("documents.created_by", user.id)
               .eq(shouldFilterByCompany && companyFilter ? "documents.company_id" : "id", shouldFilterByCompany && companyFilter ? companyFilter : "dummy")

            allMovements = data || []
         } else {
            // Admin: ver todos los movimientos
            let query = supabase.from("document_movements").select(`
           *,
           documents!inner (id, title, document_number, status, company_id, created_by, current_department_id),
           from_departments:departments!document_movements_from_department_id_fkey (id, name, color),
           to_departments:departments!document_movements_to_department_id_fkey (id, name, color),
           profiles!document_movements_moved_by_fkey (id, full_name, email)
        `)

            if (shouldFilterByCompany && companyFilter) {
               query = query.eq("documents.company_id", companyFilter)
            }

            const { data, error } = await query
            if (error) throw error
            allMovements = data || []
         }

         // Ordenar por fecha de creación (más reciente primero)
         allMovements.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
         setMovements(allMovements)
      } catch (error: any) {
         console.error("Error fetching movements:", error)
         toast({ title: "Error", description: "No se pudieron cargar los movimientos.", variant: "destructive" })
      } finally {
         setLoading(false)
         setRefreshing(false)
      }
   }

   const fetchDepartments = async () => {
      try {
         const isAdmin = user?.role === "admin" || user?.role === "supervisor"
         const shouldFilterByCompany = !isAdmin || selectedCompany !== null
         const companyFilter = isAdmin ? selectedCompany?.id : user?.company_id

         let query = supabase.from("departments").select("id, name, color, company_id").order("name")

         if (shouldFilterByCompany && companyFilter) {
            query = query.eq("company_id", companyFilter)
         }

         const { data } = await query

         // Eliminar duplicados usando Map
         const uniqueDepartmentsMap = new Map()
         data?.forEach((dept) => {
            if (!uniqueDepartmentsMap.has(dept.id)) uniqueDepartmentsMap.set(dept.id, dept)
         })

         setDepartments(Array.from(uniqueDepartmentsMap.values()).sort((a, b) => a.name.localeCompare(b.name)))
      } catch (error) {
         console.error("Error fetching departments:", error)
      }
   }

   const filteredMovements = movements.filter((movement) => {
      const matchesSearch =
         searchQuery === "" ||
         movement.documents?.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
         movement.documents?.document_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
         movement.from_departments?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
         movement.to_departments?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
         movement.profiles?.full_name?.toLowerCase().includes(searchQuery.toLowerCase())

      const matchesDepartment =
         departmentFilter === "all" ||
         movement.from_department_id === departmentFilter ||
         movement.to_department_id === departmentFilter

      return matchesSearch && matchesDepartment
   })

   const getPageTitle = () => {
      const isAdmin = user?.role === "admin" || user?.role === "supervisor"
      if (isAdmin) {
         if (selectedCompany === null) return "Movimientos - Vista General"
         else if (selectedCompany) return `Movimientos - ${selectedCompany.name}`
      }
      return "Movimientos de Documentos"
   }

   if (!user) {
      return (
         <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]">
            <div className="flex flex-col items-center gap-4">
               <RefreshCw className="h-8 w-8 animate-spin text-indigo-500" />
               <p className="text-slate-500">Verificando sesión...</p>
            </div>
         </div>
      )
   }

   return (
      <motion.div
         initial="hidden"
         animate="visible"
         variants={containerVariants}
         className="min-w-0 w-full space-y-5"
      >
         {/* Header */}
         <motion.div variants={itemVariants}>
            <ClarityPageHeader
               eyebrow={selectedCompany?.name || "Trazabilidad"}
               title={getPageTitle().replace(/^Movimientos\s*-\s*/i, "Movimientos · ")}
               description="Historial y seguimiento de pases entre departamentos"
               actions={
                  <Button
                     onClick={() => fetchMovements(true)}
                     disabled={refreshing}
                     variant="outline"
                     size="sm"
                     className="h-9"
                  >
                     <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", refreshing && "animate-spin")} />
                     {refreshing ? "Actualizando..." : "Actualizar"}
                  </Button>
               }
            />
         </motion.div>

         {/* Inline Filter Strip */}
         <motion.div variants={itemVariants} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
               <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
               <Input
                  placeholder="Buscar por título, número o persona..."
                  className="pl-9 bg-card"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
               />
            </div>
            <div className="flex flex-wrap items-center gap-2">
               <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                  <SelectTrigger className="w-[220px] bg-card">
                     <SelectValue placeholder="Todos los departamentos" />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="all">Todos los departamentos</SelectItem>
                     {departments.map((department) => (
                        <SelectItem key={department.id} value={department.id}>
                           <div className="flex items-center gap-2">
                              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: department.color || "#6B7280" }} />
                              {department.name}
                           </div>
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
               <span className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium tabular-nums text-muted-foreground">
                  {filteredMovements.length} movimientos
               </span>
            </div>
         </motion.div>

         {/* Content Feed */}
         <motion.div variants={itemVariants}>
            {loading ? (
               <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
                  {Array.from({ length: 4 }).map((_, i) => (
                     <div key={i} className="flex items-center gap-4 px-5 py-4">
                        <div className="space-y-2 flex-1">
                           <Skeleton className="h-4 w-[240px]" />
                           <Skeleton className="h-3.5 w-[180px]" />
                        </div>
                        <Skeleton className="h-6 w-28 rounded-full" />
                     </div>
                  ))}
               </div>
            ) : filteredMovements.length === 0 ? (
               <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 px-4 text-center">
                  <RefreshCw className="mb-3 h-7 w-7 text-muted-foreground/60" />
                  <h3 className="text-base font-semibold text-foreground">No se encontraron movimientos</h3>
                  <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                     No hay registros que coincidan con tus filtros actuales.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => { setSearchQuery(""); setDepartmentFilter("all"); }} className="mt-4 rounded-xl">
                     Limpiar filtros
                  </Button>
               </div>
            ) : (
               <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
                  <AnimatePresence>
                     {filteredMovements.map((movement) => (
                        <div
                           key={movement.id}
                           className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 lg:flex-row lg:items-center lg:justify-between"
                        >
                           <div className="min-w-0 flex-1 space-y-1">
                              {movement.documents ? (
                                 <Link href={`/documents/${movement.document_id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:underline">
                                    <span className="truncate">{movement.documents.title || "Documento sin título"}</span>
                                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                 </Link>
                              ) : (
                                 <span className="text-sm italic text-muted-foreground">Documento eliminado</span>
                              )}
                              <p className="truncate text-xs text-muted-foreground">
                                 <span className="font-mono">#{movement.documents?.document_number || "S/N"}</span>
                                 {" · "}
                                 {movement.profiles?.full_name || "Usuario desconocido"}
                                 {" · "}
                                 {format(new Date(movement.created_at), "dd MMM, HH:mm", { locale: es })}
                              </p>
                              {movement.notes && (
                                 <p className="line-clamp-1 text-xs italic text-muted-foreground">
                                    “{movement.notes}”
                                 </p>
                              )}
                           </div>

                           <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                              <DepartmentBadge department={movement.from_departments} />
                              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                              <DepartmentBadge department={movement.to_departments} isDestination />
                           </div>

                           <div className="flex items-center justify-end lg:shrink-0">
                              {movement.documents && (
                                 <Button variant="outline" size="sm" asChild className="h-8 rounded-lg px-3 text-xs">
                                    <Link href={`/documents/${movement.document_id}`}>Ver documento</Link>
                                 </Button>
                              )}
                           </div>
                        </div>
                     ))}
                  </AnimatePresence>
               </div>
            )}
         </motion.div>
      </motion.div>
   )
}
