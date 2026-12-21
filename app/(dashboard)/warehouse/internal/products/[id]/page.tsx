"use client"

import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect, useRef } from "react"
import { useParams, useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Separator } from "@/components/ui/separator"
import {
  ArrowLeft,
  Package,
  AlertTriangle,
  Edit,
  Calendar,
  MapPin,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  User,
  Eye,
  QrCode,
  Tag,
  ListOrdered,
  Printer,
  Trash2,
  Boxes,
  ListChecks,
  Loader2,
} from "lucide-react"
import Link from "next/link"
import { useAuth } from "@/lib/auth-context"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { format } from "date-fns"
import { formatInTimeZone } from "date-fns-tz"
import { es } from "date-fns/locale"
import { QRDisplayDialog } from "@/components/qr-code-display"
import QRCodeLib from "qrcode"
import { QuickSerialMovementDialog } from "@/components/warehouse/quick-serial-movement-dialog"
// Importar AlertDialog y sus componentes, y actualizar sticker-print-service
import {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog"
import { registerStickerPrint, getLastStickerPrint, hasStickerBeenPrinted } from "@/lib/sticker-print-service"
import { StickerPrintIndicator } from "@/components/warehouse/sticker-print-indicator"

interface Product {
  id: string
  code: string
  name: string
  description: string | null
  category_id: string
  unit_of_measure: string
  current_stock: number
  minimum_stock: number
  cost_price: number | null
  location: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  qr_code_hash: string | null
  is_serialized: boolean
  internal_product_categories?: {
    id: number
    name: string
    color: string
  }
}

interface Movement {
  id: string
  movement_type: "entrada" | "salida" | "ajuste" | "baja"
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
  serial_id: string | null
  internal_product_serials: {
    serial_number: string
  } | null
}

interface SerializedProduct {
  id: string
  product_id: string
  serial_number: string
  status: "in_stock" | "sold" | "damaged" | "lost" | "withdrawn" | "in_repair" | "out_of_stock" | string
  current_location: string | null
  assigned_department: string | null // Added this field
  qr_code_hash: string | null
  created_at: string
  updated_at: string
  company_id: string
  condition?: "nuevo" | "usado" // Added condition field
}

interface Department {
  id: string
  name: string
}

const MOVEMENT_TYPES = [
  { value: "entrada", label: "Entrada", icon: ArrowUp, color: "text-emerald-600 dark:text-emerald-400", bgColor: "bg-emerald-500/10" },
  { value: "salida", label: "Asignación", icon: ArrowDown, color: "text-destructive", bgColor: "bg-destructive/10" },
  { value: "ajuste", icon: RotateCcw, color: "text-foreground", bgColor: "bg-muted", label: "Ajuste" },
  { value: "baja", label: "Baja del Sistema", icon: Trash2, color: "text-[#d46f2c] dark:text-[#F49050]", bgColor: "bg-[#F49050]/10" }, // ← NUEVO
]

export default function InternalProductDetailPage() {
  const params = useParams()
  const router = useRouter()
  const { user } = useAuth()
  const [product, setProduct] = useState<Product | null>(null)
  const [serials, setSerials] = useState<SerializedProduct[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [qrDialogOpen, setQrDialogOpen] = useState(false)
  const [qrData, setQrData] = useState("")
  const [qrTitle, setQrTitle] = useState("")
  const printRef = useRef<HTMLDivElement>(null)
  const [departments, setDepartments] = useState<Department[]>([])

  const [quickMovementType, setQuickMovementType] = useState<"salida" | "baja">("salida")
  const [isQuickMovementOpen, setIsQuickMovementOpen] = useState(false)
  const [selectedSerial, setSelectedSerial] = useState<SerializedProduct | null>(null)

  const [serialStickerPrintData, setSerialStickerPrintData] = useState<Record<string, any>>({})
  const [bulkStickerPrintData, setBulkStickerPrintData] = useState<any>(null)

  const [reprintConfirmDialog, setReprintConfirmDialog] = useState<{
    open: boolean
    type: "bulk" | "serial" | "all" | null
    serialData?: SerializedProduct | null
    lastPrintData?: any
  }>({
    open: false,
    type: null,
  })

  const logStickerPrint = async (serialId?: string | null, quantity = 1) => {
    if (!user?.id || !user?.company_id) return

    await registerStickerPrint({
      productId: product?.id || "",
      serialId: serialId || null,
      userId: user.id,
      companyId: user.company_id,
      quantity,
      client: supabase,
    })
  }

  const handleReprintConfirm = async () => {
    try {
      switch (reprintConfirmDialog.type) {
        case "bulk":
          await executePrintBulkSticker()
          break
        case "serial":
          if (reprintConfirmDialog.serialData) {
            await executePrintSticker(reprintConfirmDialog.serialData)
          }
          break
        case "all":
          await executePrintAllStickers()
          break
      }
      setReprintConfirmDialog({ open: false, type: null })
    } catch (error) {
      console.error("Error in handleReprintConfirm:", error)
    }
  }

  // Diseñado para stickers de 50mm x 25mm con QR y badge de "A GRANEL".
  const handlePrintBulkSticker = async () => {
    if (!product || !user?.company_id) return

    try {
      const hasBeenPrinted = await hasStickerBeenPrinted(product.id, null, user.company_id, supabase)
      const lastPrint = await getLastStickerPrint(product.id, null, user.company_id, supabase)

      if (hasBeenPrinted && lastPrint) {
        setReprintConfirmDialog({
          open: true,
          type: "bulk",
          lastPrintData: lastPrint,
        })
      } else {
        await executePrintBulkSticker()
      }
    } catch (error) {
      console.error("Error checking bulk sticker print status:", error)
      toast.error("Error al verificar estado de impresión")
    }
  }

  const executePrintBulkSticker = async () => {
    if (!product) return

    try {
      const { data: companyData } = user?.company_id
        ? await supabase.from("companies").select("name").eq("id", user.company_id).single()
        : { data: null }
      const companyName = companyData?.name || "EMPRESA"
      const currentYear = new Date().getFullYear()

      let qrCodeUrl = ""
      if (product.qr_code_hash) {
        const publicUrl = `${window.location.origin}/public/internal-product/${product.qr_code_hash}`
        qrCodeUrl = await QRCodeLib.toDataURL(publicUrl, {
          errorCorrectionLevel: "H",
          width: 1024,
          margin: 1,
        })
      }

      const printWindow = window.open("", "_blank")
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Etiqueta Granel - ${product.name}</title>
              <style>
                @page { size: 50mm 25mm; margin: 0; }
                body { margin: 0; padding: 0; font-family: Arial, sans-serif; background: white; }
                .sticker { width: 50mm; height: 25mm; display: flex; flex-direction: row; padding: 0; overflow: hidden; }
                .main-content { flex: 1; display: flex; flex-direction: column; padding: 3mm 2mm 3mm 5mm; min-width: 0; }
                .header-row { display: flex; align-items: center; justify-content: space-between; border-bottom: 0.5px solid #ccc; margin-bottom: 1mm; padding-bottom: 0.5mm; }
                .company-text { font-size: 5pt; font-weight: 750; text-transform: uppercase; }
                .atlas-badge { font-size: 5pt; font-weight: 800; color: #fff; background: #000; padding: 0.5mm 1.5mm; border-radius: 2px; }
                .serial { font-weight: 700; font-size: 7pt; font-family: monospace; margin-bottom: 1mm; }
                .product-name {
                  font-weight: 700;
                  font-size: 6.5pt;
                  line-height: 1.1;
                  white-space: normal;
                  overflow: hidden;
                  display: -webkit-box;
                  -webkit-line-clamp: 4;
                  -webkit-box-orient: vertical;
                  margin-top: 1mm;
                }
                .qr-column { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 17mm; padding-right: 0.5mm; }
                .qr-column img { width: 16mm; height: 16mm; image-rendering: pixelated; image-rendering: -moz-crisp-edges; }
              </style>
            </head>
            <body>
              <div class="sticker">
                <div class="main-content">
                  <div class="header-row">
                    <span class="company-text">${companyName} INV ${currentYear}</span>
                    <span class="atlas-badge">ATLAS</span>
                  </div>
                  <div class="serial">A GRANEL</div>
                  <div class="product-name">${product.name}</div>
                </div>
                ${qrCodeUrl ? `<div class="qr-column"><img src="${qrCodeUrl}" alt="QR" /></div>` : ""}
              </div>
            </body>
          </html>
        `)
        printWindow.document.close()
        setTimeout(() => {
          printWindow.print()
          printWindow.close()
        }, 500)

        await logStickerPrint(null, 1)
      }
    } catch (error) {
      console.error("Error printing bulk sticker:", error)
      toast.error("Error al generar la etiqueta para granel")
    }
  }

  useEffect(() => {
    if (params.id && user?.company_id) {
      fetchProductDetails()
    }
  }, [params.id, user?.company_id])

  const fetchProductDetails = async () => {
    try {
      setLoading(true)

      if (!user?.company_id) return
      const companyId = user.company_id
      const productId = String(params.id)
      const { data: deptsData } = await supabase
        .from("departments")
        .select("id, name")
        .eq("company_id", companyId)

      setDepartments(deptsData || [])

      const { data: productData, error: productError } = await supabase
        .from("internal_products")
        .select(
          `
          *,
          internal_product_categories (
            id,
            name,
            color
          )
        `,
        )
        .eq("id", productId)
        .eq("company_id", companyId)
        .single()

      if (productError) throw productError

      let calculatedStock = productData.current_stock
      if (productData?.is_serialized) {
        const { count, error: serialCountError } = await supabase
          .from("internal_product_serials")
          .select("id", { count: "exact", head: true })
          .eq("product_id", productId)
          .eq("status", "in_stock") // Only count items that are in stock
          .eq("company_id", companyId)

        if (!serialCountError) {
          calculatedStock = count || 0
        }
      }

      setProduct({ ...productData, current_stock: calculatedStock } as unknown as Product)

      if (productData?.is_serialized) {
        const { data: serialsData, error: serialsError } = await supabase
          .from("internal_product_serials")
          .select("*") // Select all relevant fields for SerializedProduct
          .eq("product_id", productId)
          .eq("company_id", companyId)
          .order("serial_number", { ascending: true })

        if (serialsError) throw serialsError
        setSerials((serialsData || []) as unknown as SerializedProduct[])

        const printDataMap: Record<string, any> = {}
        await Promise.all(
          (serialsData || []).map(async (serial) => {
            const lastPrint = await getLastStickerPrint(productData.id, serial.id, companyId)
            printDataMap[serial.id] = lastPrint
          }),
        )
        setSerialStickerPrintData(printDataMap)
      } else {
        setSerials([])
        const lastBulkPrint = await getLastStickerPrint(productData.id, null, companyId)
        setBulkStickerPrintData(lastBulkPrint)
      }

      const { data: movementsData, error: movementsError } = await supabase
        .from("internal_inventory_movements")
        .select(
          `
          *,
          internal_products (
            is_serialized
          ),
          internal_product_serials (
            serial_number
          )
        `,
        )
        .eq("product_id", productId)
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })

      if (movementsError) throw movementsError

      setMovements((movementsData || []) as unknown as Movement[])
    } catch (error) {
      console.error("Error fetching product details:", error)
      toast.error("Error al cargar los detalles del producto")
      router.push("/warehouse/internal/products")
    } finally {
      setLoading(false)
    }
  }

  const resolveLocation = (location: string | null): string => {
    if (!location) return "N/A"

    // Check if it's a UUID (department ID)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (uuidRegex.test(location)) {
      const dept = departments.find((d) => d.id === location)
      return dept?.name || location
    }

    return location
  }

  const handleGenerateQR = (type: "product" | "serial", item: Product | SerializedProduct) => {
    let qrContent = ""
    let qrTitleText = ""

    if (type === "product" && "code" in item) {
      qrContent = `${window.location.origin}/public/internal-product/${item.qr_code_hash}`
      qrTitleText = `QR para Modelo: ${item.name} (${item.code})`
    } else if (type === "serial" && "serial_number" in item) {
      qrContent = `${window.location.origin}/public/internal-product/${item.qr_code_hash}`
      qrTitleText = `QR para Serie: ${item.serial_number}`
    }

    setQrData(qrContent)
    setQrTitle(qrTitleText)
    setQrDialogOpen(true)
  }

  const handlePrintSticker = async (serial: SerializedProduct) => {
    if (!user?.company_id) return

    try {
      const hasBeenPrinted = await hasStickerBeenPrinted(product?.id || "", serial.id, user.company_id)
      const lastPrint = await getLastStickerPrint(product?.id || "", serial.id, user.company_id)

      if (hasBeenPrinted && lastPrint) {
        setReprintConfirmDialog({
          open: true,
          type: "serial",
          serialData: serial,
          lastPrintData: lastPrint,
        })
      } else {
        await executePrintSticker(serial)
      }
    } catch (error) {
      console.error("Error checking serial sticker print status:", error)
      toast.error("Error al verificar estado de impresión")
    }
  }

  const executePrintSticker = async (serial: SerializedProduct) => {
    try {
      const { data: companyData } = user?.company_id
        ? await supabase.from("companies").select("name").eq("id", user.company_id).single()
        : { data: null }

      const companyName = companyData?.name || "EMPRESA"
      const currentYear = new Date().getFullYear()

      const resolvedLocation = resolveLocation(serial.current_location)

      let qrCodeUrl = ""
      if (serial.qr_code_hash) {
        const publicUrl = `${window.location.origin}/public/internal-product/${serial.qr_code_hash}`
        qrCodeUrl = await QRCodeLib.toDataURL(publicUrl, {
          errorCorrectionLevel: "H",
          width: 1024,
          margin: 1,
          color: {
            dark: "#000000",
            light: "#ffffff",
          },
        })
      }

      const printWindow = window.open("", "_blank")
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Etiqueta - ${serial.serial_number}</title>
              <meta charset="UTF-8">
              <style>
                @page {
                  size: 50mm 25mm;
                  margin: 0;
                }
                * {
                  box-sizing: border-box;
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
                body {
                  font-family: Arial, sans-serif;
                  margin: 0;
                  padding: 0;
                  background: white;
                }
                .sticker {
                  width: 50mm;
                  height: 25mm;
                  border: none;
                  background: white;
                  display: flex;
                  flex-direction: row;
                  box-sizing: border-box;
                  overflow: hidden;
                }
                .main-content {
                  flex: 1;
                  display: flex;
                  flex-direction: column;
                  padding: 3mm 2mm 3mm 5mm;
                  min-width: 0;
                  overflow: hidden;
                }
                .header-row {
                  display: flex;
                  align-items: center;
                  justify-content: space-between;
                  padding-bottom: 1mm;
                  border-bottom: 0.5px solid #ccc;
                  margin-bottom: 1mm;
                }
                .company-text {
                  font-size: 5pt;
                  font-weight: 750;
                  color: #000;
                  line-height: 1;
                  text-transform: uppercase;
                  letter-spacing: 0.2px;
                }
                .atlas-badge {
                  font-size: 5pt;
                  font-weight: 800;
                  color: #fff;
                  background: #000;
                  padding: 0.5mm 1.5mm;
                  border-radius: 3px;
                }
                .serial {
                  font-weight: 700;
                  font-size: 7pt;
                  font-family: monospace;
                  letter-spacing: 0.1px;
                  margin-bottom: 1mm;
                  line-height: 1;
                }
                .product-name {
                  font-weight: 700;
                  font-size: 9pt;
                  white-space: normal;
                  overflow: hidden;
                  display: -webkit-box;
                  -webkit-line-clamp: 3;
                  -webkit-box-orient: vertical;
                  line-height: 1.1;
                  margin-top: 1mm;
                  margin-bottom: 0.5mm;
                }
                .qr-column {
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  width: 16mm;
                  padding-right: 0.5mm;
                }
                .qr-column img {
                  width: 15mm;
                  height: 15mm;
                }
              </style>
            </head>
            <body>
              <div class="sticker">
                <div class="main-content">
                  <div class="header-row">
                    <span class="company-text">${companyName} INV ${currentYear}</span>
                    <span class="atlas-badge">ATLAS</span>
                  </div>
                  <div class="serial">${serial.serial_number}</div>
                  <div class="product-name">${product?.name || ""}</div>
                  <div class="info-grid">
                    <div class="info-row">
                      <span class="info-label">Producto:</span>
                      <span class="info-value">${product?.name || ""}</span>
                    </div>
                  </div>
                </div>
                ${
                  qrCodeUrl
                    ? `
              <div class="qr-column">
                <img src="${qrCodeUrl}" alt="QR" />
              </div>
              `
                    : ""
                }
              </div>
            </body>
          </html>
        `)
        printWindow.document.close()
        setTimeout(() => {
          printWindow.print()
        }, 250)

        await logStickerPrint(serial.id, 1)
      }
    } catch (error) {
      console.error("Error generating sticker:", error)
      toast.error("Error al generar la etiqueta")
    }
  }

  const handlePrintAllStickers = async () => {
    if (!product || serials.length === 0 || !user?.company_id) return

    try {
      // Verificar si todas las series ya han sido impresas
      const inStockSerials = serials.filter((s) => s.status === "in_stock")
      if (inStockSerials.length === 0) {
        toast.error("No hay productos en stock para imprimir etiquetas")
        return
      }

      // Verificar si al menos una serie ya fue impresa
      let hasAnyBeenPrinted = false
      for (const serial of inStockSerials) {
        const hasBeenPrinted = await hasStickerBeenPrinted(product.id, serial.id, user.company_id, supabase)
        if (hasBeenPrinted) {
          hasAnyBeenPrinted = true
          break
        }
      }

      if (hasAnyBeenPrinted) {
        const lastPrint = await getLastStickerPrint(product.id, inStockSerials[0].id, user.company_id, supabase)
        setReprintConfirmDialog({
          open: true,
          type: "all",
          lastPrintData: lastPrint,
        })
      } else {
        await executePrintAllStickers()
      }
    } catch (error) {
      console.error("Error checking all stickers print status:", error)
      toast.error("Error al verificar estado de impresión")
    }
  }

  const executePrintAllStickers = async () => {
    if (!product || serials.length === 0) return

    try {
      const { data: companyData } = user?.company_id
        ? await supabase.from("companies").select("name").eq("id", user.company_id).single()
        : { data: null }
      const companyName = companyData?.name || "EMPRESA"
      const currentYear = new Date().getFullYear()

      const inStockSerials = serials.filter((s) => s.status === "in_stock")

      const stickersHtml = await Promise.all(
        inStockSerials.map(async (serial) => {
          let qrCodeUrl = ""
          if (serial.qr_code_hash) {
            const publicUrl = `${window.location.origin}/public/internal-product/${serial.qr_code_hash}`
            qrCodeUrl = await QRCodeLib.toDataURL(publicUrl, {
              errorCorrectionLevel: "H",
              width: 1024,
              margin: 1,
            })
          }

          const resolvedLocation = resolveLocation(serial.current_location)

          return `
            <div class="sticker">
              <div class="main-content">
                <div class="header-row">
                  <span class="company-text">${companyName} INV ${currentYear}</span>
                  <span class="atlas-badge">ATLAS</span>
                </div>
                <div class="serial">${serial.serial_number}</div>
                <div class="product-name">${product.name}</div>
              </div>
              ${qrCodeUrl ? `<div class="qr-column"><img src="${qrCodeUrl}" alt="QR" /><div class="qr-label">Escanear</div></div>` : ""}
            </div>
          `
        }),
      )

      const printWindow = window.open("", "_blank")
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Etiquetas - ${product.name}</title>
              <style>
                @page { size: 50mm 25mm; margin: 0; }
                body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
                .sticker { width: 50mm; height: 25mm; display: flex; flex-direction: row; padding: 0; overflow: hidden; page-break-after: always; }
                .main-content { flex: 1; display: flex; flex-direction: column; padding: 3mm 2mm 3mm 5mm; min-width: 0; }
                .header-row { display: flex; align-items: center; justify-content: space-between; border-bottom: 0.5px solid #ccc; margin-bottom: 1mm; padding-bottom: 0.5mm; }
                .company-text { font-size: 5pt; font-weight: 750; text-transform: uppercase; }
                .atlas-badge { font-size: 5pt; font-weight: 800; color: #fff; background: #000; padding: 0.5mm 1.5mm; border-radius: 2px; }
                .serial { font-weight: 700; font-size: 7pt; font-family: monospace; margin-bottom: 1mm; }
                .product-name {
                  font-weight: 700;
                  font-size: 8pt;
                  line-height: 1.1;
                  white-space: normal;
                  overflow: hidden;
                  display: -webkit-box;
                  -webkit-line-clamp: 4;
                  -webkit-box-orient: vertical;
                }
                .info-grid { display: flex; flex-direction: column; gap: 0.5mm; }
                .info-row { display: flex; gap: 1mm; font-size: 6pt; }
                .info-label { font-weight: 600; min-width: 20px; }
                .info-value { font-family: monospace; font-size: 5pt; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .qr-column { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 16mm; padding-right: 0.5mm; gap: 1mm; }
                .qr-column img { width: 15mm; height: 15mm; image-rendering: pixelated; image-rendering: -moz-crisp-edges; -ms-interpolation-mode: nearest-neighbor; }
                .qr-label { font-size: 4pt; font-weight: 600; text-transform: uppercase; }
              </style>
            </head>
            <body>
              ${stickersHtml.join("")}
            </body>
          </html>
        `)
        printWindow.document.close()
        setTimeout(() => {
          printWindow.print()
          printWindow.close()
        }, 500)

        // Registrar todas las impresiones en paralelo
        await Promise.all(inStockSerials.map((serial) => logStickerPrint(serial.id, 1)))
      }
    } catch (error) {
      console.error("Error printing all stickers:", error)
      toast.error("Error al generar las etiquetas")
    }
  }

  if (loading) {
    return (
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando producto...</p>
        </CardContent>
      </Card>
    )
  }

  if (!product) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <CardHeader className="items-center">
          <div className="p-3.5 rounded-2xl bg-muted mb-2">
            <Package className="h-7 w-7 text-muted-foreground" />
          </div>
          <CardTitle>Producto no encontrado</CardTitle>
          <CardDescription>El producto que buscas no existe o no tienes permisos para verlo.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/warehouse/internal/products">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Productos
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const stockStatus = product.current_stock <= product.minimum_stock ? "low" : "normal"

  const movementStats = {
    total: movements.length,
    entradas: movements.filter((m) => m.movement_type === "entrada").length,
    salidas: movements.filter((m) => m.movement_type === "salida").length,
    ajustes: movements.filter((m) => m.movement_type === "ajuste").length,
    bajas: movements.filter((m) => m.movement_type === "baja").length,
  }

  return (
    <div className="min-w-0 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground -ml-2">
            <Link href="/warehouse/internal/products">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Productos
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="atlas-heading text-foreground">{product.name}</h1>
            <Badge variant={product.is_active ? "default" : "secondary"}>
              {product.is_active ? "Activo" : "Inactivo"}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono bg-muted px-2 py-0.5 rounded-md border border-border text-foreground">
              {product.code}
            </span>
            {product.is_serialized ? (
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/25 gap-1">
                <ListChecks className="h-3 w-3" />
                Activo Fijo (Serializado)
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25 gap-1">
                <Boxes className="h-3 w-3" />
                Consumible (A Granel)
              </Badge>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            onClick={product.is_serialized ? () => handleGenerateQR("product", product) : handlePrintBulkSticker}
            disabled={!product.qr_code_hash && !product.is_serialized}
          >
            {product.is_serialized ? (
              <>
                <QrCode className="h-4 w-4 mr-2" /> Generar QR
              </>
            ) : (
              <>
                <Printer className="h-4 w-4 mr-2" /> Imprimir Etiqueta
              </>
            )}
          </Button>
          <Button asChild>
            <Link href={`/warehouse/internal/products/edit/${product.id}`}>
              <Edit className="h-4 w-4 mr-2" />
              Editar
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Metrics Strip (always visible on mobile) */}
      <div className="atlas-metrics">
        <Card>
          <CardContent className="flex items-center gap-3.5 p-5">
            <div className="atlas-symbol">
              <Package className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-medium text-muted-foreground">Stock Actual</h3>
              <p className={`text-2xl font-bold tabular-nums ${stockStatus === "low" ? "text-destructive" : "text-foreground"}`}>
                {product.current_stock}
              </p>
              <p className="text-xs text-muted-foreground">
                {product.unit_of_measure}{stockStatus === "low" ? " · Stock bajo" : ""}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3.5 p-5">
            <div className="atlas-symbol">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-medium text-muted-foreground">Stock Mínimo</h3>
              <p className="text-2xl font-bold text-foreground tabular-nums">{product.minimum_stock}</p>
              <p className="text-xs text-muted-foreground">{product.unit_of_measure}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3.5 p-5">
            <div className="atlas-symbol">
              <Tag className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-medium text-muted-foreground">Valor Estimado</h3>
              <p className="text-2xl font-bold font-mono text-foreground tabular-nums truncate">
                S/ {(product.current_stock * (product.cost_price || 0)).toFixed(2)}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3.5 p-5">
            <div className="atlas-symbol">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-medium text-muted-foreground">Movimientos</h3>
              <p className="text-2xl font-bold text-foreground tabular-nums">{movementStats.total}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {movementStats.entradas} ent · {movementStats.salidas} sal
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {stockStatus === "low" && (
        <div className="flex items-center gap-3 p-4 rounded-xl border border-amber-500/30 bg-amber-500/10">
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold text-foreground">Stock bajo — requiere reposición</p>
            <p className="text-muted-foreground">
              El stock actual ({product.current_stock}) está por debajo o igual al mínimo ({product.minimum_stock}).
            </p>
          </div>
        </div>
      )}

      {/* Details & Movement Stats */}
      <div className="atlas-editor">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" />
              Información del Producto
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {product.description && (
              <p className="text-sm text-foreground/90 leading-relaxed bg-muted/50 border border-border rounded-xl p-4">
                {product.description}
              </p>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
              <div>
                <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Categoría</dt>
                <dd className="mt-1">
                  {product.internal_product_categories ? (
                    <span className="inline-flex items-center gap-2 font-medium text-foreground">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: product.internal_product_categories.color }}
                      />
                      {product.internal_product_categories.name}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Sin categoría</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Unidad de Medida</dt>
                <dd className="mt-1 font-medium text-foreground">{product.unit_of_measure}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Costo Unitario</dt>
                <dd className="mt-1 font-mono font-semibold text-foreground tabular-nums">
                  {product.cost_price !== null ? `S/ ${product.cost_price.toFixed(2)}` : "N/A"}
                </dd>
              </div>
              {product.location && (
                <div>
                  <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Ubicación</dt>
                  <dd className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
                    <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                    {resolveLocation(product.location)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Creado</dt>
                <dd className="mt-1 flex items-center gap-1.5 text-foreground tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  {formatInTimeZone(product.created_at, "America/Lima", "dd/MM/yyyy HH:mm", { locale: es })}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Última Actualización</dt>
                <dd className="mt-1 flex items-center gap-1.5 text-foreground tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  {formatInTimeZone(product.updated_at, "America/Lima", "dd/MM/yyyy HH:mm", { locale: es })}
                </dd>
              </div>
            </dl>

            {!product.is_serialized && (
              <div className="p-4 rounded-xl border border-amber-500/25 bg-amber-500/10 flex items-start gap-3">
                <Boxes className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-2 min-w-0">
                  <p className="text-sm font-semibold text-foreground">Producto a Granel (Sin Seriales)</p>
                  <p className="text-xs text-muted-foreground">
                    Este producto no utiliza etiquetas individuales. El stock se gestiona mediante conteo directo en
                    movimientos de entrada y salida.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-medium text-foreground">Estado del Sticker:</span>
                    <StickerPrintIndicator
                      productId={product.id}
                      serialId={null}
                      isSerializedProduct={false}
                      lastPrintInfo={bulkStickerPrintData}
                    />
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Resumen de Actividad</CardTitle>
            <CardDescription>Distribución de movimientos registrados</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="text-center p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10">
                <ArrowUp className="h-4 w-4 mx-auto mb-1 text-emerald-700 dark:text-emerald-300" />
                <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">{movementStats.entradas}</div>
                <p className="text-xs text-muted-foreground">Entradas</p>
              </div>
              <div className="text-center p-3 rounded-xl border border-destructive/20 bg-destructive/10">
                <ArrowDown className="h-4 w-4 mx-auto mb-1 text-destructive" />
                <div className="text-xl font-bold text-destructive tabular-nums">{movementStats.salidas}</div>
                <p className="text-xs text-muted-foreground">Salidas</p>
              </div>
              <div className="text-center p-3 rounded-xl border border-primary/20 bg-primary/10">
                <RotateCcw className="h-4 w-4 mx-auto mb-1 text-primary" />
                <div className="text-xl font-bold text-primary tabular-nums">{movementStats.ajustes}</div>
                <p className="text-xs text-muted-foreground">Ajustes</p>
              </div>
              <div className="text-center p-3 rounded-xl border border-amber-500/20 bg-amber-500/10">
                <Trash2 className="h-4 w-4 mx-auto mb-1 text-amber-700 dark:text-amber-300" />
                <div className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">{movementStats.bajas}</div>
                <p className="text-xs text-muted-foreground">Bajas</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Serialized Units Card */}
      {product.is_serialized && (
        <>
          <QuickSerialMovementDialog
            isOpen={isQuickMovementOpen}
            onOpenChange={setIsQuickMovementOpen}
            type={quickMovementType}
            product={product}
            serial={selectedSerial}
            companyId={user?.company_id || ""}
            onSuccess={fetchProductDetails}
          />
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ListOrdered className="h-5 w-5 text-primary" />
                  Números de Serie en Stock
                </CardTitle>
                <CardDescription>Control individual de unidades serializadas</CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={handlePrintAllStickers} className="shrink-0">
                <Printer className="h-4 w-4 mr-2" />
                Imprimir Todos ({serials.filter((s) => s.status === "in_stock").length})
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {serials.length === 0 ? (
                <div className="text-center py-12 px-6">
                  <Tag className="h-8 w-8 mx-auto mb-2 text-muted-foreground opacity-50" />
                  <p className="text-sm font-medium text-foreground">
                    No hay unidades serializadas registradas para este producto.
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Genera un movimiento de entrada para agregar stock y crear series automáticamente.
                  </p>
                </div>
              ) : (
                <div className="atlas-table overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-6">N° Serie</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Ubicación Actual</TableHead>
                        <TableHead>Creado</TableHead>
                        <TableHead>Sticker</TableHead>
                        <TableHead className="text-right pr-6">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {serials.map((serial) => (
                        <TableRow key={serial.id}>
                          <TableCell className="pl-6 font-medium font-mono">{serial.serial_number}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant={
                                  serial.status === "in_stock"
                                    ? "default"
                                    : serial.status === "out_of_stock" ||
                                        serial.status === "sold" ||
                                        serial.status === "lost" ||
                                        serial.status === "damaged"
                                      ? "destructive"
                                      : serial.status === "withdrawn"
                                        ? "secondary"
                                        : "outline"
                                }
                              >
                                {serial.status === "in_stock"
                                  ? "En Stock"
                                  : serial.status === "out_of_stock" || serial.status === "sold"
                                    ? "Asignado/Vendido"
                                    : serial.status === "in_repair"
                                      ? "En Reparación"
                                      : serial.status === "withdrawn"
                                        ? "Dado de Baja"
                                        : serial.status === "damaged"
                                          ? "Dañado"
                                          : "Desconocido"}
                              </Badge>
                              {serial.condition && (
                                <Badge variant="outline" className="text-xs">
                                  {serial.condition === "nuevo" ? "Nuevo" : "Usado"}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>{resolveLocation(serial.current_location)}</TableCell>
                          <TableCell className="tabular-nums text-muted-foreground whitespace-nowrap">
                            {formatInTimeZone(serial.created_at, "America/Lima", "dd/MM/yyyy HH:mm", { locale: es })}
                          </TableCell>
                          <TableCell>
                            <StickerPrintIndicator
                              productId={product.id}
                              serialId={serial.id}
                              isSerializedProduct={true}
                              lastPrintInfo={serialStickerPrintData[serial.id]}
                            />
                          </TableCell>
                          <TableCell className="text-right pr-6">
                            <div className="flex items-center justify-end gap-1.5">
                              {serial.status === "in_stock" && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-primary hover:bg-accent"
                                    onClick={() => {
                                      setQuickMovementType("salida")
                                      setSelectedSerial(serial)
                                      setIsQuickMovementOpen(true)
                                    }}
                                  >
                                    <ArrowDown className="h-4 w-4 mr-1" />
                                    Asignar
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
                                    onClick={() => {
                                      setQuickMovementType("baja")
                                      setSelectedSerial(serial)
                                      setIsQuickMovementOpen(true)
                                    }}
                                  >
                                    <Trash2 className="h-4 w-4 mr-1" />
                                    Baja
                                  </Button>
                                </>
                              )}
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleGenerateQR("serial", serial)}>
                                <QrCode className="h-4 w-4" />
                                <span className="sr-only">Generar QR para serial</span>
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handlePrintSticker(serial)}>
                                <Printer className="h-4 w-4" />
                                <span className="sr-only">Imprimir etiqueta</span>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Movement History */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border">
          <CardTitle>Historial de Movimientos</CardTitle>
          <CardDescription className="tabular-nums">{movements.length} movimientos registrados</CardDescription>
        </CardHeader>
        <CardContent className="p-0 md:p-0">
          {movements.length === 0 ? (
            <div className="text-center py-12 px-6">
              <Package className="h-8 w-8 mx-auto mb-2 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">No hay movimientos registrados</p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="grid grid-cols-1 gap-3 p-4 md:hidden">
                {movements.map((movement) => {
                  const movementType = MOVEMENT_TYPES.find((t) => t.value === movement.movement_type)
                  const Icon = movementType?.icon || Package

                  let serialDisplay = "N/A"
                  if (product.is_serialized) {
                    if (movement.internal_product_serials?.serial_number) {
                      serialDisplay = movement.internal_product_serials.serial_number
                    } else if (movement.movement_type === "entrada" && movement.notes) {
                      if (movement.notes.includes("---SERIALES_GENERADOS---") || movement.notes.includes("Series generadas:")) {
                        serialDisplay = "Múltiples series generadas"
                      }
                    }
                  }

                  return (
                    <div key={movement.id} className="rounded-xl border border-border bg-card p-4 space-y-3">
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex items-center gap-2 text-sm font-medium tabular-nums">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          {formatInTimeZone(movement.movement_date, "America/Lima", "dd/MM/yyyy", { locale: es })}
                        </div>
                        <Badge variant="outline" className="flex items-center gap-1">
                          <Icon className={`h-3 w-3 ${movementType?.color}`} />
                          {movementType?.label}
                        </Badge>
                      </div>

                      <div className="flex justify-between items-center">
                        <div className="flex items-baseline gap-1.5 text-lg font-bold tabular-nums">
                          <span className={movementType?.color}>
                            {movement.movement_type === "salida" || movement.movement_type === "baja" ? "-" : "+"}
                            {movement.quantity}
                          </span>
                          <span className="text-muted-foreground text-xs font-normal">{product.unit_of_measure}</span>
                        </div>
                        <div className="text-sm font-mono font-semibold tabular-nums">S/ {movement.total_amount.toFixed(2)}</div>
                      </div>

                      {product.is_serialized && (
                        <div className="text-xs">
                          <span className="text-muted-foreground">Serie: </span>
                          <span className="font-mono text-foreground">{serialDisplay}</span>
                        </div>
                      )}

                      <div className="text-xs">
                        <span className="text-muted-foreground">Motivo: </span>
                        <span className="text-foreground">{movement.reason}</span>
                      </div>

                      <div className="pt-2 border-t border-border flex justify-between items-center">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <User className="h-3.5 w-3.5" />
                          <span>{movement.requested_by}</span>
                        </div>
                        <Button variant="ghost" size="icon" asChild className="h-8 w-8">
                          <Link href={`/warehouse/internal/movements/${movement.id}`} aria-label="Ver movimiento">
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Table View */}
              <div className="atlas-table overflow-x-auto overflow-y-visible hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">Fecha</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Cantidad</TableHead>
                      {product.is_serialized && <TableHead>N° Serie</TableHead>}
                      <TableHead>Valor</TableHead>
                      <TableHead>Motivo</TableHead>
                      <TableHead>Solicitante</TableHead>
                      <TableHead className="text-right pr-6">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((movement) => {
                      const movementType = MOVEMENT_TYPES.find((t) => t.value === movement.movement_type)
                      const Icon = movementType?.icon || Package

                      let serialDisplay = "N/A"
                      let fullSerialsList = ""
                      let serialsArray: string[] = []
                      let showTooltip = false

                      if (product.is_serialized) {
                        if (movement.internal_product_serials?.serial_number) {
                          serialDisplay = movement.internal_product_serials.serial_number
                        } else if (movement.movement_type === "entrada" && movement.notes) {
                          const newFormatMatch = movement.notes.match(
                            /---SERIALES_GENERADOS---\s*([\s\S]*?)\s*---FIN_SERIALES---/,
                          )
                          if (newFormatMatch) {
                            fullSerialsList = newFormatMatch[1].trim()
                            serialsArray = fullSerialsList
                              .split(fullSerialsList.includes(",") ? "," : "\n")
                              .map((s: string) => s.trim())
                              .filter(Boolean)
                          } else {
                            const oldFormatMatch = movement.notes.match(/Series generadas:\s*(.+)$/i)
                            if (oldFormatMatch) {
                              fullSerialsList = oldFormatMatch[1].trim()
                              serialsArray = fullSerialsList
                                .split(",")
                                .map((s: string) => s.trim())
                                .filter(Boolean)
                            }
                          }

                          if (serialsArray.length === 1) {
                            serialDisplay = serialsArray[0]
                          } else if (serialsArray.length > 1) {
                            serialDisplay = `${serialsArray[0]} y +${serialsArray.length - 1} más`
                            showTooltip = true
                          }
                        }
                      }
                      return (
                        <TableRow key={movement.id}>
                          <TableCell className="pl-6">
                            <div className="flex items-center gap-2">
                              <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
                              <div>
                                <div className="font-medium tabular-nums">
                                  {formatInTimeZone(movement.movement_date, "America/Lima", "dd/MM/yyyy", { locale: es })}
                                </div>
                                <div className="text-xs text-muted-foreground tabular-nums">
                                  {formatInTimeZone(movement.created_at, "America/Lima", "HH:mm", { locale: es })}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="flex items-center gap-1 w-fit">
                              <Icon className={`h-3 w-3 ${movementType?.color}`} />
                              {movementType?.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="tabular-nums">
                            <div className="flex items-center gap-1">
                              <span className={`font-semibold ${movementType?.color}`}>
                                {movement.movement_type === "salida" || movement.movement_type === "baja" ? "-" : "+"}
                                {movement.quantity}
                              </span>
                              <span className="text-muted-foreground text-xs">{product.unit_of_measure}</span>
                            </div>
                          </TableCell>
                          {product.is_serialized && (
                            <TableCell className="font-mono text-sm relative">
                              {serialDisplay === "N/A" ? (
                                <span className="text-muted-foreground">N/A</span>
                              ) : showTooltip ? (
                                <div className="group cursor-help inline-block">
                                  <span className="text-primary border-b border-dotted border-primary/50">
                                    {serialDisplay}
                                  </span>
                                  <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 px-3.5 py-3 bg-popover text-popover-foreground border border-border text-xs rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 group-hover:pointer-events-auto transition-all duration-200 z-50 shadow-lg">
                                    <div className="font-semibold mb-1.5 text-primary">
                                      Series generadas ({serialsArray.length}):
                                    </div>
                                    <div className="space-y-1 max-h-60 overflow-y-auto">
                                      {serialsArray.map((s, i) => (
                                        <div key={i} className="font-mono">
                                          {s}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <span>{serialDisplay}</span>
                              )}
                            </TableCell>
                          )}
                          <TableCell className="font-mono tabular-nums whitespace-nowrap">
                            S/ {movement.total_amount.toFixed(2)}
                          </TableCell>
                          <TableCell>
                            <div className="max-w-[200px] truncate" title={movement.reason}>
                              {movement.reason}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                              <span className="text-sm">{movement.requested_by}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right pr-6">
                            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                              <Link href={`/warehouse/internal/movements/${movement.id}`} aria-label="Ver movimiento">
                                <Eye className="h-4 w-4" />
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <QRDisplayDialog open={qrDialogOpen} onOpenChange={setQrDialogOpen} qrData={qrData} title={qrTitle} />

      <AlertDialog
        open={reprintConfirmDialog.open}
        onOpenChange={(open) => !open && setReprintConfirmDialog({ open: false, type: null })}
      >
        <AlertDialogPortal>
          <AlertDialogOverlay />
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5" />
                Sticker ya ha sido impreso
              </AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-2.5 pt-1 text-sm text-muted-foreground">
                  <p>Este sticker ya ha sido impreso anteriormente:</p>
                  {reprintConfirmDialog.lastPrintData && (
                    <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 text-sm text-foreground space-y-1">
                      <p className="font-semibold">Última impresión:</p>
                      <p className="text-muted-foreground">
                        {reprintConfirmDialog.lastPrintData.printed_at
                          ? formatInTimeZone(
                              reprintConfirmDialog.lastPrintData.printed_at,
                              "America/Lima",
                              "d 'de' MMMM 'de' yyyy 'a las' HH:mm",
                              { locale: es },
                            )
                          : "Fecha desconocida"}
                      </p>
                      <p className="text-muted-foreground">Por: {reprintConfirmDialog.lastPrintData.printed_by_name}</p>
                      <p className="text-muted-foreground">Copias: {reprintConfirmDialog.lastPrintData.quantity_printed}</p>
                    </div>
                  )}
                  <p className="font-medium text-foreground">¿Deseas imprimir nuevamente?</p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={handleReprintConfirm} className="bg-amber-600 hover:bg-amber-700 text-white">
                Imprimir de todos modos
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogPortal>
      </AlertDialog>
    </div>
  )
}
