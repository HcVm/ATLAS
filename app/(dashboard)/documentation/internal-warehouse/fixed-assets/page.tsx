"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Monitor, TrendingDown, Tag, Plus, Calendar, AlertTriangle } from "lucide-react"
import Link from "next/link"

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
}

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
}

export default function FixedAssetsPage() {
  return (
    <div className="atlas-guide">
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
          <div className="p-3 bg-slate-200 dark:bg-slate-800 rounded-xl">
            <Monitor className="h-8 w-8 text-slate-700 dark:text-slate-300" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Gestión de Activos Fijos
            </h1>
            <p className="text-muted-foreground mt-1">
              Control, depreciación y seguimiento de bienes patrimoniales
            </p>
          </div>
        </div>
        <nav aria-label="En esta guía" className="grid gap-1 border-t border-primary/20 pt-3">
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-1">1. Registro de Activos</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-2">2. Asignación y Ubicación</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-3">3. Depreciación Automática</a>
        </nav>
      </motion.div>

      <Separator className="bg-slate-200 dark:bg-slate-800" />

      <motion.div 
        variants={container}
        initial="hidden"
        animate="show"
        className="grid w-full min-w-0 gap-5"
      >
        <motion.div variants={item}>
          <Card id="paso-1" className="overflow-hidden">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-slate-600 font-bold">1</div>
                <CardTitle className="text-xl">Registro de Activos</CardTitle>
              </div>
              <CardDescription className="sm:ml-11">
                Alta de nuevos bienes en el inventario patrimonial.
              </CardDescription>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="bg-muted p-4 rounded-lg border border-border space-y-4">
                <p className="text-muted-foreground">
                  Usa el botón <strong className="inline-flex items-center text-xs bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded"><Plus className="h-3 w-3 mr-1"/> Nuevo Activo</strong> e ingresa los datos críticos:
                </p>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-2 bg-card rounded border border-slate-100 dark:border-slate-800">
                    <span className="block font-semibold text-slate-700 dark:text-slate-200">Código Patrimonial</span>
                    <span className="text-slate-500">Etiqueta única de la empresa</span>
                  </div>
                  <div className="p-2 bg-card rounded border border-slate-100 dark:border-slate-800">
                    <span className="block font-semibold text-slate-700 dark:text-slate-200">Serie del Fabricante</span>
                    <span className="text-slate-500">S/N del equipo físico</span>
                  </div>
                  <div className="p-2 bg-card rounded border border-slate-100 dark:border-slate-800">
                    <span className="block font-semibold text-slate-700 dark:text-slate-200">Valor de Compra</span>
                    <span className="text-slate-500">Base para depreciación</span>
                  </div>
                  <div className="p-2 bg-card rounded border border-slate-100 dark:border-slate-800">
                    <span className="block font-semibold text-slate-700 dark:text-slate-200">Categoría</span>
                    <span className="text-slate-500">Define % de vida útil</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card id="paso-2" className="overflow-hidden">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
                <CardTitle className="text-xl">Asignación y Ubicación</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg flex items-start gap-3">
                  <Tag className="h-6 w-6 text-blue-500 mt-1" />
                  <div>
                    <h4 className="font-semibold text-blue-900 dark:text-blue-200">Custodio Responsable</h4>
                    <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                      Todo activo debe estar asignado a un empleado. Al cambiar de manos, se debe generar un acta de entrega/recepción digital.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card id="paso-3" className="overflow-hidden">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-red-600 font-bold">3</div>
                <CardTitle className="text-xl">Depreciación Automática</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex items-center gap-6 p-4 border border-border rounded-xl bg-card">
                <div className="p-3 bg-accent rounded-full">
                  <TrendingDown className="h-6 w-6 text-red-600" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-semibold">Cálculo Mensual</h4>
                  <p className="text-sm text-muted-foreground">
                    El sistema aplica la tasa anual (ej. 25% para laptops) y actualiza el valor neto en libros automáticamente cada cierre de mes.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>
    </div>
  )
}



