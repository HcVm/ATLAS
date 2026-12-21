"use client"

import { Workbench } from "@/components/ui/workbench"
import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  ArrowLeft,
  Edit,
  Package,
  AlertTriangle,
  MapPin,
  Barcode,
  Hash,
  ImageIcon,
  FileText,
  ExternalLink,
  Eye,
  QrCode,
  Calendar,
  DollarSign,
  Layers,
  Tag
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import Link from "next/link"
import { QRCodeDisplay } from "@/components/qr-code-display"
import { motion } from "framer-motion"

interface Product {
  id: string
  name: string
  description: string | null
  code: string
  barcode: string | null
  modelo: string | null
  ficha_tecnica: string | null
  manual: string | null
  qr_code_hash: string | null
  unit_of_measure: string
  minimum_stock: number
  current_stock: number
  cost_price: number
  sale_price: number
  location: string | null
  is_active: boolean
  image_url: string | null
  created_at: string
  updated_at: string
  brands?: { id: string; name: string; color: string } | null
  product_categories?: { id: string; name: string; color: string } | null
}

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

export default function ProductDetailPage() {
  const params = useParams()
  const router = useRouter()
  const { user } = useAuth()
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showQRCode, setShowQRCode] = useState(false)

  // Verificar si el usuario puede editar productos
  const canEditProducts =
    user?.role === "admin" ||
    user?.role === "supervisor" ||
    (user?.departments?.name &&
      !["ventas"].some((dept) => user.departments!.name.toLowerCase().includes(dept.toLowerCase())))

  useEffect(() => {
    // Si el ID es "new", redirigir a la página de nuevo producto
    if (params.id === "new") {
      router.replace("/warehouse/products/new")
      return
    }

    if (params.id && user) {
      fetchProduct()
    }
  }, [params.id, user, router])

  const fetchProduct = async () => {
    try {
      setLoading(true)
      setError(null)

      // Determinar el company_id correcto
      let companyId: string | null = null

      if (user?.role === "admin") {
        companyId = user?.selectedCompanyId || user?.company_id || null
      } else {
        companyId = user?.company_id || null
      }

      if (!companyId) {
        setError("No se pudo determinar la empresa")
        return
      }

      const { data, error } = await supabase
        .from("products")
        .select(`
          *,
          brands!products_brand_id_fkey (id, name, color),
          product_categories!products_category_id_fkey (id, name, color)
        `)
        .eq("id", String(params.id))
        .eq("company_id", companyId)
        .single()

      if (error) {
        if (error.code === "PGRST116") {
          setError("Producto no encontrado")
        } else {
          console.error("ProductDetail: Database error:", error)
          setError(`Error de base de datos: ${error.message}`)
        }
        return
      }

      if (!data) {
        setError("Producto no encontrado")
        return
      }

      setProduct(data as any)
    } catch (error) {
      console.error("ProductDetail: Unexpected error:", error)
      setError("Error inesperado al cargar el producto")
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: "PEN",
    }).format(amount)
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("es-PE", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const getStockStatus = (current: number, minimum: number) => {
    if (current === 0) return { label: "Sin stock", variant: "destructive" as const, color: "text-destructive bg-destructive/10 border-destructive/25" }
    if (current <= minimum) return { label: "Stock bajo", variant: "secondary" as const, color: "text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25" }
    return { label: "Disponible", variant: "default" as const, color: "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25" }
  }

  if (!user) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardHeader className="items-center">
          <div className="p-3.5 bg-destructive/10 text-destructive rounded-2xl mb-2">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <CardTitle>Acceso Restringido</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">Usuario no autenticado</p>
          <Button variant="outline" asChild>
            <Link href="/login">Ir al login</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (loading) {
    return (
      <div className="min-w-0 max-w-6xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-10 w-10 rounded-xl bg-muted animate-pulse" />
          <div className="space-y-2">
            <div className="h-7 w-56 bg-muted rounded-lg animate-pulse" />
            <div className="h-4 w-32 bg-muted rounded-lg animate-pulse" />
          </div>
        </div>
        <div className="atlas-editor">
          <div className="space-y-6">
            <div className="h-56 bg-muted rounded-2xl animate-pulse" />
            <div className="h-64 bg-muted rounded-2xl animate-pulse" />
          </div>
          <div className="space-y-5">
            <div className="h-64 bg-muted rounded-2xl animate-pulse" />
            <div className="h-40 bg-muted rounded-2xl animate-pulse" />
          </div>
        </div>
      </div>
    )
  }

  if (error || !product) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardHeader className="items-center">
          <div className="p-3.5 bg-muted rounded-2xl mb-2">
            <Package className="h-7 w-7 text-muted-foreground" />
          </div>
          <CardTitle>Producto no encontrado</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">
            {error || "No se pudo cargar la información del producto."}
          </p>
          <Button asChild>
            <Link href="/warehouse/products">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver al catálogo
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const stockStatus = getStockStatus(product.current_stock, product.minimum_stock)

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 max-w-6xl mx-auto space-y-6"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground -ml-2">
            <Link href="/warehouse/products">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver al catálogo
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="atlas-heading text-foreground">{product.name}</h1>
            <Badge
              variant="outline"
              className={
                product.is_active
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                  : "bg-muted text-muted-foreground border-border"
              }
            >
              {product.is_active ? "Activo" : "Inactivo"}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-mono bg-muted px-2 py-0.5 rounded-md border border-border text-foreground">
              <Hash className="h-3 w-3" />
              {product.code}
            </span>
            {product.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {product.location}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {product.qr_code_hash && (
            <Button variant="outline" onClick={() => setShowQRCode(true)}>
              <QrCode className="h-4 w-4 mr-2" />
              Código QR
            </Button>
          )}
          {!canEditProducts ? (
            <Badge variant="outline" className="gap-1.5 py-2 px-3 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25">
              <Eye className="h-3.5 w-3.5" />
              Solo lectura
            </Badge>
          ) : (
            <Button asChild>
              <Link href={`/warehouse/products/edit/${product.id}`}>
                <Edit className="h-4 w-4 mr-2" />
                Editar Producto
              </Link>
            </Button>
          )}
        </div>
      </motion.div>

      <div className="atlas-editor">
        <div className="space-y-6 min-w-0">
          {/* Stock y Precios */}
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <DollarSign className="h-5 w-5 text-primary" />
                  Stock y Precios
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-muted/40 border border-border">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Stock Actual</span>
                      <Badge variant="outline" className={stockStatus.color}>
                        {stockStatus.label}
                      </Badge>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-foreground tabular-nums">{product.current_stock}</span>
                      <span className="text-sm text-muted-foreground">{product.unit_of_measure}</span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                      Mínimo requerido: <span className="font-medium text-foreground">{product.minimum_stock} {product.unit_of_measure}</span>
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-accent/45 border border-primary/20">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-2">
                      Precio de Venta
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-primary font-mono tabular-nums">
                        {formatCurrency(product.sale_price)}
                      </span>
                      <span className="text-xs text-muted-foreground">sin IGV</span>
                    </div>
                    <p className="text-sm text-muted-foreground font-mono tabular-nums mt-1">
                      {formatCurrency(product.sale_price * 1.18)} <span className="font-sans text-xs">inc. IGV</span>
                    </p>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Costo</span>
                    <p className="text-base font-semibold text-foreground font-mono tabular-nums mt-1">
                      {formatCurrency(product.cost_price)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Margen</span>
                    <p className="text-base font-semibold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-1">
                      {product.cost_price > 0
                        ? (((product.sale_price - product.cost_price) / product.cost_price) * 100).toFixed(1)
                        : "0.0"}%
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">IGV (18%)</span>
                    <p className="text-base font-semibold text-foreground font-mono tabular-nums mt-1">
                      {formatCurrency(product.sale_price * 0.18)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Utilidad</span>
                    <p className="text-base font-semibold text-primary font-mono tabular-nums mt-1">
                      {formatCurrency(product.sale_price - product.cost_price)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* Información General */}
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-primary" />
                  Información General
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {product.description && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Descripción</span>
                    <p className="text-sm text-foreground/90 leading-relaxed bg-muted/50 p-4 rounded-xl border border-border">
                      {product.description}
                    </p>
                  </div>
                )}

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1">
                      <Barcode className="h-3.5 w-3.5" />
                      Código de barras
                    </dt>
                    <dd className="font-mono text-foreground">{product.barcode || "No registrado"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1">
                      <FileText className="h-3.5 w-3.5" />
                      Modelo
                    </dt>
                    <dd className="text-foreground">{product.modelo || "No especificado"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1">
                      <Layers className="h-3.5 w-3.5" />
                      Unidad de medida
                    </dt>
                    <dd>
                      <Badge variant="outline" className="font-normal">{product.unit_of_measure}</Badge>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1">
                      <Tag className="h-3.5 w-3.5" />
                      Estado
                    </dt>
                    <dd>
                      <Badge
                        variant="outline"
                        className={
                          product.is_active
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                            : "bg-muted text-muted-foreground border-border"
                        }
                      >
                        {product.is_active ? "Activo" : "Inactivo"}
                      </Badge>
                    </dd>
                  </div>
                </dl>

                {(product.ficha_tecnica || product.manual) && (
                  <>
                    <Separator />
                    <div className="flex flex-wrap gap-3">
                      {product.ficha_tecnica && (
                        <Button variant="outline" size="sm" asChild>
                          <a href={product.ficha_tecnica} target="_blank" rel="noopener noreferrer">
                            <FileText className="h-4 w-4 mr-2 text-primary" />
                            Ficha Técnica
                            <ExternalLink className="h-3 w-3 ml-2 opacity-60" />
                          </a>
                        </Button>
                      )}
                      {product.manual && (
                        <Button variant="outline" size="sm" asChild>
                          <a href={product.manual} target="_blank" rel="noopener noreferrer">
                            <FileText className="h-4 w-4 mr-2 text-primary" />
                            Manual de Usuario
                            <ExternalLink className="h-3 w-3 ml-2 opacity-60" />
                          </a>
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Right Sticky Rail */}
        <motion.aside variants={itemVariants} className="space-y-5 lg:sticky lg:top-20">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ImageIcon className="h-4 w-4 text-primary" />
                Imagen del Producto
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="aspect-square rounded-xl overflow-hidden bg-muted/40 border border-border flex items-center justify-center">
                {product.image_url ? (
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="w-full h-full object-contain p-4"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <ImageIcon className="h-10 w-10 opacity-40" />
                    <span className="text-sm">Sin imagen</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Tag className="h-4 w-4 text-primary" />
                Clasificación
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <span className="text-xs font-medium text-muted-foreground mb-1.5 block">Marca</span>
                {product.brands ? (
                  <Badge
                    variant="secondary"
                    className="text-sm py-1 px-3"
                    style={{
                      backgroundColor: `${product.brands.color}18`,
                      color: product.brands.color,
                      border: `1px solid ${product.brands.color}35`,
                    }}
                  >
                    {product.brands.name}
                  </Badge>
                ) : (
                  <span className="text-sm text-muted-foreground italic">Sin marca asignada</span>
                )}
              </div>

              <div>
                <span className="text-xs font-medium text-muted-foreground mb-1.5 block">Categoría</span>
                {product.product_categories ? (
                  <Badge
                    variant="outline"
                    className="text-sm py-1 px-3"
                    style={{
                      borderColor: product.product_categories.color,
                      color: product.product_categories.color,
                    }}
                  >
                    {product.product_categories.name}
                  </Badge>
                ) : (
                  <span className="text-sm text-muted-foreground italic">Sin categoría asignada</span>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-4 w-4 text-primary" />
                Sistema
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="space-y-0.5 pb-2.5 border-b border-border">
                <span className="text-xs text-muted-foreground block">Creado</span>
                <span className="font-medium text-foreground tabular-nums">{formatDate(product.created_at)}</span>
              </div>
              <div className="space-y-0.5">
                <span className="text-xs text-muted-foreground block">Última actualización</span>
                <span className="font-medium text-foreground tabular-nums">{formatDate(product.updated_at)}</span>
              </div>
            </CardContent>
          </Card>
        </motion.aside>
      </div>

      {product.qr_code_hash && showQRCode && (
        <QRCodeDisplay
          hash={product.qr_code_hash}
          title={`QR - ${product.name}`}
          description="Escanea este código QR para ver la información pública del producto"
          url={`${typeof window !== "undefined" ? window.location.origin : ""}/public/product/${product.qr_code_hash}`}
          onClose={() => setShowQRCode(false)}
        />
      )}
    </motion.div>
  )
}
