"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, FileSignature, Upload, Calendar, AlertCircle } from "lucide-react"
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

export default function ContractsManagementDoc() {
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
                        <FileSignature className="h-8 w-8 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-foreground atlas-heading">
                            Gestión de Datos Contractuales
                        </h1>
                        <p className="text-muted-foreground mt-1">
                            Registro de condiciones laborales y archivo digital de contratos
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
                                <CardTitle className="text-xl">Registro de Condiciones</CardTitle>
                            </div>
                            <CardDescription className="sm:ml-11">
                                Definición de términos legales en el directorio.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="sm:ml-11">
                            <div className="flex flex-col gap-4">
                                <p className="text-sm text-muted-foreground">
                                    Acceda al perfil del colaborador y seleccione <strong>"Editar Datos"</strong> para configurar:
                                </p>
                                <div className="grid sm:grid-cols-2 gap-4">
                                    <div className="p-3 bg-muted rounded border border-border">
                                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Tipo de Contrato</span>
                                        <p className="font-medium text-foreground">Plazo Fijo / Indeterminado</p>
                                    </div>
                                    <div className="p-3 bg-muted rounded border border-border">
                                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Vigencia</span>
                                        <p className="font-medium text-foreground">Fecha de Fin (Alertas activas)</p>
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
                                <CardTitle className="text-xl">Legajo Digital</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="sm:ml-11">
                            <div className="flex items-start gap-3 p-3 bg-accent rounded-lg">
                                <Upload className="h-5 w-5 text-primary mt-1" />
                                <div>
                                    <h4 className="font-semibold text-indigo-900 dark:text-indigo-200">Almacenamiento Seguro</h4>
                                    <p className="text-sm text-primary mt-1">
                                        Use la sección <strong>"Gestionar Documentos"</strong> para subir PDFs de contratos firmados, adendas o declaraciones juradas. El sistema garantiza la privacidad de estos archivos.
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
                                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-primary font-bold">3</div>
                                <CardTitle className="text-xl">Fechas Clave</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="sm:ml-11">
                            <div className="grid gap-3 sm:grid-cols-3">
                                <div className="flex flex-col items-center p-3 border rounded text-center hover:bg-slate-50 transition-colors">
                                    <Calendar className="h-5 w-5 text-slate-400 mb-2" />
                                    <span className="text-xs font-medium text-slate-500">Fecha Ingreso</span>
                                    <span className="text-sm font-bold text-foreground">Beneficios</span>
                                </div>
                                <div className="flex flex-col items-center p-3 border rounded text-center hover:bg-slate-50 transition-colors">
                                    <Calendar className="h-5 w-5 text-pink-400 mb-2" />
                                    <span className="text-xs font-medium text-slate-500">Cumpleaños</span>
                                    <span className="text-sm font-bold text-foreground">Bienestar</span>
                                </div>
                                <div className="flex flex-col items-center p-3 border rounded text-center hover:bg-slate-50 transition-colors">
                                    <AlertCircle className="h-5 w-5 text-red-400 mb-2" />
                                    <span className="text-xs font-medium text-slate-500">Fin Contrato</span>
                                    <span className="text-sm font-bold text-foreground">Renovación</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </motion.div>
        </div>
    )
}
