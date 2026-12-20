"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Users, Kanban, UserPlus, Filter, CheckCircle, XCircle } from "lucide-react"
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

export default function ApplicantTrackingDoc() {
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
                        <Users className="h-8 w-8 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-foreground atlas-heading">
                            Reclutamiento y Selección (ATS)
                        </h1>
                        <p className="text-muted-foreground mt-1">
                            Sistema integral de seguimiento de candidatos y gestión de vacantes
                        </p>
                    </div>
                </div>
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
                                <CardTitle className="text-xl">Tablero Kanban</CardTitle>
                            </div>
                            <CardDescription className="sm:ml-11">
                                Visualización interactiva del flujo de postulantes.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="sm:ml-11">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="flex items-start gap-3 p-3 bg-card rounded-lg border border-border">
                                    <Kanban className="h-5 w-5 text-blue-500 mt-1" />
                                    <div>
                                        <h4 className="font-semibold text-slate-700 dark:text-slate-200">Arrastrar y Soltar</h4>
                                        <p className="text-xs text-slate-500 mt-1">
                                            Mueva candidatos entre columnas (Nuevos, En Revisión, Entrevista, Oferta, Contratado) para actualizar su estado automáticamente.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3 p-3 bg-card rounded-lg border border-border">
                                    <Filter className="h-5 w-5 text-blue-500 mt-1" />
                                    <div>
                                        <h4 className="font-semibold text-slate-700 dark:text-slate-200">Filtros Rápidos</h4>
                                        <p className="text-xs text-slate-500 mt-1">
                                            Busque por nombre o filtre por vacante específica usando los selectores superiores.
                                        </p>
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
                                <CardTitle className="text-xl">Gestión de Vacantes</CardTitle>
                            </div>
                            <CardDescription className="sm:ml-11">
                                Administración de ofertas laborales activas e históricas.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="sm:ml-11">
                            <div className="space-y-4">
                                <div className="flex items-center gap-3 p-3 bg-accent rounded-lg">
                                    <UserPlus className="h-5 w-5 text-primary" />
                                    <p className="text-sm text-indigo-900 dark:text-indigo-200">
                                        Use <strong>"Nueva Vacante"</strong> para definir título, departamento, salario y ubicación. Cada vacante genera un enlace público único.
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <div className="px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs font-medium border border-green-200">Publicada</div>
                                    <div className="px-3 py-1 rounded-full bg-yellow-100 text-yellow-700 text-xs font-medium border border-yellow-200">Pausada</div>
                                    <div className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium border border-slate-200">Archivada</div>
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
                                <CardTitle className="text-xl">Base de Talentos</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="sm:ml-11">
                            <div className="flex flex-col gap-3">
                                <p className="text-sm text-muted-foreground">
                                    La pestaña <strong>"Lista Candidatos"</strong> funciona como un repositorio histórico completo.
                                </p>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="p-3 border rounded bg-muted text-sm">
                                        <div className="flex items-center gap-2 mb-1 text-foreground font-medium">
                                            <CheckCircle className="h-4 w-4 text-emerald-500" />
                                            Historial
                                        </div>
                                        Acceda a datos de contacto y CVs de postulantes anteriores.
                                    </div>
                                    <div className="p-3 border rounded bg-muted text-sm">
                                        <div className="flex items-center gap-2 mb-1 text-foreground font-medium">
                                            <XCircle className="h-4 w-4 text-red-500" />
                                            Calificación
                                        </div>
                                        Visualice el puntaje (estrellas) asignado en entrevistas previas.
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
