"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, FileText, Upload, Globe, Hash, Paperclip, Lock, Eye } from "lucide-react"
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

export default function CreateDocumentPage() {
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
            <FileText className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Crear un Nuevo Documento
            </h1>
            <p className="text-muted-foreground mt-1">
              Guía para el registro y digitalización de documentos oficiales
            </p>
          </div>
        </div>
        <nav aria-label="En esta guía" className="grid gap-1 border-t border-primary/20 pt-3">
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-1">1. Formulario de Creación</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-2">2. Archivos y Adjuntos</a>
          <a className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-card" href="#paso-3">3. Numeración y Privacidad</a>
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
                <CardTitle className="text-xl">Formulario de Creación</CardTitle>
              </div>
              <CardDescription className="sm:ml-11">
                Completa los metadatos esenciales para indexar el documento.
              </CardDescription>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="bg-muted rounded-lg p-4 border border-slate-100 dark:border-slate-800 space-y-3">
                {[
                  { label: "Título", desc: "Nombre descriptivo y único (ej. 'Contrato de Servicios 2024').", req: true },
                  { label: "Departamento", desc: "Área propietaria. Define la serie de numeración.", req: true },
                  { label: "Descripción", desc: "Resumen del contenido o palabras clave para búsqueda.", req: false },
                ].map((field, i) => (
                  <div key={i} className="flex gap-3">
                    <div className={`mt-1.5 h-2 w-2 rounded-full ${field.req ? 'bg-red-500' : 'bg-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{field.label}</span>
                      <p className="text-sm text-muted-foreground">{field.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card id="paso-2" className="overflow-hidden">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
                <CardTitle className="text-xl">Archivos y Adjuntos</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 bg-card border border-border rounded-lg flex flex-col items-center text-center gap-2">
                  <Upload className="h-8 w-8 text-teal-500" />
                  <h3 className="font-medium">Archivo Principal</h3>
                  <p className="text-xs text-slate-500">PDF, DOCX, XLSX. Máx 10MB.</p>
                </div>
                <div className="p-4 bg-card border border-border rounded-lg flex flex-col items-center text-center gap-2">
                  <Paperclip className="h-8 w-8 text-slate-400" />
                  <h3 className="font-medium">Adjuntos Extra</h3>
                  <p className="text-xs text-slate-500">Anexos, evidencias, fotos.</p>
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
                <CardTitle className="text-xl">Numeración y Privacidad</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="sm:ml-11 space-y-4">
              <div className="flex items-center gap-4 p-4 bg-accent rounded-lg">
                <Hash className="h-6 w-6 text-indigo-500" />
                <div>
                  <h4 className="font-semibold text-indigo-900 dark:text-indigo-200">Autonumeración Inteligente</h4>
                  <p className="text-sm text-primary">Formato: <code className="bg-white/50 px-1 rounded">EMPRESA-DEPTO-AÑO-001</code></p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-3 border border-border rounded-lg flex items-start gap-3">
                  <Globe className="h-5 w-5 text-green-500 mt-1" />
                  <div>
                    <span className="font-medium">Público</span>
                    <p className="text-xs text-slate-500 mt-1">Genera enlace y código QR accesible sin login.</p>
                  </div>
                </div>
                <div className="p-3 border border-border rounded-lg flex items-start gap-3">
                  <Lock className="h-5 w-5 text-slate-500 mt-1" />
                  <div>
                    <span className="font-medium">Privado</span>
                    <p className="text-xs text-slate-500 mt-1">Solo visible para usuarios internos autorizados.</p>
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



