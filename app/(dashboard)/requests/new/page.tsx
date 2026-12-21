"use client"

import { ClarityPageHeader } from "@/components/ui/clarity-header"
import { useAuth } from "@/lib/auth-context"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Clock, UserX, Plus, Calendar, Wrench, MessageSquare, AlertCircle, Info, ChevronRight } from "lucide-react"
import { motion } from "framer-motion"

const REQUEST_TYPES = [
  {
    id: "late_justification",
    title: "Justificación de Tardanza",
    description: "Justificar llegadas tardías al trabajo",
    icon: Clock,
    color: "text-orange-600 dark:text-orange-400",
    bg: "bg-orange-50 dark:bg-orange-900/20",
    gradient: "from-orange-500 to-amber-500",
    timeLimit: "24 horas",
    urgent: true,
    details: "Debe presentarse dentro de las 24 horas posteriores a la tardanza.",
  },
  {
    id: "absence_justification",
    title: "Justificación de Ausencia",
    description: "Justificar ausencias al trabajo",
    icon: UserX,
    color: "text-red-600 dark:text-red-400",
    bg: "bg-red-50 dark:bg-red-900/20",
    gradient: "from-red-500 to-rose-500",
    timeLimit: "24 horas",
    urgent: true,
    details: "Debe presentarse dentro de las 24 horas posteriores a la ausencia.",
  },
  {
    id: "overtime_request",
    title: "Registro de Horas Extras",
    description: "Registrar horas extras trabajadas",
    icon: Plus,
    color: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-50 dark:bg-blue-900/20",
    gradient: "from-blue-500 to-cyan-500",
    timeLimit: "24 horas",
    urgent: true,
    details: "Debe registrarse dentro de las 24 horas posteriores al trabajo extra.",
  },
  {
    id: "permission_request",
    title: "Solicitud de Permiso",
    description: "Solicitar permisos y vacaciones",
    icon: Calendar,
    color: "text-green-600 dark:text-green-400",
    bg: "bg-green-50 dark:bg-green-900/20",
    gradient: "from-green-500 to-emerald-500",
    timeLimit: "3 días",
    urgent: false,
    details: "Debe solicitarse con al menos 3 días de anticipación.",
  },
  {
    id: "equipment_request",
    title: "Solicitud de Equipos/Materiales",
    description: "Solicitar equipos o materiales para tu departamento",
    icon: Wrench,
    color: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-50 dark:bg-purple-900/20",
    gradient: "from-purple-500 to-violet-500",
    timeLimit: "Sin límite",
    urgent: false,
    details: "Solicita equipos, herramientas o materiales necesarios para tu trabajo.",
  },
  {
    id: "general_request",
    title: "Solicitud General",
    description: "Comentarios, sugerencias y solicitudes generales",
    icon: MessageSquare,
    color: "text-slate-600 dark:text-slate-400",
    bg: "bg-slate-50 dark:bg-slate-900/20",
    gradient: "from-slate-500 to-gray-500",
    timeLimit: "Sin límite",
    urgent: false,
    details: "Para cualquier otro tipo de solicitud, comentario o sugerencia.",
  },
]

export default function NewRequestPage() {
  const { user } = useAuth()
  const router = useRouter()

  const handleSelectType = (typeId: string) => {
    router.push(`/requests/new/${typeId}`)
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="min-w-0 w-full space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col gap-3">
        <Button variant="ghost" size="sm" asChild className="w-fit -ml-2 text-muted-foreground hover:text-foreground">
          <Link href="/requests">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Volver a Mis Solicitudes
          </Link>
        </Button>
        <ClarityPageHeader
          eyebrow="Trámites internos"
          title="Nueva Solicitud"
          description="Selecciona el tipo de trámite que deseas iniciar"
        />
      </div>

      {/* Info Alert */}
      <Card className="border-[#F49050]/30 bg-[#F49050]/10">
        <CardContent className="p-4 flex items-start gap-3">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#C2410C] dark:text-[#FDBA74]" />
          <p className="text-sm text-foreground leading-relaxed">
            Algunas solicitudes tienen plazos estrictos de presentación. Revisa el plazo de cada tipo antes de continuar.
          </p>
        </CardContent>
      </Card>

      {/* Request Types Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {REQUEST_TYPES.map((type, index) => {
          const Icon = type.icon

          return (
            <motion.div
              key={type.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              onClick={() => handleSelectType(type.id)}
            >
              <Card className="h-full cursor-pointer group border-border bg-card transition-colors hover:border-foreground overflow-hidden relative">
                <CardHeader className="pb-4">
                  <div className="flex items-start justify-between mb-2">
                    <div className="p-2.5 rounded-xl border border-border bg-background text-foreground group-hover:border-[#F49050]/50 transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      {type.urgent && (
                        <Badge variant="outline" className="text-[10px] rounded-full border-[#F49050]/40 bg-[#F49050]/10 text-[#C2410C] dark:text-[#FDBA74]">
                          <AlertCircle className="h-3 w-3 mr-1" />
                          Urgente
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-[10px] rounded-full bg-muted border-border">
                        <Clock className="h-3 w-3 mr-1 text-muted-foreground" />
                        {type.timeLimit}
                      </Badge>
                    </div>
                  </div>
                  <CardTitle className="text-base font-bold text-foreground">
                    {type.title}
                  </CardTitle>
                  <CardDescription className="line-clamp-2">
                    {type.description}
                  </CardDescription>
                </CardHeader>

                <CardContent>
                  <div className="space-y-4">
                    <p className="text-xs text-muted-foreground bg-muted p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                      {type.details}
                    </p>
                    <Button
                      variant="outline"
                      className="w-full justify-between rounded-xl border-border group-hover:border-foreground group-hover:bg-foreground group-hover:text-background transition-colors"
                    >
                      <span>Iniciar solicitud</span>
                      <ChevronRight className="h-4 w-4 text-[#F49050] group-hover:text-background transition-colors" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )
        })}
      </div>

      {/* Help Section */}
      <Card className="border-border bg-card">
        <CardContent className="p-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center md:text-left">
            <h3 className="text-lg font-semibold text-foreground">¿No encuentras lo que buscas?</h3>
            <p className="text-muted-foreground text-sm max-w-xl">
              Si tienes dudas sobre qué tipo de solicitud elegir o necesitas asistencia personalizada, nuestro equipo de soporte está disponible.
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" asChild className="bg-card">
              <Link href="/documentation">Ver Guías</Link>
            </Button>
            <Button variant="outline" asChild className="bg-card">
              <Link href="/support">Contactar Soporte</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  )
}
