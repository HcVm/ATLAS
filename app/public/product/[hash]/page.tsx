"use client"

import { useState, useEffect } from "react"
import { useParams } from "next/navigation"
import { AlertTriangle, ExternalLink, FileText, CheckCircle2, ChevronDown, ArrowLeft } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { SerialValidator } from "@/components/serial-validator"
import Link from "next/link"

interface Product {
  id: string
  code: string
  name: string
  description: string | null
  unit_of_measure: string
  modelo: string | null
  ficha_tecnica: string | null
  manual: string | null
  image_url: string | null
  brands?: {
    id: string
    name: string
    color: string
  } | null
  product_categories?: {
    id: string
    name: string
    color: string
  } | null
}

function parseDescription(description: string | null | undefined): string[] {
  if (!description) return []
  const lines = description.split("\n").map(line => line.trim()).filter(Boolean)
  return lines.length > 1 ? lines : [description.trim()]
}

const ProductPageSkeleton = () => (
  <div className="atlas-verification py-8 px-4 sm:px-6">
    <div className="max-w-6xl mx-auto space-y-8">
      <Skeleton className="h-5 w-48" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <Skeleton className="lg:col-span-5 w-full aspect-square rounded-2xl" />
        <div className="lg:col-span-7 space-y-5">
          <Skeleton className="h-6 w-32 rounded-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-6 w-1/3" />
          <div className="grid grid-cols-2 gap-3 pt-2">
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Skeleton className="h-11 flex-1 rounded-xl" />
            <Skeleton className="h-11 flex-1 rounded-xl" />
          </div>
        </div>
      </div>
      <Skeleton className="h-44 w-full rounded-2xl" />
    </div>
  </div>
)

export default function PublicProductPage() {
  const params = useParams()
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [caracteristicasOpen, setCaracteristicasOpen] = useState(true) // Abierto por defecto
  const [documentacionOpen, setDocumentacionOpen] = useState(false)

  useEffect(() => {
    if (params.hash) {
      fetchProduct()
    }
  }, [params.hash])

  const fetchProduct = async () => {
    setLoading(true)
    setError(null)
    try {
      const { data, error: productError } = await supabase
        .from("products")
        .select(`
          id, code, name, description, unit_of_measure, modelo, 
          ficha_tecnica, manual, image_url,
          brands (id, name, color),
          product_categories (id, name, color)
        `)
        .eq("qr_code_hash", String(params.hash))
        .maybeSingle()

      if (productError) throw productError
      if (!data) throw new Error("Producto no encontrado. Verifica que el código QR sea válido.")
      
      setProduct(data as Product)
    } catch (err: any) {
      setError(err.message || "Ocurrió un error inesperado al cargar la información.")
    } finally {
      setLoading(false)
    }
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1, delayChildren: 0.2 }
    }
  }

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: { y: 0, opacity: 1, transition: { duration: 0.5 } }
  }

  if (loading) {
    return <ProductPageSkeleton />
  }

  if (error || !product) {
    return (
      <div className="atlas-verification py-12 px-4 sm:px-6">
        <Card className="max-w-md mx-auto text-center">
          <CardHeader className="items-center">
            <div className="p-3.5 rounded-2xl bg-destructive/10 text-destructive mb-2">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <CardTitle>Ocurrió un problema</CardTitle>
            <CardDescription>{error || "No se pudo cargar la información del producto."}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" asChild>
              <Link href="/">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Ir al inicio
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const descriptionLines = parseDescription(product.description)
  const hasDocs = Boolean(product.ficha_tecnica || product.manual)

  const sections = [
    {
      title: "Características técnicas",
      open: caracteristicasOpen,
      onOpenChange: setCaracteristicasOpen,
      content: (
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
          {[
            { label: "Código", value: product.code, mono: true },
            { label: "Nombre", value: product.name },
            { label: "Modelo", value: product.modelo },
            { label: "Unidad de Medida", value: product.unit_of_measure },
            { label: "Marca", value: product.brands?.name, color: product.brands?.color },
            { label: "Categoría", value: product.product_categories?.name, color: product.product_categories?.color },
          ].map(
            (item, i) =>
              item.value && (
                <div key={i} className="space-y-1">
                  <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{item.label}</dt>
                  <dd className="flex items-center gap-2 text-foreground font-medium">
                    {item.color && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />}
                    <span className={item.mono ? "font-mono" : ""}>{item.value}</span>
                  </dd>
                </div>
              ),
          )}
        </dl>
      ),
    },
    ...(hasDocs
      ? [
          {
            title: "Documentación",
            open: documentacionOpen,
            onOpenChange: setDocumentacionOpen,
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {product.ficha_tecnica && (
                  <a
                    href={product.ficha_tecnica}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3.5 p-4 bg-card rounded-xl border border-border hover:border-primary/50 transition-colors group"
                  >
                    <div className="p-2 bg-accent text-primary rounded-lg shrink-0">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-foreground">Ficha técnica</p>
                      <p className="text-xs text-muted-foreground">Abrir documento externo</p>
                    </div>
                    <ExternalLink className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0" />
                  </a>
                )}
                {product.manual && (
                  <a
                    href={product.manual}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3.5 p-4 bg-card rounded-xl border border-border hover:border-primary/50 transition-colors group"
                  >
                    <div className="p-2 bg-accent text-primary rounded-lg shrink-0">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-foreground">Manual de producto</p>
                      <p className="text-xs text-muted-foreground">Abrir guía de uso</p>
                    </div>
                    <ExternalLink className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0" />
                  </a>
                )}
              </div>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="atlas-verification py-6 sm:py-8 px-4 sm:px-6">
      <motion.div
        className="max-w-6xl mx-auto space-y-6 sm:space-y-8"
        initial="hidden"
        animate="visible"
        variants={containerVariants}
      >
        <nav aria-label="Ruta" className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-muted-foreground">
          <Link href="/" className="hover:text-primary transition-colors">Inicio</Link>
          <span>/</span>
          {product.product_categories && (
            <>
              <span>{product.product_categories.name}</span>
              <span>/</span>
            </>
          )}
          <span className="font-mono text-foreground font-medium">{product.code}</span>
        </nav>

        {/* Hero */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          <motion.div variants={itemVariants} className="lg:col-span-5">
            <Card className="p-5 sm:p-6">
              <div className="aspect-square rounded-xl bg-muted/35 border border-border flex items-center justify-center overflow-hidden">
                <img
                  src={product.image_url || "/placeholder.svg?height=500&width=500"}
                  alt={product.name}
                  className="w-full h-full object-contain p-4"
                />
              </div>
            </Card>
          </motion.div>

          <motion.div variants={itemVariants} className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              {product.product_categories && (
                <Badge variant="outline" className="gap-2 py-1 px-3 bg-card">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: product.product_categories.color }} />
                  {product.product_categories.name}
                </Badge>
              )}
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-tight">
                {product.name}
              </h1>
              <p className="text-sm font-mono text-muted-foreground bg-muted px-2.5 py-1 rounded-md border border-border w-fit">
                {product.code}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: "Modelo", value: product.modelo },
                { label: "Marca", value: product.brands?.name, color: product.brands?.color },
                { label: "Unidad de medida", value: product.unit_of_measure },
              ].map(
                (item, index) =>
                  item.value && (
                    <div key={index} className="rounded-xl border border-border bg-muted/45 p-3.5 space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                      <div className="flex items-center gap-2">
                        {item.color && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />}
                        <p className="text-sm font-semibold text-foreground">{item.value}</p>
                      </div>
                    </div>
                  ),
              )}
            </div>

            {hasDocs && (
              <div className="flex flex-col sm:flex-row gap-3">
                {product.ficha_tecnica && (
                  <Button asChild size="lg" className="flex-1">
                    <a href={product.ficha_tecnica} target="_blank" rel="noopener noreferrer">
                      <FileText className="h-4 w-4 mr-2" /> Ficha Técnica
                    </a>
                  </Button>
                )}
                {product.manual && (
                  <Button asChild size="lg" variant="outline" className="flex-1">
                    <a href={product.manual} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4 mr-2" /> Manual
                    </a>
                  </Button>
                )}
              </div>
            )}
          </motion.div>
        </div>

        {/* Serial Validator */}
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
              <CardTitle>Verifica la autenticidad de tu producto</CardTitle>
              <CardDescription>
                Ingresa el número de serie para consultar su estado de garantía y procedencia.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SerialValidator />
            </CardContent>
          </Card>
        </motion.div>

        {/* Description */}
        {descriptionLines.length > 0 && (
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader>
                <CardTitle>Descripción del producto</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {descriptionLines.map((line, index) => (
                    <li key={index} className="flex items-start gap-3 text-foreground/90">
                      <CheckCircle2 className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                      <span className="leading-relaxed text-sm sm:text-base">{line}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Technical Collapsibles */}
        <motion.div variants={itemVariants} className="space-y-3">
          {sections.map(({ title, open, onOpenChange, content }) => (
            <Collapsible key={title} open={open} onOpenChange={onOpenChange}>
              <Card className="overflow-hidden">
                <CollapsibleTrigger className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-muted/40 transition-colors">
                  <span className="text-base font-semibold text-foreground">{title}</span>
                  <ChevronDown
                    className={`h-5 w-5 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                  />
                </CollapsibleTrigger>
                <AnimatePresence initial={false}>
                  {open && (
                    <CollapsibleContent forceMount asChild>
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1, transition: { type: "spring", duration: 0.35, bounce: 0 } }}
                        exit={{ height: 0, opacity: 0, transition: { type: "tween", duration: 0.18 } }}
                      >
                        <div className="p-6 border-t border-border bg-muted/25">{content}</div>
                      </motion.div>
                    </CollapsibleContent>
                  )}
                </AnimatePresence>
              </Card>
            </Collapsible>
          ))}
        </motion.div>
      </motion.div>
    </div>
  )
}