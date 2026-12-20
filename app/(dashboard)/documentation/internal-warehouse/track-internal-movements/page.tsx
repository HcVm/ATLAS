"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, Truck, PlusCircle, FileText, ArrowRightCircle, AlertTriangle, Trash2 } from "lucide-react"
import Link from "next/link"

export default function TrackInternalMovementsPage() {
  return (
    <GuideReader titles={["Tipos de Movimientos", "Registrar un Nuevo Movimiento"]} intro={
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
              Seguimiento de Movimientos
            </h1>
            <p className="text-muted-foreground mt-1">
              Control de entradas, salidas y trazabilidad de activos
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Tipos de Movimientos</CardTitle>
          </div>
          <CardDescription className="sm:ml-11">
            Conoce las diferentes operaciones disponibles en el sistema.
          </CardDescription>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { title: "Entrada", icon: PlusCircle, color: "text-green-500", desc: "Ingreso de nuevo stock. Genera seriales nuevos." },
              { title: "Asignación", icon: ArrowRightCircle, color: "text-blue-500", desc: "Entrega a personal o departamentos." },
              { title: "Ajuste", icon: AlertTriangle, color: "text-yellow-500", desc: "Corrección de inventario por errores." },
              { title: "Baja", icon: Trash2, color: "text-red-500", desc: "Retiro permanente por daño o pérdida." },
            ].map((type, i) => (
              <div key={i} className="flex items-start gap-3 p-3 bg-card rounded-lg border border-slate-100 dark:border-slate-800 shadow-sm">
                <type.icon className={`h-5 w-5 mt-0.5 ${type.color}`} />
                <div>
                  <h3 className="font-semibold text-foreground">{type.title}</h3>
                  <p className="text-sm text-muted-foreground leading-snug">{type.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Registrar un Nuevo Movimiento</CardTitle>
            </div>
            <CardDescription className="sm:ml-11">
              Proceso paso a paso para documentar operaciones.
            </CardDescription>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="space-y-4">
              <p className="text-muted-foreground">
                Haz clic en <strong><PlusCircle className="inline h-4 w-4 text-blue-500" /> Registrar Nuevo Movimiento</strong>:
              </p>
              <div className="flex flex-col gap-2">
                {[
                  "Selecciona Categoría y Producto.",
                  "Elige el Tipo de Movimiento adecuado.",
                  "Para productos serializados: Ingresa cantidad (Entrada) o escanea seriales (Salida).",
                  "Completa Motivo y Solicitante.",
                ].map((step, i) => (
                  <div key={i} className="flex items-center gap-3 p-2 bg-muted rounded-md">
                    <div className="h-6 w-6 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-muted-foreground">
                      {i + 1}
                    </div>
                    <span className="text-sm text-slate-700 dark:text-slate-300">{step}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
