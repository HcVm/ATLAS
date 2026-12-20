"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, QrCode, Smartphone, Download, Printer, Share2 } from "lucide-react"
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

export default function GenerateQrPage() {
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
          <div className="p-3 bg-slate-200 dark:bg-slate-800 rounded-xl">
            <QrCode className="h-8 w-8 text-slate-700 dark:text-slate-300" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Generar Códigos QR
            </h1>
            <p className="text-muted-foreground mt-1">
              Acceso rápido a documentos mediante escaneo móvil
            </p>
          </div>
        </div>
        <nav aria-label="En esta guía" className="grid gap-1 border-t border-primary/20 pt-3">
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-1">1. Localizar la Opción</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-2">2. Usos del Código</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-3">3. Descarga</a>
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
                <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-slate-600 font-bold">1</div>
                <CardTitle className="text-xl">Localizar la Opción</CardTitle>
              </div>
              <CardDescription className="sm:ml-11">
                Disponible en la vista de detalle de cualquier documento público.
              </CardDescription>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex items-center gap-4 p-4 bg-card rounded-lg border border-border">
                <Share2 className="h-6 w-6 text-slate-400" />
                <div>
                  <p className="text-sm text-muted-foreground">
                    Busca el botón <strong className="inline-flex items-center px-2 py-0.5 bg-muted rounded border border-slate-300 dark:border-slate-700 text-xs"><QrCode className="h-3 w-3 mr-1"/> QR</strong> en la barra de herramientas superior del documento.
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
                <CardTitle className="text-xl">Usos del Código</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg flex flex-col items-center text-center gap-2">
                  <Smartphone className="h-8 w-8 text-blue-500" />
                  <h4 className="font-semibold text-blue-900 dark:text-blue-200">Acceso Móvil</h4>
                  <p className="text-xs text-blue-700 dark:text-blue-300">
                    Permite a los usuarios abrir el documento en sus celulares sin necesidad de iniciar sesión (si es público).
                  </p>
                </div>
                <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg flex flex-col items-center text-center gap-2">
                  <Printer className="h-8 w-8 text-blue-500" />
                  <h4 className="font-semibold text-blue-900 dark:text-blue-200">Etiquetado Físico</h4>
                  <p className="text-xs text-blue-700 dark:text-blue-300">
                    Imprime el QR y pégalo en carpetas, expedientes o activos para vincularlos con su registro digital.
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
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-green-600 font-bold">3</div>
                <CardTitle className="text-xl">Descarga</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="flex items-center justify-between p-4 bg-card rounded-lg border border-border shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="h-16 w-16 bg-white p-1 border border-slate-200 rounded">
                    <QrCode className="h-full w-full text-black" />
                  </div>
                  <div className="space-y-1">
                    <span className="font-medium text-foreground">Código Generado</span>
                    <p className="text-xs text-slate-500">Formato PNG de alta calidad</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-green-600 dark:text-green-400 font-medium cursor-pointer hover:underline">
                  <Download className="h-4 w-4" /> Guardar
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>
    </div>
  )
}



