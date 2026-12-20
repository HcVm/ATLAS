"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, Kanban, Truck, CheckSquare, Package, Clock, MapPin } from "lucide-react"
import Link from "next/link"

export default function KanbanGuidePage() {
  return (
    <GuideReader titles={["Estados del Flujo", "Gestión Visual"]} intro={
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
            <Kanban className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Tablero Kanban de Entregas
            </h1>
            <p className="text-muted-foreground mt-1">
              Visualización y control de flujo de despachos en tiempo real
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Estados del Flujo</CardTitle>
          </div>
          <CardDescription className="sm:ml-11">
            Entiende cada columna del tablero de logística.
          </CardDescription>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
            {[
              { title: "Por Atender", icon: Clock, color: "text-slate-500", bg: "bg-slate-100", desc: "Pedidos nuevos confirmados." },
              { title: "Picking", icon: Package, color: "text-orange-500", bg: "bg-orange-100", desc: "En preparación en almacén." },
              { title: "En Ruta", icon: Truck, color: "text-blue-500", bg: "bg-blue-100", desc: "Salida a distribución." },
              { title: "Entregado", icon: CheckSquare, color: "text-green-500", bg: "bg-green-100", desc: "Recibido por cliente." },
            ].map((state, i) => (
              <div key={i} className="flex flex-col gap-2 p-3 bg-card rounded-lg border border-slate-100 dark:border-slate-800 shadow-sm">
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded-md ${state.bg} dark:bg-opacity-20`}>
                    <state.icon className={`h-4 w-4 ${state.color}`} />
                  </div>
                  <span className="font-semibold text-sm">{state.title}</span>
                </div>
                <p className="text-xs text-muted-foreground">{state.desc}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Gestión Visual</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="flex items-start gap-4">
              <div className="relative min-w-[200px] p-3 bg-card rounded shadow-md border border-border">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs font-bold text-slate-400">#PED-001</span>
                  <div className="h-2 w-2 rounded-full bg-green-500" title="A tiempo" />
                </div>
                <div className="font-semibold text-foreground mb-1">Cliente Empresa S.A.</div>
                <div className="flex items-center gap-1 text-xs text-slate-500">
                  <MapPin className="h-3 w-3" /> Lima, Centro
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-700 flex justify-between items-center">
                  <div className="h-6 w-6 rounded-full bg-indigo-100 flex items-center justify-center text-xs text-primary font-bold">JP</div>
                  <span className="text-xs text-slate-400">Hoy 14:00</span>
                </div>
              </div>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p><strong>Tarjetas de Pedido:</strong> Contienen toda la info clave sin necesidad de abrir el detalle.</p>
                <p><strong>Arrastrar y Soltar:</strong> Mueve las tarjetas entre columnas para actualizar su estado instantáneamente.</p>
                <p><strong>Asignación:</strong> Verás las iniciales del transportista responsable en la parte inferior.</p>
              </div>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
