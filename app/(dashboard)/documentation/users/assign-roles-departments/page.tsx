"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, UserCog, ShieldCheck, Building, Save } from "lucide-react"
import Link from "next/link"

export default function AssignRolesDepartmentsPage() {
  return (
    <GuideReader titles={["Edición de Perfil", "Actualizar Datos", "Aplicar Cambios"]} intro={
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
            <UserCog className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Gestión de Permisos
            </h1>
            <p className="text-muted-foreground mt-1">
              Modifica roles y asignaciones departamentales
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">1</div>
            <CardTitle className="text-xl">Edición de Perfil</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="flex items-center gap-4 p-4 bg-card rounded-lg border border-border">
            <UserCog className="h-6 w-6 text-indigo-500" />
            <p className="text-sm text-muted-foreground">
              En la tabla de usuarios, haz clic en el botón de <strong className="text-primary">Editar</strong> (lápiz) de la fila correspondiente al empleado que deseas modificar.
            </p>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Actualizar Datos</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-100 dark:border-purple-800">
                <div className="flex items-center gap-2 mb-2 font-semibold text-purple-800 dark:text-purple-200">
                  <ShieldCheck className="h-4 w-4" /> Rol de Usuario
                </div>
                <p className="text-sm text-muted-foreground">
                  Cambia el nivel de acceso (ej. ascender de Usuario a Supervisor).
                </p>
              </div>
              <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-100 dark:border-purple-800">
                <div className="flex items-center gap-2 mb-2 font-semibold text-purple-800 dark:text-purple-200">
                  <Building className="h-4 w-4" /> Departamento
                </div>
                <p className="text-sm text-muted-foreground">
                  Reasigna al usuario si ha cambiado de área operativa.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">3</div>
              <CardTitle className="text-xl">Aplicar Cambios</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="flex items-center gap-3 p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg border border-emerald-100 dark:border-emerald-800">
              <Save className="h-5 w-5 text-primary mt-0.5" />
              <p className="text-sm text-emerald-800 dark:text-emerald-200">
                Haz clic en <strong>Guardar</strong>. Los nuevos permisos se actualizarán instantáneamente, aunque es posible que el usuario deba recargar la página para ver las nuevas opciones.
              </p>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
