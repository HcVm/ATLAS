"use client"

import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  ArrowLeft,
  Package,
  Calendar,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Building,
  User,
  MapPin,
  Loader2,
} from "lucide-react"
import Link from "next/link"
import { useAuth } from "@/lib/auth-context"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { format } from "date-fns"
import { es } from "date-fns/locale"

interface Movement {
  id: string
  product_id: string
  movement_type: "entrada" | "salida" | "ajuste"
  quantity: number
  cost_price: number
  total_amount: number
  reason: string
  notes: string | null
  requested_by: string
  department_requesting: string | null
  supplier: string | null
  movement_date: string
  created_at: string
  internal_products: {
    id: string
    code: string
    name: string
    description: string | null
    unit_of_measure: string
    current_stock: number
    cost_price: number
    location: string | null
    internal_product_categories?: {
      name: string
      color: string
    }
  }
}

const MOVEMENT_TYPES = [
  {
    value: "entrada",
    label: "Entrada",
    icon: ArrowUp,
    color: "text-emerald-700 dark:text-emerald-300",
    bgColor: "bg-emerald-500/10",
    borderColor: "border-emerald-500/25",
  },
  {
    value: "salida",
    label: "Salida",
    icon: ArrowDown,
    color: "text-destructive",
    bgColor: "bg-destructive/10",
    borderColor: "border-destructive/25",
  },
  {
    value: "ajuste",
    label: "Ajuste",
    icon: RotateCcw,
    color: "text-primary",
    bgColor: "bg-primary/10",
    borderColor: "border-primary/25",
  },
]

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: "spring" as const,
      stiffness: 100,
    },
  },
}

export default function InternalMovementDetailPage() {
  const params = useParams()
  const router = useRouter()
  const { user } = useAuth()
  const [movement, setMovement] = useState<Movement | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (params.id && user?.company_id) {
      fetchMovementDetails()
    }
  }, [params.id, user?.company_id])

  const fetchMovementDetails = async () => {
    try {
      setLoading(true)

      const { data, error } = await supabase
        .from("internal_inventory_movements")
        .select(`
          *,
          internal_products (
            id,
            code,
            name,
            description,
            unit_of_measure,
            current_stock,
            cost_price,
            location,
            internal_product_categories (
              name,
              color
            )
          )
        `)
      .eq("id", String(params.id))
      .eq("company_id", user!.company_id!)
      .single()

      if (error) throw error

      setMovement(data as any)
    } catch (error) {
      console.error("Error fetching movement details:", error)
      toast.error("Error al cargar los detalles del movimiento")
      router.push("/warehouse/internal/movements")
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando movimiento...</p>
        </CardContent>
      </Card>
    )
  }

  if (!movement) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardContent className="text-center py-12 space-y-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-muted">
            <Package className="h-7 w-7 text-muted-foreground" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground">Movimiento no encontrado</h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
              El movimiento que buscas no existe o no tienes permisos para verlo.
            </p>
          </div>
          <Button asChild>
            <Link href="/warehouse/internal/movements">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Movimientos
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const movementType = MOVEMENT_TYPES.find((t) => t.value === movement.movement_type)
  const Icon = movementType?.icon || Package

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="min-w-0 max-w-6xl mx-auto space-y-6"
    >
      <motion.div variants={itemVariants} className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground -ml-2">
            <Link href="/warehouse/internal/movements">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Movimientos
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="atlas-heading text-foreground">Detalle del Movimiento</h1>
            <Badge
              variant="outline"
              className={`${movementType?.bgColor} ${movementType?.borderColor} ${movementType?.color} gap-1.5`}
            >
              <Icon className="h-3.5 w-3.5" />
              {movementType?.label}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground font-mono">
            ID: #{movement.id.slice(-8)} · {movement.internal_products.name}
          </p>
        </div>
      </motion.div>

      <div className="atlas-editor">
        <motion.div variants={itemVariants} className="min-w-0">
          <Card>
            <CardHeader>
              <CardTitle>Trazabilidad y Motivo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1">
                  <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Fecha del Movimiento
                  </dt>
                  <dd className="flex items-center gap-2 text-sm font-medium text-foreground tabular-nums">
                    <Calendar className="h-4 w-4 text-primary shrink-0" />
                    {format(new Date(movement.movement_date), "dd/MM/yyyy", { locale: es })}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Hora de Registro
                  </dt>
                  <dd className="flex items-center gap-2 text-sm font-medium text-foreground tabular-nums">
                    <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
                    {format(new Date(movement.created_at), "dd/MM/yyyy HH:mm", { locale: es })}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Solicitado por
                  </dt>
                  <dd className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center shrink-0">
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <span>{movement.requested_by}</span>
                  </dd>
                </div>
                {movement.department_requesting && (
                  <div className="space-y-1">
                    <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Departamento Solicitante
                    </dt>
                    <dd className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <div className="w-6 h-6 rounded-full bg-accent flex items-center justify-center shrink-0">
                        <Building className="h-3.5 w-3.5 text-primary" />
                      </div>
                      <span>{movement.department_requesting}</span>
                    </dd>
                  </div>
                )}
                {movement.supplier && (
                  <div className="space-y-1 sm:col-span-2">
                    <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Proveedor / Fuente
                    </dt>
                    <dd className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <div className="w-6 h-6 rounded-full bg-accent flex items-center justify-center shrink-0">
                        <Package className="h-3.5 w-3.5 text-primary" />
                      </div>
                      <span>{movement.supplier}</span>
                    </dd>
                  </div>
                )}
              </dl>

              <Separator />

              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Motivo</p>
                <p className="text-sm text-foreground/90 leading-relaxed bg-muted/50 p-4 rounded-xl border border-border">
                  {movement.reason}
                </p>
              </div>

              {movement.notes && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Notas Adicionales
                  </p>
                  <div className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/20">
                    <p className="text-sm text-foreground/90 whitespace-pre-line">{movement.notes}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.aside variants={itemVariants} className="space-y-5 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Resumen Financiero</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className={`p-5 rounded-xl border border-dashed ${movementType?.bgColor} ${movementType?.borderColor} text-center`}>
                <div className="inline-flex items-center justify-center p-2.5 rounded-full bg-card border border-border mb-2">
                  <Icon className={`h-5 w-5 ${movementType?.color}`} />
                </div>
                <div className={`text-3xl font-bold tracking-tight tabular-nums ${movementType?.color}`}>
                  {movement.movement_type === "salida" ? "-" : "+"}
                  {movement.quantity}
                </div>
                <p className="text-xs font-medium text-muted-foreground mt-1">
                  {movement.internal_products.unit_of_measure}
                </p>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Costo unitario</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    S/ {movement.cost_price.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cantidad</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {movement.quantity} {movement.internal_products.unit_of_measure}
                  </span>
                </div>
                <Separator />
                <div className="flex justify-between text-base font-bold">
                  <span className="text-foreground">Valor total</span>
                  <span className="font-mono text-primary tabular-nums">S/ {movement.total_amount.toFixed(2)}</span>
                </div>
              </div>

              <p className="text-[11px] font-mono text-muted-foreground break-all text-center pt-1">
                {movement.id}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-primary" />
                Producto Relacionado
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h3 className="font-semibold text-foreground">{movement.internal_products.name}</h3>
                <span className="inline-block mt-1 text-xs text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded-md border border-border">
                  {movement.internal_products.code}
                </span>
              </div>

              {movement.internal_products.internal_product_categories && (
                <div className="flex items-center gap-2 text-sm text-foreground">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: movement.internal_products.internal_product_categories.color }}
                  />
                  <span>{movement.internal_products.internal_product_categories.name}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/40 p-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Stock Actual</p>
                  <p className="font-semibold text-foreground mt-0.5 tabular-nums">
                    {movement.internal_products.current_stock} {movement.internal_products.unit_of_measure}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Costo Unitario</p>
                  <p className="font-semibold text-foreground mt-0.5 font-mono tabular-nums">
                    S/ {movement.internal_products.cost_price.toFixed(2)}
                  </p>
                </div>
              </div>

              {movement.internal_products.location && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{movement.internal_products.location}</span>
                </div>
              )}

              <Button variant="outline" size="sm" asChild className="w-full">
                <Link href={`/warehouse/internal/products/${movement.internal_products.id}`}>
                  Ver Producto Completo
                </Link>
              </Button>
            </CardContent>
          </Card>
        </motion.aside>
      </div>
    </motion.div>
  )
}
