"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, CheckCircle, XCircle, Clock, AlertCircle, FileText } from "lucide-react"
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

export default function ManageApprovalsPage() {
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
          <div className="p-3 bg-accent rounded-xl">
            <CheckCircle className="h-8 w-8 text-lime-600 dark:text-lime-400" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Gestionar Aprobaciones
            </h1>
            <p className="text-muted-foreground mt-1">
              Supervisión y autorización de solicitudes del equipo
            </p>
          </div>
        </div>
        <nav aria-label="En esta guía" className="grid gap-1 border-t border-primary/20 pt-3">
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-1">1. Bandeja de Pendientes</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-2">2. Acciones de Aprobación</a>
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
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-lime-600 font-bold">1</div>
                <CardTitle className="text-xl">Bandeja de Pendientes</CardTitle>
              </div>
              <CardDescription className="sm:ml-11">
                Identifica rápidamente qué requiere tu atención.
              </CardDescription>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex items-center gap-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-100 dark:border-yellow-900/50">
                <Clock className="h-8 w-8 text-yellow-500" />
                <div>
                  <h4 className="font-semibold text-yellow-900 dark:text-yellow-200">Notificaciones</h4>
                  <p className="text-sm text-yellow-700 dark:text-yellow-300">
                    Las solicitudes pendientes aparecerán marcadas con un punto amarillo en tu dashboard.
                    Recibirás también una alerta por correo electrónico.
                  </p>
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
                <CardTitle className="text-xl">Acciones de Aprobación</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800 rounded-lg flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-green-700 dark:text-green-300 font-bold">
                    <CheckCircle className="h-5 w-5" /> Aprobar
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Autoriza la solicitud. Si hay múltiples niveles (ej. Jefe &gt; Gerente &gt; RRHH), pasará automáticamente al siguiente aprobador.
                  </p>
                </div>
                
                <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800 rounded-lg flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-bold">
                    <XCircle className="h-5 w-5" /> Rechazar
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Deniega la petición. Es <span className="font-semibold">obligatorio</span> ingresar un motivo para que el solicitante entienda la razón y pueda corregirla.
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



