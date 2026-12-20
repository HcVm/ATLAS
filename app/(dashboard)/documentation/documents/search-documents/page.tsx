"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, CheckCircle, Search, Filter, Calendar, XCircle, ListFilter } from "lucide-react"
import Link from "next/link"

export default function SearchDocumentsPage() {
  return (
    <GuideReader titles={["Búsqueda Inteligente", "Filtros Avanzados", "Restablecer Vista"]} intro={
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
            <Search className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Buscar y Filtrar Documentos
            </h1>
            <p className="text-muted-foreground mt-1">
              Encuentra rápidamente la información que necesitas
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Búsqueda Inteligente</CardTitle>
          </div>
          <CardDescription className="sm:ml-11">
            Localiza archivos por contenido clave.
          </CardDescription>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="flex items-center gap-4 p-4 bg-card rounded-xl border border-border shadow-sm">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <div className="w-full pl-9 pr-4 py-2 bg-muted rounded-lg text-sm text-slate-500">
                Escribe título, descripción o código...
              </div>
            </div>
            <div className="hidden sm:block text-xs text-slate-400">
              Presiona <kbd className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded border border-slate-300 dark:border-slate-600 font-mono">Enter</kbd>
            </div>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-fuchsia-600 font-bold">2</div>
              <CardTitle className="text-xl">Filtros Avanzados</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                { label: "Tipo", icon: ListFilter, desc: "Contratos, Facturas, Manuales" },
                { label: "Fecha", icon: Calendar, desc: "Rango de emisión o creación" },
                { label: "Área", icon: Filter, desc: "Departamento propietario" },
                { label: "Estado", icon: CheckCircle, desc: "Borrador, Publicado, Archivado" }
              ].map((f, i) => (
                <div key={i} className="flex items-center gap-3 p-3 bg-muted rounded-lg border border-slate-100 dark:border-slate-800">
                  <f.icon className="h-5 w-5 text-fuchsia-500" />
                  <div>
                    <span className="font-medium text-slate-700 dark:text-slate-200 text-sm">{f.label}</span>
                    <p className="text-xs text-slate-500">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-rose-600 font-bold">3</div>
              <CardTitle className="text-xl">Restablecer Vista</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="flex items-center justify-between p-4 bg-rose-50 dark:bg-rose-900/20 rounded-lg border border-rose-100 dark:border-rose-900/50">
              <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
                <XCircle className="h-5 w-5" />
                <span className="font-medium text-sm">Limpiar Filtros</span>
              </div>
              <p className="text-xs text-rose-600 dark:text-rose-300">
                Usa este botón para eliminar todos los criterios y volver a ver la lista completa.
              </p>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
