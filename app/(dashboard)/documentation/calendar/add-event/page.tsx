"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, CalendarPlus, Clock, AlignLeft, Tag, Users } from "lucide-react"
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

export default function AddEventPage() {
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
        <nav aria-label="En esta guía" className="grid gap-1 border-t border-primary/20 pt-3">
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-1">1. Iniciar Creación</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-2">2. Detalles del Evento</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-3">3. Confirmación</a>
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
                  <p className="text-sm text-muted-foreground">Botón flotante "Nuevo Evento"</p>
                </div>
                <div className="p-4 bg-card border border-border rounded-lg text-center">
                  <span className="block text-2xl font-bold text-primary mb-1">Click</span>
                  <p className="text-sm text-muted-foreground">Directamente en una celda de día/hora</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card id="paso-2" className="overflow-hidden">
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
        </motion.div>

        <motion.div variants={item}>
          <Card id="paso-3" className="overflow-hidden">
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
        </motion.div>
      </motion.div>
    </div>
  )
}



