"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { useParams } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Package,
  Tag,
  MapPin,
  Calendar,
  Loader2,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Hash,
  Layers,
  DollarSign,
  Box,
  Clock,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Wrench,
  Trash2,
  QrCode,
  FileText,
  BarChart3,
  Landmark,
  Calculator,
  Receipt,
  Users,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { format, formatDistanceToNow } from "date-fns"
import { es } from "date-fns/locale"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import Image from "next/image"

interface Company {
  id: string
  name: string
  logo_url: string | null
  color: string | null
  code: string
}

interface Department {
  id: string
  name: string
}

interface FixedAsset {
  id: string
  code: string
  name: string
  description: string | null
  acquisition_date: string
  acquisition_cost: number
  book_value: number
  status: string
  current_location: string | null
  supplier_name: string | null
  fixed_asset_accounts: {
    id: string
    code: string
    name: string
    depreciation_rate: number
    useful_life_years: number
  } | null
  departments: { id: string; name: string } | null
}

interface Product {
  id: string
  code: string
  name: string
  description: string | null
  category_id: string
  unit_of_measure: string
  current_stock: number
  minimum_stock: number
  cost_price: number
  location: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  qr_code_hash: string | null
  is_serialized: boolean
  notes: string | null
  barcode: string | null
  company_id: string
  internal_product_categories?: {
    id: number
    name: string
    color: string
  }
  companies?: Company
}

interface Movement {
  id: string
  movement_type: string
  movement_date: string
  quantity: number
  reason: string | null
  notes: string | null
  department_requesting: string | null
  requested_by: string | null
  supplier: string | null
  cost_price: number | null
  created_at: string
}

interface SerializedProduct {
  id: string
  serial_number: string
  status: string
  current_location: string | null
  created_at: string
  updated_at: string
  product_id: string
  qr_code_hash: string | null
  company_id: string
  condition: string | null
  fixed_asset_id: string | null
  internal_products: {
    id: string
    name: string
    code: string
    description: string | null
    unit_of_measure: string
    is_serialized: boolean
    cost_price: number | null
    location: string | null
    minimum_stock: number
    notes: string | null
    barcode: string | null
    internal_product_categories?: {
      id: number
      name: string
      color: string
    }
    companies?: Company
  }
}

export default function PublicInternalProductPage() {
  const params = useParams()
  const [data, setData] = useState<Product | SerializedProduct | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [movements, setMovements] = useState<Movement[]>([])
  const [stockCount, setStockCount] = useState<number>(0)
  const [departments, setDepartments] = useState<Department[]>([])
  const [fixedAsset, setFixedAsset] = useState<FixedAsset | null>(null)

  useEffect(() => {
    if (params.hash) {
      fetchProductOrSerial()
    }
  }, [params.hash])

  const resolveLocation = (location: string | null): string => {
    if (!location) return "Sin asignar"
    // Check if it's a UUID (department ID)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (uuidRegex.test(location)) {
      const dept = departments.find((d) => d.id === location)
      return dept?.name || location
    }
    return location
  }

  const fetchProductOrSerial = async () => {
    setLoading(true)
    setError(null)
    try {
      const { data: deptData } = await supabase.from("departments").select("id, name")

      if (deptData) {
        setDepartments(deptData)
      }

      // First, try to fetch as a product model
      const { data: productData, error: productError } = await supabase
        .from("internal_products")
        .select(
          `
          *,
          internal_product_categories (
            id,
            name,
            color
          ),
          companies (
            id,
            name,
            logo_url,
            color,
            code
          )
        `,
        )
        .eq("qr_code_hash", String(params.hash))
        .single()

      if (productData) {
        setData(productData as unknown as Product)

        // Fetch stock count for serialized products
        if (productData.is_serialized) {
          const { count } = await supabase
            .from("internal_product_serials")
            .select("id", { count: "exact", head: true })
            .eq("product_id", productData.id)
            .eq("status", "in_stock")

          setStockCount(count || 0)
        }

        // Fetch recent movements for this product
        const { data: movementsData } = await supabase
          .from("internal_inventory_movements")
          .select("*")
          .eq("product_id", productData.id)
          .order("movement_date", { ascending: false })
          .limit(5)

        setMovements((movementsData || []) as unknown as Movement[])
        return
      }

      // If not found as a product, try to fetch as a serialized product
      const { data: serialData, error: serialError } = await supabase
        .from("internal_product_serials")
        .select(
          `
          *,
          internal_products (
            id,
            name,
            code,
            description,
            unit_of_measure,
            is_serialized,
            cost_price,
            location,
            minimum_stock,
            notes,
            barcode,
            internal_product_categories (
              id,
              name,
              color
            ),
            companies (
              id,
              name,
              logo_url,
              color,
              code
            )
          )
        `,
        )
        .eq("qr_code_hash", String(params.hash))
        .single()

      if (serialData) {
        setData(serialData as unknown as SerializedProduct)

        if (serialData.fixed_asset_id) {
          const { data: assetData } = await supabase
            .from("fixed_assets")
            .select(`
              id,
              code,
              name,
              description,
              acquisition_date,
              acquisition_cost,
              book_value,
              status,
              current_location,
              supplier_name,
              fixed_asset_accounts (
                id,
                code,
                name,
                depreciation_rate,
                useful_life_years
              ),
              departments (
                id,
                name
              )
            `)
            .eq("id", serialData.fixed_asset_id)
            .single()

          if (assetData) {
            setFixedAsset(assetData as FixedAsset)
          }
        }

        // Fetch movements for this specific serial
        const { data: movementsData } = await supabase
          .from("internal_inventory_movements")
          .select("*")
          .eq("serial_id", serialData.id)
          .order("movement_date", { ascending: false })
          .limit(10)

        setMovements((movementsData || []) as unknown as Movement[])
        return
      }

      if (productError || serialError) {
        console.error("Error fetching product:", productError)
        console.error("Error fetching serial:", serialError)
        setError("Producto o número de serie no encontrado.")
      } else {
        setError("Producto o número de serie no encontrado.")
      }
    } catch (err) {
      console.error("Unexpected error:", err)
      setError("Ocurrió un error inesperado al cargar la información.")
    } finally {
      setLoading(false)
    }
  }

  const getStatusConfig = (status: string) => {
    const configs: Record<string, { label: string; color: string; bgColor: string; icon: React.ReactNode }> = {
      in_stock: {
        label: "En Stock",
        color: "text-emerald-700 dark:text-emerald-300",
        bgColor: "bg-emerald-500/10 border-emerald-500/25",
        icon: <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-600 dark:text-emerald-400" />,
      },
      out_of_stock: {
        label: "Asignado",
        color: "text-blue-700 dark:text-blue-300",
        bgColor: "bg-blue-500/10 border-blue-500/25",
        icon: <TrendingDown className="h-4 w-4 sm:h-5 sm:w-5 text-blue-600 dark:text-blue-400" />,
      },
      in_repair: {
        label: "En Reparación",
        color: "text-amber-700 dark:text-amber-300",
        bgColor: "bg-amber-500/10 border-amber-500/25",
        icon: <Wrench className="h-4 w-4 sm:h-5 sm:w-5 text-amber-600 dark:text-amber-400" />,
      },
      disposed: {
        label: "Desechado",
        color: "text-destructive",
        bgColor: "bg-destructive/10 border-destructive/25",
        icon: <Trash2 className="h-4 w-4 sm:h-5 sm:w-5 text-destructive" />,
      },
    }
    return configs[status] || configs.in_stock
  }

  const getFixedAssetStatusConfig = (status: string) => {
    const configs: Record<string, { label: string; color: string }> = {
      active: {
        label: "Activo",
        color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
      },
      retired: {
        label: "Retirado",
        color: "bg-muted text-muted-foreground border-border",
      },
      sold: {
        label: "Vendido",
        color: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",
      },
      damaged: {
        label: "Dañado",
        color: "bg-destructive/10 text-destructive border-destructive/25",
      },
    }
    return configs[status] || configs.active
  }

  const getMovementTypeConfig = (type: string) => {
    const configs: Record<string, { label: string; color: string; tint: string; icon: React.ReactNode }> = {
      entrada: {
        label: "Entrada",
        color: "text-emerald-700 dark:text-emerald-300",
        tint: "bg-emerald-500/10 border-emerald-500/25",
        icon: <TrendingUp className="h-4 w-4" />,
      },
      salida: {
        label: "Salida",
        color: "text-destructive",
        tint: "bg-destructive/10 border-destructive/25",
        icon: <TrendingDown className="h-4 w-4" />,
      },
      ajuste: {
        label: "Ajuste",
        color: "text-amber-700 dark:text-amber-300",
        tint: "bg-amber-500/10 border-amber-500/25",
        icon: <RefreshCw className="h-4 w-4" />,
      },
      baja: {
        label: "Baja",
        color: "text-muted-foreground",
        tint: "bg-muted border-border",
        icon: <AlertCircle className="h-4 w-4" />,
      },
    }
    return (
      configs[type] || {
        label: type,
        color: "text-muted-foreground",
        tint: "bg-muted border-border",
        icon: <Box className="h-4 w-4" />,
      }
    )
  }

  if (loading) {
    return (
      <div className="atlas-verification py-16 px-4 sm:px-6">
        <div className="max-w-md mx-auto flex flex-col items-center justify-center text-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
          <p className="text-sm font-medium text-muted-foreground">Cargando información del inventario...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="atlas-verification py-12 px-4 sm:px-6">
        <div className="max-w-md mx-auto">
          <Card className="p-8 text-center">
            <div className="w-14 h-14 mx-auto bg-destructive/10 rounded-full flex items-center justify-center mb-4">
              <AlertTriangle className="h-7 w-7 text-destructive" />
            </div>
            <h1 className="text-xl font-bold text-foreground mb-2">No encontrado</h1>
            <p className="text-sm text-muted-foreground mb-6">{error}</p>
            <Button asChild variant="outline">
              <Link href="/">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Volver al inicio
              </Link>
            </Button>
          </Card>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="atlas-verification py-12 px-4 sm:px-6">
        <div className="max-w-md mx-auto">
          <Card className="p-8 text-center">
            <div className="w-14 h-14 mx-auto bg-muted rounded-full flex items-center justify-center mb-4">
              <Package className="h-7 w-7 text-muted-foreground" />
            </div>
            <h1 className="text-xl font-bold text-foreground mb-2">Información no disponible</h1>
            <p className="text-sm text-muted-foreground mb-6">
              No se pudo cargar la información del producto o serie.
            </p>
            <Button asChild variant="outline">
              <Link href="/">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Volver al inicio
              </Link>
            </Button>
          </Card>
        </div>
      </div>
    )
  }

  const isSerializedUnit = "serial_number" in data
  const company = isSerializedUnit ? data.internal_products.companies : data.companies
  const category = isSerializedUnit
    ? data.internal_products.internal_product_categories
    : data.internal_product_categories

  return (
    <div className="atlas-verification py-6 sm:py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Compact Organization & QR Context Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            {company?.logo_url ? (
              <div className="rounded-lg border border-border bg-white p-1 shrink-0">
                <Image
                  src={company.logo_url || "/placeholder.svg"}
                  alt={company.name}
                  width={32}
                  height={32}
                  className="h-8 w-8 object-contain"
                />
              </div>
            ) : (
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: company?.color || "hsl(var(--primary))" }}
              >
                <Building2 className="h-4 w-4 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-sm text-foreground truncate">
                {company?.name || "Sistema de Inventario"}
              </p>
              <p className="text-xs text-muted-foreground">Inventario Interno Verificado</p>
            </div>
          </div>
          <Badge variant="outline" className="font-mono text-xs gap-1.5 py-1">
            <QrCode className="h-3.5 w-3.5 text-muted-foreground" />
            {String(params.hash).substring(0, 10)}...
          </Badge>
        </div>

        {/* Main Product/Serial Card */}
        <Card className="overflow-hidden">
          <div className="h-1.5 w-full" style={{ backgroundColor: category?.color || "hsl(var(--primary))" }} />
          {/* Card Header with Status */}
          <div className="px-4 sm:px-6 py-5 border-b border-border bg-card">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                <div
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center shrink-0 bg-accent text-primary"
                  style={
                    category?.color
                      ? { backgroundColor: `${category.color}18`, color: category.color }
                      : undefined
                  }
                >
                  {isSerializedUnit ? (
                    <Tag className="h-6 w-6 sm:h-7 sm:w-7" />
                  ) : (
                    <Package className="h-6 w-6 sm:h-7 sm:w-7" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    {category && (
                      <Badge
                        variant="outline"
                        className="text-xs font-medium"
                        style={{
                          backgroundColor: `${category.color}15`,
                          color: category.color,
                          borderColor: `${category.color}40`,
                        }}
                      >
                        {category.name}
                      </Badge>
                    )}
                    {isSerializedUnit && (
                      <Badge variant="outline" className="text-xs">
                        Unidad Serializada
                      </Badge>
                    )}
                    {isSerializedUnit && fixedAsset && (
                      <Badge
                        variant="outline"
                        className="text-xs bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                      >
                        Activo Fijo
                      </Badge>
                    )}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold text-foreground break-words">
                    {isSerializedUnit ? data.serial_number : data.name}
                  </h1>
                  {isSerializedUnit && (
                    <p className="text-muted-foreground mt-1 text-sm">{data.internal_products.name}</p>
                  )}
                </div>
              </div>

              {/* Status Badge */}
              {isSerializedUnit ? (
                <div
                  className={`flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border shrink-0 self-start ${getStatusConfig(data.status).bgColor}`}
                >
                  {getStatusConfig(data.status).icon}
                  <span className={`font-semibold text-sm ${getStatusConfig(data.status).color}`}>
                    {getStatusConfig(data.status).label}
                  </span>
                </div>
              ) : (
                <div
                  className={`flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border shrink-0 self-start ${
                    data.is_active
                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                      : "bg-muted border-border text-muted-foreground"
                  }`}
                >
                  {data.is_active ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <AlertCircle className="h-4 w-4" />
                  )}
                  <span className="text-sm font-semibold">{data.is_active ? "Activo" : "Inactivo"}</span>
                </div>
              )}
            </div>
          </div>

          <CardContent className="p-4 sm:p-6">
            {/* Quick Info Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6">
              <div className="bg-muted/40 border border-border rounded-xl p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                  <Hash className="h-3.5 w-3.5" />
                  <span className="text-[11px] font-medium uppercase tracking-wide">Código</span>
                </div>
                <p className="font-mono font-semibold text-foreground text-sm sm:text-base break-all">
                  {isSerializedUnit ? data.internal_products.code : data.code}
                </p>
              </div>

              <div className="bg-muted/40 border border-border rounded-xl p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                  <Layers className="h-3.5 w-3.5" />
                  <span className="text-[11px] font-medium uppercase tracking-wide">Unidad</span>
                </div>
                <p className="font-semibold text-foreground capitalize text-sm sm:text-base">
                  {isSerializedUnit ? data.internal_products.unit_of_measure : data.unit_of_measure}
                </p>
              </div>

              {isSerializedUnit ? (
                <div className="bg-muted/40 border border-border rounded-xl p-3 sm:p-4">
                  <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                    <MapPin className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-medium uppercase tracking-wide">Ubicación</span>
                  </div>
                  <p className="font-semibold text-foreground text-sm sm:text-base break-words">
                    {resolveLocation(data.current_location)}
                  </p>
                </div>
              ) : (
                <div className="bg-muted/40 border border-border rounded-xl p-3 sm:p-4">
                  <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-medium uppercase tracking-wide">Stock</span>
                  </div>
                  <p className="font-semibold tabular-nums text-foreground text-sm sm:text-base">
                    {data.is_serialized ? stockCount : data.current_stock}{" "}
                    <span className="text-muted-foreground font-normal text-xs">
                      / mín. {data.minimum_stock}
                    </span>
                  </p>
                </div>
              )}

              <div className="bg-muted/40 border border-border rounded-xl p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                  <DollarSign className="h-3.5 w-3.5" />
                  <span className="text-[11px] font-medium uppercase tracking-wide">Valor</span>
                </div>
                <p className="font-semibold tabular-nums text-foreground text-sm sm:text-base">
                  S/ {(isSerializedUnit ? data.internal_products.cost_price || 0 : data.cost_price || 0).toFixed(2)}
                </p>
              </div>
            </div>

            <Separator className="my-6" />

            {/* Detailed Information */}
            <div className="grid md:grid-cols-2 gap-6">
              {/* Left Column */}
              <div className="space-y-3.5">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Información General
                </h3>

                {/* Description */}
                {(isSerializedUnit ? data.internal_products.description : data.description) && (
                  <div className="bg-muted/40 border border-border rounded-xl p-4">
                    <p className="text-xs font-medium text-muted-foreground uppercase">Descripción</p>
                    <p className="text-foreground mt-1 text-sm">
                      {isSerializedUnit ? data.internal_products.description : data.description}
                    </p>
                  </div>
                )}

                {/* Location */}
                {!isSerializedUnit && data.location && (
                  <div className="flex items-start gap-3 p-3.5 rounded-xl border border-border bg-card">
                    <MapPin className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Ubicación Predeterminada</p>
                      <p className="text-foreground font-medium text-sm">{resolveLocation(data.location)}</p>
                    </div>
                  </div>
                )}

                {/* Notes */}
                {(isSerializedUnit ? data.internal_products.notes : data.notes) && (
                  <div className="flex items-start gap-3 p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/10">
                    <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-300 uppercase">Notas</p>
                      <p className="text-foreground text-sm mt-0.5">
                        {isSerializedUnit ? data.internal_products.notes : data.notes}
                      </p>
                    </div>
                  </div>
                )}

                {/* Barcode */}
                {(isSerializedUnit ? data.internal_products.barcode : data.barcode) && (
                  <div className="flex items-center gap-3 p-3.5 rounded-xl border border-border bg-card">
                    <div className="w-9 h-9 bg-muted rounded-lg flex items-center justify-center shrink-0">
                      <svg className="h-5 w-5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 4v16m8-8H4M7 4v16M17 4v16M3 8h2m14 0h2M3 16h2m14 0h2"
                        />
                      </svg>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Código de Barras</p>
                      <p className="font-mono text-foreground text-sm">
                        {isSerializedUnit ? data.internal_products.barcode : data.barcode}
                      </p>
                    </div>
                  </div>
                )}

                {isSerializedUnit && data.condition && (
                  <div className="flex items-center gap-3 p-3.5 rounded-xl border border-border bg-card">
                    <div className="w-9 h-9 bg-muted rounded-lg flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Condición</p>
                      <p className="font-medium text-foreground capitalize text-sm">{data.condition}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column - Dates & Timeline */}
              <div className="space-y-3.5">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  Fechas
                </h3>

                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-card">
                    <div className="flex items-center gap-2.5">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">Registrado</span>
                    </div>
                    <div className="text-right">
                      <p className="font-medium tabular-nums text-foreground text-sm">
                        {format(new Date(data.created_at), "dd MMM yyyy", { locale: es })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(data.created_at), { locale: es, addSuffix: true })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-card">
                    <div className="flex items-center gap-2.5">
                      <RefreshCw className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">Última actualización</span>
                    </div>
                    <div className="text-right">
                      <p className="font-medium tabular-nums text-foreground text-sm">
                        {format(new Date(data.updated_at), "dd MMM yyyy", { locale: es })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(data.updated_at), { locale: es, addSuffix: true })}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Stock Alert for Products */}
                {!isSerializedUnit && (data.is_serialized ? stockCount : data.current_stock) <= data.minimum_stock && (
                  <div className="flex items-start gap-3 p-4 rounded-xl border border-amber-500/25 bg-amber-500/10">
                    <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium text-amber-800 dark:text-amber-200 text-sm">Stock Bajo</p>
                      <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                        El stock actual está por debajo del mínimo recomendado ({data.minimum_stock} unidades).
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {isSerializedUnit && fixedAsset && (
          <Card className="overflow-hidden">
            <CardHeader className="bg-accent/45 border-b border-border pb-4">
              <CardTitle className="flex items-center gap-2 text-base text-foreground">
                <Landmark className="h-5 w-5 text-primary" />
                Activo Fijo Asociado
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <Badge variant="outline" className={getFixedAssetStatusConfig(fixedAsset.status).color}>
                        {getFixedAssetStatusConfig(fixedAsset.status).label}
                      </Badge>
                      {fixedAsset.fixed_asset_accounts && (
                        <Badge variant="outline" className="text-xs">
                          {fixedAsset.fixed_asset_accounts.name}
                        </Badge>
                      )}
                    </div>
                    <h4 className="text-lg font-bold text-foreground">{fixedAsset.name}</h4>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">{fixedAsset.code}</p>
                  </div>
                </div>

                {fixedAsset.description && (
                  <p className="text-sm text-muted-foreground bg-muted/40 border border-border p-3.5 rounded-xl">
                    {fixedAsset.description}
                  </p>
                )}

                {/* Fixed Asset Details Grid - unified Costa surface */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <div className="bg-muted/40 border border-border rounded-xl p-3.5">
                    <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                      <DollarSign className="h-3.5 w-3.5" />
                      <span className="text-[11px] font-medium uppercase tracking-wide">Costo Adquisición</span>
                    </div>
                    <p className="font-bold tabular-nums text-foreground">
                      S/ {fixedAsset.acquisition_cost.toFixed(2)}
                    </p>
                  </div>

                  <div className="bg-muted/40 border border-border rounded-xl p-3.5">
                    <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                      <Calculator className="h-3.5 w-3.5" />
                      <span className="text-[11px] font-medium uppercase tracking-wide">Valor en Libros</span>
                    </div>
                    <p className="font-bold tabular-nums text-foreground">
                      S/ {fixedAsset.book_value.toFixed(2)}
                    </p>
                  </div>

                  <div className="bg-muted/40 border border-border rounded-xl p-3.5">
                    <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                      <Calendar className="h-3.5 w-3.5" />
                      <span className="text-[11px] font-medium uppercase tracking-wide">Fecha Adquisición</span>
                    </div>
                    <p className="font-semibold tabular-nums text-foreground text-sm">
                      {format(new Date(fixedAsset.acquisition_date), "dd/MM/yyyy")}
                    </p>
                  </div>

                  {fixedAsset.departments && (
                    <div className="bg-muted/40 border border-border rounded-xl p-3.5">
                      <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                        <Building2 className="h-3.5 w-3.5" />
                        <span className="text-[11px] font-medium uppercase tracking-wide">Departamento</span>
                      </div>
                      <p className="font-semibold text-foreground text-sm">{fixedAsset.departments.name}</p>
                    </div>
                  )}

                  {fixedAsset.supplier_name && (
                    <div className="bg-muted/40 border border-border rounded-xl p-3.5">
                      <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                        <Users className="h-3.5 w-3.5" />
                        <span className="text-[11px] font-medium uppercase tracking-wide">Proveedor</span>
                      </div>
                      <p className="font-semibold text-foreground text-sm">{fixedAsset.supplier_name}</p>
                    </div>
                  )}

                  {fixedAsset.fixed_asset_accounts && (
                    <div className="bg-muted/40 border border-border rounded-xl p-3.5">
                      <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                        <Receipt className="h-3.5 w-3.5" />
                        <span className="text-[11px] font-medium uppercase tracking-wide">Depreciación</span>
                      </div>
                      <p className="font-semibold tabular-nums text-foreground text-sm">
                        {fixedAsset.fixed_asset_accounts.depreciation_rate}% anual
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Vida útil: {fixedAsset.fixed_asset_accounts.useful_life_years} años
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Movement History */}
        {movements.length > 0 && (
          <Card>
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-4 w-4 text-primary" />
                Historial de Movimientos
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <div className="space-y-2.5">
                {movements.map((movement, index) => {
                  const config = getMovementTypeConfig(movement.movement_type)
                  return (
                    <div
                      key={movement.id}
                      className={`flex items-start gap-3 sm:gap-4 p-3.5 rounded-xl border border-border ${
                        index === 0 ? "bg-muted/40" : "bg-card"
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${config.tint} ${config.color}`}
                      >
                        {config.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className={`${config.tint} ${config.color}`}>
                              {config.label}
                            </Badge>
                            <span className="font-semibold tabular-nums text-foreground text-sm">
                              {movement.quantity}{" "}
                              {isSerializedUnit ? data.internal_products.unit_of_measure : data.unit_of_measure}
                            </span>
                          </div>
                          <time className="text-xs tabular-nums text-muted-foreground">
                            {format(new Date(movement.movement_date), "dd/MM/yyyy", { locale: es })}
                          </time>
                        </div>

                        {(movement.reason || movement.notes) && (
                          <p className="text-sm text-muted-foreground mt-1">{movement.reason || movement.notes}</p>
                        )}

                        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-xs text-muted-foreground">
                          {movement.department_requesting && (
                            <span className="flex items-center gap-1">
                              <Building2 className="h-3 w-3" />
                              {resolveLocation(movement.department_requesting)}
                            </span>
                          )}
                          {movement.requested_by && <span>Solicitado por: {movement.requested_by}</span>}
                          {movement.supplier && <span>Proveedor: {movement.supplier}</span>}
                          {movement.cost_price && (
                            <span className="flex items-center gap-0.5 tabular-nums">
                              <DollarSign className="h-3 w-3" />
                              S/ {movement.cost_price.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Footer */}
        <footer className="text-center py-4 text-xs text-muted-foreground space-y-1">
          <p>Información verificada del sistema de inventario</p>
          <p>Escaneado el {format(new Date(), "dd 'de' MMMM 'de' yyyy 'a las' HH:mm", { locale: es })}</p>
        </footer>
      </div>
    </div>
  )
}
