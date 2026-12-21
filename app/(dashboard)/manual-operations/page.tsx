"use client"

import { ClarityPageHeader } from "@/components/ui/clarity-header"

import { useState } from "react"
import { useAuth } from "@/lib/auth-context"
import { getCommercialPermissions } from "@/lib/role-capabilities"
import { useCompany } from "@/lib/company-context"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { AlertTriangle, Plus, FileText, Info, CheckCircle2, FileSignature, Settings2 } from "lucide-react"
import ManualCCILetterForm from "@/components/manual-operations/manual-cci-letter-form"
import { motion } from "framer-motion"

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { 
    opacity: 1, 
    y: 0,
    transition: { duration: 0.4 }
  }
}

export default function ManualOperationsPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [showNewCCIDialog, setShowNewCCIDialog] = useState(false)

  const { canAccessManualOps: hasSalesAccess } = getCommercialPermissions(user?.role, user?.departments?.name)

  if (!hasSalesAccess || !selectedCompany) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)] p-4">
        <Card className="w-full max-w-md text-center p-8 bg-card">
          <CardHeader>
            <div className="mx-auto p-4 bg-red-100 dark:bg-red-900/30 rounded-full mb-4">
               <AlertTriangle className="h-10 w-10 text-red-600 dark:text-red-400" />
            </div>
            <CardTitle className="text-2xl font-bold text-foreground">Acceso Restringido</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              {!hasSalesAccess
                ? "No tienes los permisos necesarios para acceder al módulo de operaciones manuales."
                : "Por favor, selecciona una empresa para continuar con las operaciones."}
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <motion.div 
      initial="hidden" 
      animate="visible" 
      variants={containerVariants}
      className="min-w-0 space-y-5"
    >
      <motion.div variants={itemVariants}>
        <ClarityPageHeader
          eyebrow={selectedCompany?.name || "Comercial"}
          title="Operaciones Manuales"
          description="Gestión documental personalizada sin vínculo automático a venta"
          actions={
            <Dialog open={showNewCCIDialog} onOpenChange={setShowNewCCIDialog}>
              <DialogTrigger asChild>
                <Button size="sm" className="h-9 px-4">
                  <Plus className="h-4 w-4 mr-1.5" /> Crear carta CCI manual
                </Button>
              </DialogTrigger>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-card border-border">
            <DialogHeader>
              <DialogTitle className="text-2xl font-bold flex items-center gap-2">
                <FileSignature className="h-6 w-6 text-indigo-500" />
                Crear Carta CCI Manual
              </DialogTitle>
              <DialogDescription className="text-slate-500">
                Completa el formulario para generar una carta de autorización CCI sin vincular a una venta existente.
              </DialogDescription>
            </DialogHeader>
            <ManualCCILetterForm
              onSuccess={() => {
                setShowNewCCIDialog(false)
              }}
            />
          </DialogContent>
        </Dialog>
          }
        />
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <motion.div variants={itemVariants}>
          <Card className="h-full border-border bg-card overflow-hidden">
            <CardHeader>
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/40">
                <FileText className="h-5 w-5 text-[#F49050]" />
              </div>
              <CardTitle className="text-lg text-foreground">Cartas CCI manuales</CardTitle>
              <CardDescription>
                Generación libre de documentos de acreditación bancaria sin vínculo a venta.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <ul className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-4">
                {[
                  "Ingreso manual de datos del cliente (Razón Social, RUC)",
                  "Selección flexible de tipo de orden (OCAM / OC)",
                  "Control de visibilidad de campos (SIAF, Orden Física)",
                  "Formato estandarizado idéntico al automático",
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <Button className="w-full rounded-xl" onClick={() => setShowNewCCIDialog(true)}>
                <Plus className="mr-1.5 h-4 w-4" />
                Crear carta CCI manual
              </Button>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card className="h-full border-border bg-card">
            <CardHeader>
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/40">
                <Info className="h-5 w-5 text-muted-foreground" />
              </div>
              <CardTitle className="text-lg text-foreground">Guía de uso</CardTitle>
              <CardDescription>¿Cuándo utilizar operaciones manuales?</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-3 rounded-xl border border-border bg-background p-4">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-muted/60 text-xs font-semibold text-foreground">1</span>
                <div>
                  <h4 className="text-sm font-semibold text-foreground">Clientes sin venta registrada</h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Adelanta documentación administrativa antes de formalizar la venta en el sistema.
                  </p>
                </div>
              </div>
              <div className="flex gap-3 rounded-xl border border-border bg-background p-4">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-muted/60 text-xs font-semibold text-foreground">2</span>
                <div>
                  <h4 className="text-sm font-semibold text-foreground">Correcciones específicas</h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Genera una carta con datos ajustados según solicitud de la entidad.
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-[#F49050]/30 bg-[#F49050]/10 p-4">
                <h4 className="mb-1 flex items-center gap-2 text-xs font-semibold text-foreground">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#C2410C] dark:text-[#FDBA74]" />
                  Datos requeridos
                </h4>
                <p className="text-xs text-muted-foreground">
                  Ten a la mano: Razón Social, RUC, Dirección Fiscal, Tipo y Número de Orden.
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </motion.div>
  )
}
