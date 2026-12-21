"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, Download, FileSpreadsheet, Calendar, Filter } from "lucide-react"
import Link from "next/link"

export default function ExportSalesDataPage() {
  return (
    <GuideReader titles={["Preparar Vista", "Formato de Salida", "Descarga"]} intro={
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
            <Download className="h-8 w-8 text-green-600 dark:text-green-400" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Exportar Datos
            </h1>
            <p className="text-muted-foreground mt-1">
              Descarga reportes para análisis externo y contabilidad
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-green-600 font-bold">1</div>
            <CardTitle className="text-xl">Preparar Vista</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="flex items-start gap-4 p-4 bg-card rounded-lg border border-border">
            <Filter className="h-6 w-6 text-green-500 mt-1" />
            <div>
              <h4 className="font-semibold text-slate-700 dark:text-slate-200">Aplica Filtros Previos</h4>
              <p className="text-sm text-muted-foreground">
                El sistema exportará lo que ves en pantalla. Si solo necesitas las ventas de &quot;Agosto 2024&quot; o de un &quot;Vendedor X&quot;, filtra la tabla antes de exportar.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Formato de Salida</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 bg-teal-50 dark:bg-teal-900/20 rounded-lg border border-teal-100 dark:border-teal-800 flex items-center gap-3">
                <FileSpreadsheet className="h-8 w-8 text-green-600" />
                <div>
                  <span className="font-bold text-slate-700 dark:text-slate-200">Excel (.xlsx)</span>
                  <p className="text-xs text-slate-500">Ideal para tablas dinámicas y cálculos.</p>
                </div>
              </div>
              <div className="p-4 bg-teal-50 dark:bg-teal-900/20 rounded-lg border border-teal-100 dark:border-teal-800 flex items-center gap-3">
                <div className="h-8 w-8 flex items-center justify-center font-mono font-bold text-slate-600 border border-slate-300 rounded bg-white">CSV</div>
                <div>
                  <span className="font-bold text-slate-700 dark:text-slate-200">CSV</span>
                  <p className="text-xs text-slate-500">Texto plano para importación a otros sistemas.</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">3</div>
              <CardTitle className="text-xl">Descarga</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-100 dark:border-blue-800 text-center">
              <p className="text-sm text-blue-800 dark:text-blue-200">
                El archivo se generará en segundo plano. Para reportes masivos (+10,000 registros), recibirás una notificación cuando la descarga esté lista.
              </p>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
