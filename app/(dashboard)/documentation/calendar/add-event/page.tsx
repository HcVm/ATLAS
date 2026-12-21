"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, CalendarPlus, Clock, AlignLeft, Tag, Users } from "lucide-react"
import Link from "next/link"

export default function AddEventPage() {
  return (
    <GuideReader titles={["Iniciar Creación", "Detalles del Evento", "Confirmación"]} intro={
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
            <CalendarPlus className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Añadir un Nuevo Evento
            </h1>
            <p className="text-muted-foreground mt-1">
              Programa reuniones, tareas y recordatorios en el calendario compartido
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Iniciar Creación</CardTitle>
          </div>
          <CardDescription className="sm:ml-11">
            Dos formas rápidas de agendar.
          </CardDescription>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 bg-card border border-border rounded-lg text-center">
              <span className="block text-2xl font-bold text-primary mb-1">+</span>
              <p className="text-sm text-muted-foreground">Botón flotante &quot;Nuevo Evento&quot;</p>
            </div>
            <div className="p-4 bg-card border border-border rounded-lg text-center">
              <span className="block text-2xl font-bold text-primary mb-1">Click</span>
              <p className="text-sm text-muted-foreground">Directamente en una celda de día/hora</p>
            </div>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-fuchsia-600 font-bold">2</div>
              <CardTitle className="text-xl">Detalles del Evento</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="space-y-4">
              {[
                { icon: AlignLeft, label: "Título y Descripción", desc: "Nombre claro y detalles de la agenda." },
                { icon: Clock, label: "Fecha y Hora", desc: "Define inicio/fin o marca 'Todo el día'." },
                { icon: Tag, label: "Categoría", desc: "Color para diferenciar (Reunión, Tarea, etc.)." },
                { icon: Users, label: "Invitados", desc: "Añade participantes para que reciban notificación." }
              ].map((field, i) => (
                <div key={i} className="flex items-start gap-3">
                  <field.icon className="h-5 w-5 text-fuchsia-500 mt-0.5" />
                  <div>
                    <h4 className="font-semibold text-slate-700 dark:text-slate-200">{field.label}</h4>
                    <p className="text-sm text-slate-500">{field.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">3</div>
              <CardTitle className="text-xl">Confirmación</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="p-4 bg-accent rounded-lg border border-indigo-100 dark:border-indigo-800">
              <p className="text-sm text-indigo-800 dark:text-indigo-200">
                Al guardar, el evento aparecerá instantáneamente en el calendario de todos los invitados y se enviarán las notificaciones correspondientes.
              </p>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
