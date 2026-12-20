"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { GuideReader } from "@/components/ui/guide-reader"
import { ArrowLeft, UserPlus, Shield, Mail, Key } from "lucide-react"
import Link from "next/link"

export default function CreateUserAccountsPage() {
  return (
    <GuideReader titles={["Datos Personales", "Seguridad Inicial", "Configuración de Acceso"]} intro={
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
            <UserPlus className="h-8 w-8 text-green-600 dark:text-green-400" />
          </div>
          <div>
            <h1 className="text-foreground atlas-heading">
              Crear Cuentas de Usuario
            </h1>
            <p className="text-muted-foreground mt-1">
              Guía administrativa para el alta de nuevo personal
            </p>
          </div>
        </div>
      </motion.div>
    }>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-green-600 font-bold">1</div>
            <CardTitle className="text-xl">Datos Personales</CardTitle>
          </div>
          <CardDescription className="sm:ml-11">
            Información básica de identidad.
          </CardDescription>
        </CardHeader>
        <CardContent className="sm:ml-11">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex items-start gap-3 p-3 bg-card rounded-lg border border-border">
              <UserPlus className="h-5 w-5 text-green-500 mt-1" />
              <div>
                <h4 className="font-semibold text-slate-700 dark:text-slate-200">Nombre Completo</h4>
                <p className="text-sm text-slate-500">Tal como aparecerá en reportes y chats.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 bg-card rounded-lg border border-border">
              <Mail className="h-5 w-5 text-green-500 mt-1" />
              <div>
                <h4 className="font-semibold text-slate-700 dark:text-slate-200">Email Corporativo</h4>
                <p className="text-sm text-slate-500">Será su ID de acceso único.</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">2</div>
              <CardTitle className="text-xl">Seguridad Inicial</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="flex items-center gap-4 p-4 bg-teal-50 dark:bg-teal-900/20 rounded-lg border border-teal-100 dark:border-teal-800">
              <Key className="h-6 w-6 text-primary" />
              <div>
                <h4 className="font-semibold text-teal-900 dark:text-teal-200">Contraseña Temporal</h4>
                <p className="text-sm text-teal-700 dark:text-teal-300">
                  Asigna una clave provisional segura. El sistema solicitará obligatoriamente el cambio en el primer inicio de sesión.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

    <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">3</div>
              <CardTitle className="text-xl">Configuración de Acceso</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="sm:ml-11">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Shield className="h-5 w-5 text-blue-500 mt-1" />
                <div>
                  <h4 className="font-semibold text-slate-700 dark:text-slate-200">Rol de Sistema</h4>
                  <p className="text-sm text-slate-500">Define qué puede ver o editar (Admin, Supervisor, Usuario, Lector).</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="h-5 w-5 rounded bg-blue-100 flex items-center justify-center text-xs font-bold text-primary mt-1">D</div>
                <div>
                  <h4 className="font-semibold text-slate-700 dark:text-slate-200">Departamento</h4>
                  <p className="text-sm text-slate-500">Vincula al usuario a su área para flujos de aprobación y chat.</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
    </GuideReader>
  )
}
