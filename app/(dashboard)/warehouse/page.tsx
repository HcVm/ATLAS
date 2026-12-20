"use client"

import { Workbench } from "@/components/ui/workbench"
import { CompanyPrompt } from "@/components/layout/company-prompt"
import { useSummary } from "@/hooks/use-warehouse-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Package,
  TrendingUp,
  AlertTriangle,
  DollarSign,
  BarChart3,
  Plus,
  Eye,
  ArrowUpRight,
  ArrowDownRight,
  Barcode,
  Warehouse,
  Boxes,
  History,
  Activity,
  Zap,
  Clock,
} from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import Link from "next/link"
import { motion } from "framer-motion"
import { Skeleton } from "@/components/ui/skeleton"

interface WarehouseStats {
  totalProducts: number
  totalValue: number
  lowStockProducts: number
  outOfStockProducts: number
  totalMovements: number
  recentMovements: any[]
  topProducts: any[]
}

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

export default function WarehousePage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const hasWarehouseAccess =
    user?.role === "admin" ||
    user?.role === "supervisor" ||
    ["Almacén", "Contabilidad", "Operaciones", "Acuerdos Marco", "Administración"].includes(user?.departments?.name || "")
  const companyToUse = user?.role === "admin" ? selectedCompany : user?.company_id ? { id: user.company_id } : null
  const { data, loading, failed, refresh } = useSummary<WarehouseStats>(
    "atlas_warehouse_summary", hasWarehouseAccess && companyToUse?.id ? user?.id : undefined, companyToUse?.id,
  )
  const stats = data ?? {
    totalProducts: 0, totalValue: 0, lowStockProducts: 0, outOfStockProducts: 0,
    totalMovements: 0, recentMovements: [], topProducts: [],
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: "PEN",
    }).format(amount)
  }

  if (failed) return (
    <Card className="m-6 p-6 text-center" role="alert">
      No se pudo cargar el almacén.
      <Button variant="outline" className="ml-3" onClick={refresh}>Reintentar</Button>
    </Card>
  )
  if (!hasWarehouseAccess) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)] p-4">
        <Card className="w-full max-w-md text-center p-8 bg-card">
          <CardHeader>
            <div className="mx-auto p-4 bg-red-100 dark:bg-red-900/30 rounded-full mb-4">
               <AlertTriangle className="h-10 w-10 text-red-600 dark:text-red-400" />
            </div>
            <CardTitle className="text-2xl font-bold text-foreground">Acceso Restringido</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              No tienes los permisos necesarios para acceder al módulo de almacén.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (user?.role === "admin" && !companyToUse) {
    return <CompanyPrompt area="el inventario" />
  }

  if (!companyToUse) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)] p-4">
        <Card className="w-full max-w-md text-center p-8 bg-card">
          <CardHeader>
            <div className="mx-auto p-4 bg-muted rounded-full mb-4">
               <Warehouse className="h-10 w-10 text-slate-500" />
            </div>
            <CardTitle className="text-2xl font-bold text-foreground">Sin Empresa</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
               {user?.role === "admin"
                 ? "Selecciona una empresa para ver su inventario."
                 : "No tienes una empresa asignada. Contacta al administrador."}
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="space-y-6"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-foreground flex items-center gap-3 atlas-heading">
            <Warehouse className="h-10 w-10 shrink-0 rounded-xl bg-accent p-2 text-primary" />
            Almacén General
          </h1>
          <p className="text-muted-foreground mt-1">
            Gestión integral de inventario y movimientos
            {user?.role === "admin" && selectedCompany && (
              <span className="ml-2 font-medium text-slate-700 dark:text-slate-300">- {selectedCompany.name}</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            asChild
            className="rounded-full"
          >
            <Link href="/warehouse/supply-chain">
              <TrendingUp className="h-4 w-4 mr-2" />
              Compras y Disponibilidad
            </Link>
          </Button>
          <Button
            variant="outline"
            asChild
            className="rounded-full"
          >
            <Link href="/warehouse/inventory">
              <Boxes className="h-4 w-4 mr-2" />
              Inventario
            </Link>
          </Button>
          <Button
            asChild
            className="rounded-full px-5"
          >
            <Link href="/warehouse/products/new">
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Producto
            </Link>
          </Button>
        </div>
      </motion.div>

      {/* Estadísticas principales */}
      <Workbench title="Existencias" summary={
        <motion.div variants={itemVariants} className="atlas-metrics">
             {loading ? (
                [...Array(4)].map((_, i) => (
                   <Card key={i} className="bg-card">
                      <CardContent className="p-6">
                         <Skeleton className="h-4 w-24 mb-2" />
                         <Skeleton className="h-8 w-16" />
                      </CardContent>
                   </Card>
                ))
             ) : (
                <>
                   <Card className="border-none shadow-sm hover:shadow-md transition-all duration-300 bg-blue-50/50 dark:bg-blue-900/10 backdrop-blur-md">
                      <CardContent className="p-5 flex items-center justify-between">
                         <div>
                            <p className="text-sm font-medium text-muted-foreground">Total Productos</p>
                            <h3 className="text-3xl font-bold text-foreground mt-1">{stats.totalProducts}</h3>
                         </div>
                         <div className="p-3 rounded-xl bg-white/60 dark:bg-white/10 text-blue-500">
                            <Package className="h-6 w-6" />
                         </div>
                      </CardContent>
                   </Card>

                   <Card className="border-none shadow-sm hover:shadow-md transition-all duration-300 bg-emerald-50/50 dark:bg-emerald-900/10 backdrop-blur-md">
                      <CardContent className="p-5 flex items-center justify-between">
                         <div>
                            <p className="text-sm font-medium text-muted-foreground">Valor Total</p>
                            <h3 className="text-3xl font-bold text-foreground mt-1">{formatCurrency(stats.totalValue)}</h3>
                         </div>
                         <div className="p-3 rounded-xl bg-white/60 dark:bg-white/10 text-emerald-500">
                            <DollarSign className="h-6 w-6" />
                         </div>
                      </CardContent>
                   </Card>

                   <Card className="border-none shadow-sm hover:shadow-md transition-all duration-300 bg-amber-50/50 dark:bg-amber-900/10 backdrop-blur-md">
                      <CardContent className="p-5 flex items-center justify-between">
                         <div>
                            <p className="text-sm font-medium text-muted-foreground">Stock Bajo</p>
                            <h3 className="text-3xl font-bold text-foreground mt-1">{stats.lowStockProducts}</h3>
                         </div>
                         <div className="p-3 rounded-xl bg-white/60 dark:bg-white/10 text-amber-500">
                            <AlertTriangle className="h-6 w-6" />
                         </div>
                      </CardContent>
                   </Card>

                   <Card className="border-none shadow-sm hover:shadow-md transition-all duration-300 bg-red-50/50 dark:bg-red-900/10 backdrop-blur-md">
                      <CardContent className="p-5 flex items-center justify-between">
                         <div>
                            <p className="text-sm font-medium text-muted-foreground">Sin Stock</p>
                            <h3 className="text-3xl font-bold text-foreground mt-1">{stats.outOfStockProducts}</h3>
                         </div>
                         <div className="p-3 rounded-xl bg-white/60 dark:bg-white/10 text-red-500">
                            <TrendingUp className="h-6 w-6" />
                         </div>
                      </CardContent>
                   </Card>
                </>
             )}
          </motion.div>
      }>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          {/* Productos con mayor stock */}
          <motion.div variants={itemVariants}>
             <Card className="h-full bg-card overflow-hidden">
               <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
                 <CardTitle className="flex items-center gap-2 text-lg">
                   <Activity className="h-5 w-5 text-indigo-500" />
                   Top Stock
                 </CardTitle>
                 <CardDescription>
                   Productos con mayor disponibilidad
                 </CardDescription>
               </CardHeader>
               <CardContent className="p-0">
                 {loading ? (
                    <div className="p-6 space-y-4">
                       {[...Array(3)].map((_, i) => (
                          <div key={i} className="flex justify-between items-center">
                             <Skeleton className="h-10 w-10 rounded-full" />
                             <Skeleton className="h-4 w-1/2" />
                             <Skeleton className="h-4 w-16" />
                          </div>
                       ))}
                    </div>
                 ) : (
                   <div className="divide-y divide-slate-100 dark:divide-slate-800">
                     {stats.topProducts.length > 0 ? (
                       stats.topProducts.map((product, index) => (
                         <div
                           key={product.id}
                           className="flex items-center justify-between p-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors"
                         >
                           <div className="flex items-center gap-4">
                             <div className="w-8 h-8 rounded-full bg-muted text-muted-foreground flex items-center justify-center text-sm font-bold shadow-inner">
                               {index + 1}
                             </div>
                             <div>
                               <div className="font-semibold text-foreground">{product.name}</div>
                               <div className="text-xs text-slate-500 font-mono">{product.code}</div>
                             </div>
                           </div>
                           <Badge variant="secondary" className="font-mono text-sm bg-indigo-50 text-indigo-700 border-indigo-100 dark:bg-indigo-900/20 dark:text-indigo-400 dark:border-indigo-800">
                             {product.current_stock} un.
                           </Badge>
                         </div>
                       ))
                     ) : (
                       <div className="text-center text-muted-foreground py-12 flex flex-col items-center">
                          <Package className="h-10 w-10 text-slate-300 mb-2" />
                          <p>No hay productos registrados</p>
                       </div>
                     )}
                   </div>
                 )}
               </CardContent>
             </Card>
          </motion.div>

          {/* Movimientos recientes */}
          <motion.div variants={itemVariants}>
             <Card className="h-full bg-card overflow-hidden">
               <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
                 <CardTitle className="flex items-center gap-2 text-lg">
                   <History className="h-5 w-5 text-orange-500" />
                   Movimientos Recientes
                 </CardTitle>
                 <CardDescription>
                   Últimas entradas y salidas de inventario
                 </CardDescription>
               </CardHeader>
               <CardContent className="p-0">
                 {loading ? (
                    <div className="p-6 space-y-4">
                       {[...Array(3)].map((_, i) => (
                          <div key={i} className="flex justify-between items-center">
                             <Skeleton className="h-10 w-10 rounded-lg" />
                             <Skeleton className="h-4 w-1/3" />
                             <Skeleton className="h-6 w-12 rounded-full" />
                          </div>
                       ))}
                    </div>
                 ) : (
                   <div className="divide-y divide-slate-100 dark:divide-slate-800">
                     {stats.recentMovements.length > 0 ? (
                       stats.recentMovements.map((movement) => (
                         <div
                           key={movement.id}
                           className="flex items-center justify-between p-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors"
                         >
                           <div className="flex items-center gap-4">
                             <div
                               className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm ${
                                 movement.movement_type === "entrada"
                                   ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400"
                                   : "bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400"
                               }`}
                             >
                               {movement.movement_type === "entrada" ? (
                                 <ArrowUpRight className="h-5 w-5" />
                               ) : (
                                 <ArrowDownRight className="h-5 w-5" />
                               )}
                             </div>
                             <div>
                               <div className="font-medium text-foreground">
                                 {movement.products?.name || "Producto eliminado"}
                               </div>
                               <div className="text-xs text-slate-500 flex items-center gap-1">
                                 <Clock className="h-3 w-3" />
                                 {new Date(movement.movement_date).toLocaleDateString()}
                               </div>
                             </div>
                           </div>
                           <Badge
                             className={`font-mono text-sm ${
                                movement.movement_type === "entrada"
                                   ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-300"
                                   : "bg-red-100 text-red-700 hover:bg-red-100 dark:bg-red-900/40 dark:text-red-300"
                             }`}
                           >
                             {movement.movement_type === "entrada" ? "+" : "-"}
                             {movement.quantity}
                           </Badge>
                         </div>
                       ))
                     ) : (
                       <div className="text-center text-muted-foreground py-12 flex flex-col items-center">
                          <History className="h-10 w-10 text-slate-300 mb-2" />
                          <p>No hay movimientos recientes</p>
                       </div>
                     )}
                   </div>
                 )}
               </CardContent>
             </Card>
          </motion.div>
        </div>

        {/* Acciones rápidas */}
        <motion.div variants={itemVariants}>
          <Card className="bg-card overflow-hidden">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                 <Zap className="h-5 w-5 text-yellow-500" /> Acciones Rápidas
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <Link href="/warehouse/products/new" className="group">
                   <div className="h-full p-4 rounded-xl border border-border bg-card hover:border-orange-500 dark:hover:border-orange-500 transition-all flex items-center gap-4 shadow-sm hover:shadow-md">
                      <div className="p-3 rounded-lg bg-orange-50 dark:bg-orange-900/20 text-orange-600 group-hover:bg-orange-600 group-hover:text-white transition-colors">
                         <Plus className="h-6 w-6" />
                      </div>
                      <div>
                         <h4 className="font-semibold text-foreground">Nuevo Producto</h4>
                         <p className="text-xs text-slate-500">Registrar item</p>
                      </div>
                   </div>
                </Link>

                <Link href="/warehouse/inventory" className="group">
                   <div className="h-full p-4 rounded-xl border border-border bg-card hover:border-blue-500 dark:hover:border-blue-500 transition-all flex items-center gap-4 shadow-sm hover:shadow-md">
                      <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                         <Eye className="h-6 w-6" />
                      </div>
                      <div>
                         <h4 className="font-semibold text-foreground">Ver Inventario</h4>
                         <p className="text-xs text-slate-500">Consultar stock</p>
                      </div>
                   </div>
                </Link>

                <Link href="/warehouse/products?filter=low-stock" className="group">
                   <div className="h-full p-4 rounded-xl border border-border bg-card hover:border-amber-500 dark:hover:border-amber-500 transition-all flex items-center gap-4 shadow-sm hover:shadow-md">
                      <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                         <AlertTriangle className="h-6 w-6" />
                      </div>
                      <div>
                         <h4 className="font-semibold text-foreground">Stock Bajo</h4>
                         <p className="text-xs text-slate-500">Alertas activas</p>
                      </div>
                   </div>
                </Link>

                <Link href="/warehouse/lots-serials" className="group">
                   <div className="h-full p-4 rounded-xl border border-border bg-card hover:border-purple-500 dark:hover:border-purple-500 transition-all flex items-center gap-4 shadow-sm hover:shadow-md">
                      <div className="p-3 rounded-lg bg-purple-50 dark:bg-purple-900/20 text-purple-600 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                         <Barcode className="h-6 w-6" />
                      </div>
                      <div>
                         <h4 className="font-semibold text-foreground">Lotes y Series</h4>
                         <p className="text-xs text-slate-500">Trazabilidad</p>
                      </div>
                   </div>
                </Link>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </Workbench>
    </motion.div>
  )
}
