"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, Rss, Bell, Newspaper, MousePointer } from "lucide-react"
import Link from "next/link"

export default function ViewNewsFeedPage() {
  return (
    <GuideReader titles={["Acceso a Noticias", "Exploración del Feed", "Interacción"]} intro={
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
            <Rss className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Feed de Noticias
            </h1>
            <p className="text-muted-foreground mt-1">
              Mantente informado con los últimos anuncios y actualizaciones corporativas
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Acceso a Noticias</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="flex items-start gap-4 p-4 bg-card rounded-lg border border-border">
            <Newspaper className="h-6 w-6 text-orange-500 mt-1" />
            <div>
              <h4 className="font-semibold text-slate-700 dark:text-slate-200">Centro de Novedades</h4>
              <p className="text-sm text-muted-foreground mt-1">
                Encuentra la sección <strong>&quot;Noticias&quot;</strong> en el menú lateral. Aquí se centralizan todos los comunicados oficiales, actualizaciones del sistema y anuncios importantes de la empresa.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-amber-600 font-bold">2</div>
              <CardTitle className="text-xl">Exploración del Feed</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
                <MousePointer className="h-5 w-5 text-amber-600" />
                <p className="text-sm text-amber-900 dark:text-amber-200">
                  Las publicaciones aparecen en orden cronológico inverso (lo más nuevo arriba).
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3 border rounded-lg bg-muted">
                  <span className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Vista Previa</span>
                  <p className="text-slate-500 text-xs">
                    Muestra el título, fecha y un resumen breve. Haz clic para expandir.
                  </p>
                </div>
                <div className="p-3 border rounded-lg bg-muted">
                  <span className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Multimedia</span>
                  <p className="text-slate-500 text-xs">
                    Las noticias pueden incluir imágenes o documentos adjuntos importantes.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-yellow-600 font-bold">3</div>
              <CardTitle className="text-xl">Interacción</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="flex items-start gap-4 p-4 bg-card rounded-lg border border-border">
              <Bell className="h-6 w-6 text-yellow-500 mt-1" />
              <div>
                <h4 className="font-semibold text-slate-700 dark:text-slate-200">Participación</h4>
                <p className="text-sm text-muted-foreground mt-1">
                  Si está habilitado, puedes dejar <strong>comentarios</strong> o reaccionar a las publicaciones para dar feedback o confirmar la lectura de comunicados importantes.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
