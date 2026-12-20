"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, CalendarCheck, Edit2, Trash2, AlertTriangle, Save } from "lucide-react"
import Link from "next/link"

export default function EditDeleteEventsPage() {
  return (
    <GuideReader titles={["Selección", "Modificación", "Eliminación"]} intro={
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
            <CalendarCheck className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Editar y Eliminar Eventos
            </h1>
            <p className="text-muted-foreground mt-1">
              Modifica tu agenda o cancela reuniones existentes
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Selección</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="flex items-center gap-4 p-4 bg-card rounded-lg border border-border">
            <div className="w-10 h-10 bg-accent rounded flex items-center justify-center font-bold text-primary text-xs shadow-sm">
              14
            </div>
            <p className="text-sm text-muted-foreground">
              Haz clic sobre cualquier tarjeta de evento en el calendario para abrir la vista de detalles.
            </p>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Modificación</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Edit2 className="h-5 w-5 text-blue-500 mt-1" />
                <div>
                  <h4 className="font-semibold text-slate-700 dark:text-slate-200">Editar Datos</h4>
                  <p className="text-sm text-slate-500">
                    Usa el icono de lápiz para desbloquear los campos. Puedes cambiar hora, lugar, descripción o invitados.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Save className="h-5 w-5 text-blue-500 mt-1" />
                <div>
                  <h4 className="font-semibold text-slate-700 dark:text-slate-200">Guardar Cambios</h4>
                  <p className="text-sm text-slate-500">
                    Confirma la actualización. Si el evento tiene invitados, se les notificará del cambio.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-red-600 font-bold">3</div>
              <CardTitle className="text-xl">Eliminación</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-100 dark:border-red-800 space-y-3">
              <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-bold">
                <Trash2 className="h-5 w-5" /> Borrar Evento
              </div>
              <p className="text-sm text-muted-foreground">
                Usa el icono de papelera para cancelar.
              </p>
              <div className="flex items-center gap-2 text-xs text-red-600 bg-accent p-2 rounded">
                <AlertTriangle className="h-4 w-4" />
                <span>Esta acción es irreversible.</span>
              </div>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
