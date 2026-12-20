"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Paperclip, FileText, UploadCloud, CheckCircle2 } from "lucide-react"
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

export default function UploadAttachmentsPage() {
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
            <Paperclip className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Subir Archivos Adjuntos
            </h1>
            <p className="text-muted-foreground mt-1">
              Centraliza la información adjuntando evidencias y anexos a tus documentos
            </p>
          </div>
        </div>
        <nav aria-label="En esta guía" className="grid gap-1 border-t border-primary/20 pt-3">
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-1">1. Seleccionar el Documento</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-2">2. Panel de Adjuntos</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-3">3. Confirmación de Carga</a>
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
                <CardTitle className="text-xl">Seleccionar el Documento</CardTitle>
              </div>
              <CardDescription className="sm:ml-11">
                Ubica el registro principal al que añadirás información.
              </CardDescription>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex items-center gap-4 p-4 bg-card rounded-lg border border-border">
                <FileText className="h-10 w-10 text-slate-400" />
                <div>
                  <p className="text-muted-foreground text-sm">
                    Navega a la lista de documentos y haz clic en el título del documento deseado para abrir su vista de detalles.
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
                <CardTitle className="text-xl">Panel de Adjuntos</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <p className="text-muted-foreground mb-4">
                Busca la sección <strong className="text-primary">Archivos Adjuntos</strong> en la parte inferior o lateral de la ficha.
              </p>
              <div className="flex justify-center p-6 border-2 border-dashed border-indigo-200 dark:border-indigo-900 rounded-xl bg-indigo-50/50 dark:bg-indigo-900/10">
                <div className="text-center space-y-2">
                  <UploadCloud className="h-12 w-12 text-indigo-400 mx-auto" />
                  <p className="text-sm font-medium text-primary dark:text-indigo-300">Arrastra archivos aquí o haz clic para explorar</p>
                  <p className="text-xs text-slate-500">Soporta PDF, Imágenes, Excel (Máx 10MB)</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card id="paso-3" className="overflow-hidden">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-green-600 font-bold">3</div>
                <CardTitle className="text-xl">Confirmación de Carga</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-100 dark:border-green-800">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                <p className="text-sm text-green-800 dark:text-green-200">
                  Una vez completada la barra de progreso, los archivos quedarán vinculados permanentemente al documento y estarán disponibles para descarga por los usuarios autorizados.
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>
    </div>
  )
}



