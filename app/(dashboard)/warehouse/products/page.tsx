"use client"

import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"
import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Search, Edit, Eye, AlertTriangle, Package, Filter, RefreshCw, Archive, SlidersHorizontal } from "lucide-react"
import { useWarehousePage } from "@/hooks/use-warehouse-data"
import { CommercialPagination } from "@/components/commercial-pagination"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { motion, AnimatePresence } from "framer-motion"
import { Skeleton } from "@/components/ui/skeleton"
import { FileDown, FileText, Table as TableIcon } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface Product {
  id: string
  name: string
  description: string | null
  code: string
  barcode: string | null
  unit_of_measure: string
  minimum_stock: number
  current_stock: number
  cost_price: number
  sale_price: number
  location: string | null
  is_active: boolean
  brands?: { id: string; name: string; color: string } | null
  product_categories?: { id: string; name: string; color: string } | null
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 }
  }
}

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3 }
  }
}

export default function ProductsPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const searchParams = useSearchParams()
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedBrand, setSelectedBrand] = useState<string>("all")
  const [selectedCategory, setSelectedCategory] = useState<string>("all")
  const [stockFilter, setStockFilter] = useState<string>("all")

  // Verificar si el usuario es del área de ventas (solo lectura)
  const isSalesUser =
    (user as any)?.departments?.name?.toLowerCase().includes("ventas") &&
    !(user as any)?.departments?.name?.toLowerCase().includes("jefatura") &&
    user?.role !== "admin" &&
    user?.role !== "supervisor"

  const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id
  const hasWarehouseAccess =
    user?.role === "admin" ||
    user?.role === "supervisor" ||
    ["Almacén", "Contabilidad", "Operaciones", "Acuerdos Marco", "Administración", "Ventas", "Gerencia Logística", "Jefatura de Ventas"].some(dept =>
      (user as any)?.departments?.name?.toLowerCase() === dept.toLowerCase()
    )
  const { rows: filteredProducts, loading, refreshing, failed, refresh, pagination,
    brands, categories, canExport, exporting, exportRows } = useWarehousePage<Product>(
    "atlas_products_page", hasWarehouseAccess ? user?.id : undefined, companyId, searchTerm,
    { brand: selectedBrand, category: selectedCategory, stock: stockFilter },
  )
  useEffect(() => {
    setSelectedBrand("all")
    setSelectedCategory("all")
  }, [companyId])

  useEffect(() => {
    // Aplicar filtro de URL si existe
    const filter = searchParams.get("filter")
    if (filter === "low-stock") {
      setStockFilter("low")
    }
  }, [searchParams])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: "PEN",
    }).format(amount)
  }

  const getStockStatus = (current: number, minimum: number) => {
    if (current === 0) return { label: "Sin stock", variant: "destructive" as const, color: "text-red-600 bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-800" }
    if (current <= minimum) return { label: "Stock bajo", variant: "secondary" as const, color: "text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-900/20 dark:border-amber-800" }
    return { label: "Disponible", variant: "default" as const, color: "text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-900/20 dark:border-emerald-800" }
  }

  const handleExportExcel = () => exportRows(async rows => {
    const { exportToExcel } = await import("@/lib/export-utils")
    const dataToExport = rows.map(product => ({
      "Nombre": product.name,
      "Código": product.code,
      "Código de Barras": product.barcode || "-",
      "Marca": product.brands?.name || "-",
      "Categoría": product.product_categories?.name || "-",
      "Unidad": product.unit_of_measure,
      "Stock Actual": product.current_stock,
      "Stock Mínimo": product.minimum_stock,
      "Ubicación": product.location || "-",
      "Precio Costo": product.cost_price,
      "Precio Venta": product.sale_price,
      "Estado": product.is_active ? "Activo" : "Inactivo"
    }))

    if (!exportToExcel(dataToExport, {
      filename: `reporte-productos-${new Date().toISOString().split('T')[0]}`,
      sheetName: "Productos",
    })) return void toast.error("No se pudo generar el Excel")

    toast.success("Reporte Excel generado exitosamente")
  })

  const handleExportPDF = () => exportRows(async rows => {
    const { generateProductReportPDF } = await import("@/lib/product-report-generator")
    const reportProducts = rows.map(p => ({
      ...p,
      brand: p.brands?.name || "",
      category: p.product_categories?.name || "",
    }))

    // Preparar nombre de marca/categoría para filtros
    // Si ID es "all", mostramos todos, si no buscamos el nombre
    let brandName = "Todas"
    if (selectedBrand !== "all") {
      brandName = brands.find(b => b.id === selectedBrand)?.name || selectedBrand
    }

    let categoryName = "Todas"
    if (selectedCategory !== "all") {
      categoryName = categories.find(c => c.id === selectedCategory)?.name || selectedCategory
    }

    generateProductReportPDF({
      companyName: selectedCompany?.name || "Empresa",
      generatedBy: user?.full_name || "Usuario",
      products: reportProducts,
      filters: {
        brand: brandName,
        category: categoryName,
        stockStatus: stockFilter,
        search: searchTerm
      }
    })

    toast.success("Reporte PDF generado exitosamente")
  })

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 space-y-5"
    >
      {/* Header */}
      <motion.div variants={itemVariants}>
        <ClarityPageHeader
          eyebrow={user?.role === "admin" && selectedCompany ? selectedCompany.name : "Almacén"}
          title="Productos"
          description={isSalesUser ? "Consulta de disponibilidad y precios" : "Catálogo maestro de inventario"}
          actions={
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button disabled={!canExport} variant="outline" size="sm" className="h-9 gap-1.5">
                    <FileDown className="h-4 w-4 text-muted-foreground" />
                    <span className="hidden sm:inline">{exporting ? "Exportando…" : "Exportar"}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={handleExportExcel} className="cursor-pointer">
                    <TableIcon className="h-4 w-4 mr-2 text-muted-foreground" />
                    <span>Exportar a Excel</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportPDF} className="cursor-pointer">
                    <FileText className="h-4 w-4 mr-2 text-muted-foreground" />
                    <span>Exportar a PDF</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing} className="h-9">
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${refreshing ? "animate-spin" : ""}`} />
                Actualizar
              </Button>
              {!isSalesUser && (
                <Button asChild size="sm" className="h-9 px-4">
                  <Link href="/warehouse/products/new">
                    <Plus className="h-4 w-4 mr-1.5" />
                    Nuevo producto
                  </Link>
                </Button>
              )}
            </>
          }
        />
      </motion.div>

      {isSalesUser && (
        <motion.div variants={itemVariants} className="p-4 bg-muted/60 border border-border rounded-2xl flex items-center gap-3">
          <div className="p-2 bg-card border border-border rounded-lg">
            <Eye className="h-4 w-4 text-[#F49050]" />
          </div>
          <div>
            <h4 className="font-semibold text-foreground text-sm">Modo Consulta</h4>
            <p className="text-xs text-muted-foreground">Visualización de stock y precios en tiempo real</p>
          </div>
        </motion.div>
      )}

      {/* Interactive Stock Filter Cards */}
      <motion.div variants={itemVariants} className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          { label: "Todos", value: pagination.total || filteredProducts.length, filter: "all", tone: "neutral" as const, note: "Catálogo completo" },
          { label: "Disponibles", value: filteredProducts.filter((p) => p.current_stock > p.minimum_stock).length, filter: "available", tone: "emerald" as const, note: "En esta vista" },
          { label: "Stock bajo", value: filteredProducts.filter((p) => p.current_stock > 0 && p.current_stock <= p.minimum_stock).length, filter: "low", tone: "coral" as const, note: "Revisar reposición" },
          { label: "Sin stock", value: filteredProducts.filter((p) => p.current_stock <= 0).length, filter: "out", tone: "red" as const, note: "Agotados" },
        ].map((stat) => (
          <ClarityFilterCard
            key={stat.filter}
            label={stat.label}
            value={loading ? "—" : stat.value}
            note={stat.note}
            tone={stat.tone}
            active={stockFilter === stat.filter}
            onClick={() => setStockFilter(stat.filter)}
          />
        ))}
      </motion.div>

      {/* Inline Search & Classification Strip */}
      <motion.div variants={itemVariants} className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nombre, código o código de barras..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 bg-card"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedBrand} onValueChange={setSelectedBrand}>
            <SelectTrigger className="w-[170px] bg-card">
              <SelectValue placeholder="Marca" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las marcas</SelectItem>
              {brands.map((brand) => (
                <SelectItem key={brand.id} value={brand.id}>{brand.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger className="w-[180px] bg-card">
              <SelectValue placeholder="Categoría" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las categorías</SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </motion.div>

      {/* Clean 3-Column Product List */}
      <motion.div variants={itemVariants} className="space-y-4">
        {failed ? (
          <div role="alert" className="rounded-2xl border border-border bg-card p-8 text-center">
            <p className="text-sm text-foreground">No se pudieron cargar los productos.</p>
            <Button variant="outline" size="sm" className="mt-3 rounded-xl" onClick={refresh}>Reintentar</Button>
          </div>
        ) : loading ? (
          <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3.5 w-1/4" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 px-4 text-center">
            <Package className="mb-3 h-7 w-7 text-muted-foreground/60" />
            <h3 className="text-base font-semibold text-foreground">No se encontraron productos</h3>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Prueba ajustando los filtros o buscando con otros términos.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
            {filteredProducts.map((product) => {
              const stockStatus = getStockStatus(product.current_stock, product.minimum_stock)
              const dotColor =
                product.current_stock <= 0
                  ? "bg-red-500"
                  : product.current_stock <= product.minimum_stock
                    ? "bg-[#F49050]"
                    : "bg-emerald-500"

              return (
                <div
                  key={product.id}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/warehouse/products/${product.id}`}
                        className="truncate text-sm font-semibold text-foreground hover:underline"
                      >
                        {product.name}
                      </Link>
                      <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {product.code}
                      </span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {product.brands?.name || "Sin marca"}
                      {product.product_categories?.name ? ` · ${product.product_categories.name}` : ""}
                      {product.location ? ` · ${product.location}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 sm:shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {product.current_stock} <span className="text-xs font-normal text-muted-foreground lowercase">{product.unit_of_measure}</span>
                      </p>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                        {stockStatus.label}
                      </span>
                    </div>
                    <div className="text-right min-w-[96px]">
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {formatCurrency(product.sale_price)}
                      </p>
                      <p className="text-[11px] tabular-nums text-muted-foreground">
                        + IGV {formatCurrency(product.sale_price * 1.18)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 sm:shrink-0">
                    <Button variant="outline" size="sm" asChild className="h-8 rounded-lg px-3 text-xs">
                      <Link href={`/warehouse/products/${product.id}`}>Ver</Link>
                    </Button>
                    {!isSalesUser && (
                      <Button variant="ghost" size="icon" asChild className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground">
                        <Link href={`/warehouse/products/edit/${product.id}`}>
                          <Edit className="h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <CommercialPagination {...pagination} label="productos" />
      </motion.div>
    </motion.div>
  )
}
