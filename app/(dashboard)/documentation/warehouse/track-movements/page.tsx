"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, Truck, Search, Calendar, FileSpreadsheet } from "lucide-react"
import Link from "next/link"

export default function TrackMovementsPage() {
  return (
    <GuideReader titles={["Consulta Histórica", "Detalle de Operación", "Exportación"]} intro={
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
            <Truck className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Kardex de Movimientos
            </h1>
            <p className="text-muted-foreground mt-1">
              Registro histórico de entradas y salidas del Almacén General
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Consulta Histórica</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="flex items-center gap-4 p-4 bg-card rounded-lg border border-border">
            <Search className="h-6 w-6 text-blue-500" />
            <p className="text-sm text-muted-foreground">
              Accede a la pestaña <strong>&quot;Movimientos&quot;</strong> para ver el registro cronológico. Puedes filtrar por rango de fechas, tipo de operación (Compra, Venta, Ajuste) o usuario responsable.
            </p>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Detalle de Operación</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 bg-accent rounded-lg border border-indigo-100 dark:border-indigo-800">
                <div className="flex items-center gap-2 mb-2 font-semibold text-indigo-800 dark:text-indigo-200">
                  <Truck className="h-4 w-4" /> Tipo de Movimiento
                </div>
                <p className="text-sm text-muted-foreground">
                  Identifica si fue una Entrada (Compra, Devolución) o Salida (Venta, Merma).
                </p>
              </div>
              <div className="p-4 bg-accent rounded-lg border border-indigo-100 dark:border-indigo-800">
                <div className="flex items-center gap-2 mb-2 font-semibold text-indigo-800 dark:text-indigo-200">
                  <Calendar className="h-4 w-4" /> Fecha y Hora
                </div>
                <p className="text-sm text-muted-foreground">
                  Registro exacto del momento en que se afectó el stock.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-green-600 font-bold">3</div>
              <CardTitle className="text-xl">Exportación</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="flex items-center gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-100 dark:border-green-800 cursor-pointer hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors">
              <FileSpreadsheet className="h-6 w-6 text-green-600" />
              <div>
                <h4 className="font-semibold text-green-900 dark:text-green-200">Descargar Reporte</h4>
                <p className="text-xs text-green-700 dark:text-green-300">Genera un archivo Excel con los movimientos filtrados para auditoría.</p>
              </div>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
