"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, FileCheck, ClipboardList, Plane, ShoppingBag, Banknote, HelpCircle } from "lucide-react"
import Link from "next/link"

export default function CreateRequestPage() {
  return (
    <GuideReader titles={["Tipos de Solicitud", "Completar el Formulario"]} intro={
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
            <FileCheck className="h-8 w-8 text-lime-600 dark:text-lime-400" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Crear una Solicitud
            </h1>
            <p className="text-muted-foreground mt-1">
              Gestiona permisos, compras y requerimientos internos
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-lime-600 font-bold">1</div>
            <CardTitle className="text-xl">Tipos de Solicitud</CardTitle>
          </div>
          <CardDescription className="sm:ml-11">
            Selecciona el formulario adecuado según tu necesidad.
          </CardDescription>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { title: "Vacaciones", icon: Plane, color: "text-blue-500", desc: "Ausencias planificadas." },
              { title: "Compras", icon: ShoppingBag, color: "text-orange-500", desc: "Materiales y equipos." },
              { title: "Anticipos", icon: Banknote, color: "text-green-500", desc: "Adelantos de sueldo." },
              { title: "Servicios", icon: HelpCircle, color: "text-purple-500", desc: "Soporte de otras áreas." },
            ].map((type, i) => (
              <div key={i} className="flex items-center gap-3 p-3 bg-card rounded-lg border border-slate-100 dark:border-slate-800 shadow-sm hover:border-lime-200 transition-colors">
                <div className="p-2 bg-muted rounded-full">
                  <type.icon className={`h-5 w-5 ${type.color}`} />
                </div>
                <div>
                  <h4 className="font-semibold text-foreground">{type.title}</h4>
                  <p className="text-xs text-slate-500">{type.desc}</p>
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
              <CardTitle className="text-xl">Completar el Formulario</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="space-y-4">
              <div className="flex items-start gap-4">
                <ClipboardList className="h-6 w-6 text-emerald-500 mt-1" />
                <div className="space-y-3 flex-1">
                  <p className="text-muted-foreground">
                    Cada solicitud requiere información específica para su aprobación:
                  </p>
                  <ul className="space-y-2">
                    <li className="flex items-center gap-2 text-sm bg-emerald-50 dark:bg-emerald-900/10 p-2 rounded text-emerald-900 dark:text-emerald-100">
                      <span className="font-bold">Motivo:</span> Justificación clara de la necesidad.
                    </li>
                    <li className="flex items-center gap-2 text-sm bg-emerald-50 dark:bg-emerald-900/10 p-2 rounded text-emerald-900 dark:text-emerald-100">
                      <span className="font-bold">Fechas:</span> Periodo de inicio y fin (si aplica).
                    </li>
                    <li className="flex items-center gap-2 text-sm bg-emerald-50 dark:bg-emerald-900/10 p-2 rounded text-emerald-900 dark:text-emerald-100">
                      <span className="font-bold">Monto:</span> Presupuesto estimado para compras.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
