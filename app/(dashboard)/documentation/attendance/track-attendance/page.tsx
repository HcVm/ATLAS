"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Clock, MapPin, Calendar, Smartphone, Globe, AlertTriangle } from "lucide-react"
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

export default function TrackAttendancePage() {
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
            <Clock className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Registro de Asistencia
            </h1>
            <p className="text-muted-foreground mt-1">
              Control de horarios y marcaciones biométricas
            </p>
          </div>
        </div>
        <nav aria-label="En esta guía" className="grid gap-1 border-t border-primary/20 pt-3">
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-1">1. Marcar Entrada/Salida</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-2">2. Geolocalización</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-3">3. Historial y Regularizaciones</a>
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
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
                <CardTitle className="text-xl">Marcar Entrada/Salida</CardTitle>
              </div>
              <CardDescription className="sm:ml-11">
                Registra tu jornada laboral diariamente.
              </CardDescription>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 p-4 bg-card rounded-lg border border-border flex items-center gap-3 shadow-sm">
                  <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                    <Smartphone className="h-5 w-5 text-green-600" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground">Desde la App/Web</h4>
                    <p className="text-sm text-slate-500">Usa el botón "Marcar Asistencia" en el dashboard principal.</p>
                  </div>
                </div>
                <div className="flex-1 p-4 bg-card rounded-lg border border-border flex items-center gap-3 shadow-sm">
                  <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                    <Globe className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground">Hora del Servidor</h4>
                    <p className="text-sm text-slate-500">El sistema usa la hora oficial de red, no la de tu dispositivo.</p>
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
                <CardTitle className="text-xl">Geolocalización</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex items-start gap-4 p-4 bg-violet-50 dark:bg-violet-900/20 rounded-lg">
                <MapPin className="h-6 w-6 text-violet-500 mt-1" />
                <div>
                  <h4 className="font-semibold text-violet-900 dark:text-violet-200">Validación de Ubicación</h4>
                  <p className="text-sm text-violet-700 dark:text-violet-300 mt-1">
                    Para personal de campo o remoto, el sistema solicitará acceso a tu GPS al momento de marcar. 
                    Asegúrate de conceder los permisos en tu navegador o celular.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card id="paso-3" className="overflow-hidden">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">3</div>
                <CardTitle className="text-xl">Historial y Regularizaciones</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Calendar className="h-5 w-5 text-slate-500" />
                  <p className="text-sm text-muted-foreground">
                    Consulta tus marcas pasadas en la vista de Calendario.
                  </p>
                </div>
                <div className="flex items-start gap-3 p-3 bg-orange-50 dark:bg-orange-900/20 rounded border border-orange-100 dark:border-orange-800">
                  <AlertTriangle className="h-5 w-5 text-orange-500 mt-0.5" />
                  <div className="text-sm text-orange-800 dark:text-orange-200">
                    <strong>¿Olvidaste marcar?</strong> No te preocupes. Usa el módulo de <Link href="/documentation/requests/create-request" className="underline hover:text-primary">Solicitudes</Link> para justificar la omisión o tardanza.
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>
    </div>
  )
}



