"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, Boxes, Search, Filter, AlertTriangle } from "lucide-react"
import Link from "next/link"

export default function ViewInternalInventoryPage() {
  return (
    <GuideReader titles={["Diferencias Clave", "Filtros Específicos", "Control de Asignaciones"]} intro={
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className="flex flex-col gap-4 max-w-5xl mx-auto w-full"
      >
        <Link href="/documentation" className="inline-flex items-center text-sm text-slate-500 hover:text-primary dark:hover:text-blue-400 transition-colors">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Volver a Documentación
        </Link>

        <div className="flex items-center gap-4">
          <div className="p-3 bg-accent rounded-xl">
            <Boxes className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Inventario Interno
            </h1>
            <p className="text-muted-foreground mt-1">
              Control de suministros y activos para uso de la empresa
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Diferencias Clave</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="space-y-4">
            <p className="text-muted-foreground">
              A diferencia del almacén general, este inventario gestiona bienes que no son para la venta:
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3 bg-card rounded border border-border">
                <span className="font-semibold text-slate-700 dark:text-slate-200 block mb-1">Suministros</span>
                <span className="text-sm text-slate-500">Papelería, limpieza, repuestos.</span>
              </div>
              <div className="p-3 bg-card rounded border border-border">
                <span className="font-semibold text-slate-700 dark:text-slate-200 block mb-1">Activos Fijos</span>
                <span className="text-sm text-slate-500">Laptops, muebles, maquinaria (con serie única).</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Filtros Específicos</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                <Search className="h-5 w-5 text-primary" />
                <p className="text-sm text-purple-900 dark:text-purple-200">
                  Busca por código interno (ej. &quot;SUM-001&quot;) o descripción.
                </p>
              </div>
              <div className="flex items-center gap-3 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                <Filter className="h-5 w-5 text-primary" />
                <p className="text-sm text-purple-900 dark:text-purple-200">
                  Filtra por &quot;Categoría&quot; (Limpieza, Oficina) o &quot;Estado&quot; (Disponible, Asignado, En reparación).
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">3</div>
              <CardTitle className="text-xl">Control de Asignaciones</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="flex items-start gap-3 p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg border border-emerald-100 dark:border-emerald-800">
              <AlertTriangle className="h-6 w-6 text-emerald-500 mt-1" />
              <div>
                <h4 className="font-semibold text-emerald-800 dark:text-emerald-200">Trazabilidad</h4>
                <p className="text-sm text-emerald-700 dark:text-emerald-300 mt-1">
                  Para los activos fijos, puedes ver exactamente quién tiene asignado el equipo y en qué ubicación física se encuentra.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
