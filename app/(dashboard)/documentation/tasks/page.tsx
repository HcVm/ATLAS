"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, CheckCircle, Kanban, Zap, Clock } from "lucide-react"
import Link from "next/link"

export default function TasksDoc() {
    return (
        <GuideReader titles={["Tablero Personal", "Migración Automática"]} intro={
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
                        <CheckCircle className="h-8 w-8 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-foreground atlas-heading">
                            Gestión de Tareas
                        </h1>
                        <p className="text-muted-foreground mt-1">
                            Organización personal y migración automática de pendientes
                        </p>
                    </div>
                </div>
            </motion.div>
    }>
      <Card className="overflow-hidden">
                      <CardHeader>
                          <div className="flex items-center gap-3">
                              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
                              <CardTitle className="text-xl">Tablero Personal</CardTitle>
                          </div>
                          <CardDescription className="sm:ml-11">
                              ATLAS genera automáticamente un &quot;Tablero del Día&quot; nuevo cada madrugada.
                          </CardDescription>
                      </CardHeader>
                      <CardContent className="sm:ml-11">
                          <div className="grid gap-4 sm:grid-cols-2">
                              <div className="flex items-start gap-3 p-3 bg-card rounded-lg border border-border">
                                  <Kanban className="h-5 w-5 text-purple-500 mt-1" />
                                  <div>
                                      <h4 className="font-semibold text-slate-700 dark:text-slate-200">Metodología Kanban</h4>
                                      <p className="text-xs text-slate-500 mt-1">
                                          Organice tareas en columnas: <em>Pendiente, En Progreso, Completada</em>. Use prioridades (Baja a Urgente) para enfocar su atención.
                                      </p>
                                  </div>
                              </div>
                              <div className="flex items-start gap-3 p-3 bg-card rounded-lg border border-border">
                                  <Clock className="h-5 w-5 text-purple-500 mt-1" />
                                  <div>
                                      <h4 className="font-semibold text-slate-700 dark:text-slate-200">Registro de Tiempo</h4>
                                      <p className="text-xs text-slate-500 mt-1">
                                          Compare el <code>Tiempo Estimado</code> vs <code>Tiempo Real</code> al finalizar cada tarea para mejorar sus métricas de productividad.
                                      </p>
                                  </div>
                              </div>
                          </div>
                      </CardContent>
                  </Card>

    <Card className="overflow-hidden">
                      <CardHeader>
                          <div className="flex items-center gap-3">
                              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-yellow-600 font-bold">2</div>
                              <CardTitle className="text-xl">Migración Automática</CardTitle>
                          </div>
                      </CardHeader>
                      <CardContent className="sm:ml-11">
                          <div className="flex items-center gap-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-100 dark:border-yellow-900">
                              <Zap className="h-8 w-8 text-yellow-600" />
                              <div>
                                  <h4 className="font-semibold text-yellow-900 dark:text-yellow-200">Cierre de Día Inteligente</h4>
                                  <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
                                      A las <strong>00:00 horas</strong>, el sistema cierra el tablero actual. Las tareas no terminadas no se pierden: se <strong>MIGRAN</strong> automáticamente al día siguiente con una etiqueta especial, asegurando que nada se olvide.
                                  </p>
                              </div>
                          </div>
                      </CardContent>
                  </Card>
    </GuideReader>
  )
}
