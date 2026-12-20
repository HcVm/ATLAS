"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, Filter, Layers, List, CheckSquare } from "lucide-react"
import Link from "next/link"

export default function FilterByCategoryPage() {
  return (
    <GuideReader titles={["Panel de Categorías", "Selección Múltiple", "Vista Personalizada"]} intro={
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
            <Filter className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Filtrar por Categoría
            </h1>
            <p className="text-muted-foreground mt-1">
              Organiza tu vista del calendario enfocándote en lo importante
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Panel de Categorías</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="flex items-start gap-4 p-4 bg-card rounded-lg border border-border">
            <Layers className="h-6 w-6 text-teal-500 mt-1" />
            <div>
              <h4 className="font-semibold text-slate-700 dark:text-slate-200">Barra Lateral</h4>
              <p className="text-sm text-slate-500">
                A la izquierda (o en el menú superior en móviles), encontrarás la lista de tipos de evento: Reuniones, Tareas, Personales, etc.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Selección Múltiple</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <div className="h-5 w-5 rounded border-2 border-cyan-500 bg-cyan-500 flex items-center justify-center text-white">
                  <CheckSquare className="h-3 w-3" />
                </div>
                <span className="text-sm font-medium">Reuniones</span>
                <div className="h-2 w-2 rounded-full bg-blue-500 ml-auto" />
              </div>
              <div className="flex items-center gap-3 p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <div className="h-5 w-5 rounded border-2 border-slate-300 dark:border-slate-600" />
                <span className="text-sm font-medium text-slate-500">Tareas</span>
                <div className="h-2 w-2 rounded-full bg-orange-500 ml-auto" />
              </div>
              <p className="text-xs text-slate-500 mt-2 pl-2">
                Marca o desmarca las casillas para mostrar u ocultar grupos de eventos al instante.
              </p>
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">3</div>
              <CardTitle className="text-xl">Vista Personalizada</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="p-4 bg-sky-50 dark:bg-sky-900/20 rounded-lg border border-sky-100 dark:border-sky-800 flex items-center gap-3">
              <List className="h-5 w-5 text-primary" />
              <p className="text-sm text-sky-900 dark:text-sky-200">
                El sistema recordará tu última selección de filtros para la próxima vez que entres al calendario.
              </p>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
