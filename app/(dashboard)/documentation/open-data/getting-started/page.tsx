"use client"

import { motion } from "framer-motion"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Database, Search, Download, RefreshCw } from "lucide-react"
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

export default function OpenDataIntroDoc() {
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
                        <Database className="h-8 w-8 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-foreground atlas-heading">
                            Introducción a Datos Abiertos
                        </h1>
                        <p className="text-muted-foreground mt-1">
                            Inteligencia comercial con datos de Perú Compras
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
                                <CardTitle className="text-xl">Fuente de Datos</CardTitle>
                            </div>
                            <CardDescription className="sm:ml-11">
                                Sincronización automática con registros públicos.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="sm:ml-11">
                            <div className="flex items-start gap-3 p-3 bg-cyan-50 dark:bg-cyan-900/20 rounded-lg">
                                <RefreshCw className="h-5 w-5 text-primary mt-1" />
                                <div>
                                    <h4 className="font-semibold text-cyan-900 dark:text-cyan-200">Actualización Diaria</h4>
                                    <p className="text-sm text-cyan-700 dark:text-cyan-300 mt-1">
                                        ATLAS descarga y procesa cada madrugada los registros de órdenes de compra de los Acuerdos Marco vigentes (Mobiliario, Útiles, Pinturas, Limpieza). El sistema analiza millones de registros históricos.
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
                                <CardTitle className="text-xl">Búsqueda y Filtrado</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="sm:ml-11">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="flex flex-col gap-2 p-3 border rounded bg-muted">
                                    <span className="font-semibold text-slate-700 dark:text-slate-200 border-b pb-1">Por Entidad</span>
                                    <p className="text-xs text-slate-500">Analice patrones de compra de municipalidades o ministerios específicos.</p>
                                </div>
                                <div className="flex flex-col gap-2 p-3 border rounded bg-muted">
                                    <span className="font-semibold text-slate-700 dark:text-slate-200 border-b pb-1">Por Proveedor</span>
                                    <p className="text-xs text-slate-500">Monitoree qué está vendiendo la competencia directa.</p>
                                </div>
                                <div className="flex flex-col gap-2 p-3 border rounded bg-muted sm:col-span-2">
                                    <span className="font-semibold text-slate-700 dark:text-slate-200 border-b pb-1">Por Producto</span>
                                    <p className="text-xs text-slate-500">Busque precios unitarios históricos adjudicados para ítems específicos.</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </motion.div>
        </div>
    )
}
