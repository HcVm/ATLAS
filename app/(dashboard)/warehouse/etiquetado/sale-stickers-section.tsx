"use client"

import { useState, useEffect, useRef } from "react"
import { supabase } from "@/lib/supabase"
import { SaleStickerGenerator, type SaleStickerData } from "@/components/warehouse/sale-sticker-generator"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"

interface SaleWithItems {
  id: string
  sale_number: string | null
  ocam: string | null
  entity_name: string
  company_id: string
  created_at: string | null
  sale_status: string | null
}

interface SaleWithProductCodes extends SaleWithItems {
  productCodes: string[]
}

export function SaleStickersSection() {
  const [sales, setSales] = useState<SaleWithProductCodes[]>([])
  const [selectedSaleId, setSelectedSaleId] = useState<string>("")
  const pending = useRef<AbortController | null>(null)
  const [stickers, setStickers] = useState<SaleStickerData[]>([])
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    loadSales()
    return () => pending.current?.abort()
  }, [])

  const loadSales = async () => {
    try {
      setLoading(true)
      const { data: salesData, error: salesError } = await supabase
        .from("sales")
        .select(`
          id, 
          sale_number,
          ocam,
          entity_name, 
          company_id, 
          created_at, 
          sale_status,
          deliveries(delivery_status),
          sale_items(product_code)
        `)
        .order("created_at", { ascending: false })
        .limit(50)

      if (salesError) throw salesError

      const filteredSales = (salesData || []).filter((sale: any) => {
        const delivery = sale.deliveries?.[0]
        if (!delivery) return true
        return delivery.delivery_status !== "shipped" && delivery.delivery_status !== "delivered"
      })

      setSales(filteredSales.map(({ sale_items, ...sale }) => ({
        ...sale,
        productCodes: sale_items.flatMap(item => item.product_code ? [item.product_code] : []),
      })))
    } catch (error) {
      console.error("[v0] Error loading sales:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleSaleSelect = async (saleId: string) => {
    setSelectedSaleId(saleId)
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setStickers([])
    try {
      setGenerating(true)
      const sale = sales.find(s => s.id === saleId)
      if (!sale) return
      const [products, company] = await Promise.all([
        supabase.from("sale_items").select(`
          product_code, product_name,
          products!sale_items_product_id_fkey(
            image_url,total_height,total_width,depth,brands(name),
            product_lots!product_lots_product_id_fkey(lot_number,ingress_date)
          )`)
          .eq("sale_id", saleId)
          .order("created_at", { referencedTable: "products.product_lots", ascending: false })
          .limit(1, { referencedTable: "products.product_lots" })
          .abortSignal(controller.signal),
        supabase.from("companies").select("id,name,ruc,address")
          .eq("id", sale.company_id).abortSignal(controller.signal).single(),
      ])
      if (controller.signal.aborted) return
      if (products.error || company.error) throw products.error ?? company.error
      const companyData = company.data
      const stickersData: SaleStickerData[] = []
      for (const item of products.data) {
        const product = item.products
        const lot = product?.product_lots?.[0]
        const lotNumber = lot?.lot_number || "N/A"
        const ingressDate = new Date(lot?.ingress_date || new Date())
        const months = [
          "Enero",
          "Febrero",
          "Marzo",
          "Abril",
          "Mayo",
          "Junio",
          "Julio",
          "Agosto",
          "Septiembre",
          "Octubre",
          "Noviembre",
          "Diciembre",
        ]
        const formattedDate = `${ingressDate.getDate().toString().padStart(2, "0")} de ${months[ingressDate.getMonth()]} de ${ingressDate.getFullYear()}`

        stickersData.push({
          clientName: sale?.entity_name || "N/A",
          productCode: item.product_code,
          productName: item.product_name,
          productImage: product?.image_url ?? undefined,
          totalHeight: product?.total_height ?? undefined,
          totalWidth: product?.total_width ?? undefined,
          depth: product?.depth ?? undefined,
          brandName: product?.brands?.name || "Unknown",
          lotNumber: lotNumber,
          fabricationDate: formattedDate,
          companyName: companyData?.name || "N/A",
          companyRuc: companyData?.ruc || "N/A",
          companyAddress: companyData?.address || "N/A",
        })
      }

      setStickers(stickersData)
    } catch (error) {
      console.error("[v0] Error generating stickers:", error)
    } finally {
      if (!controller.signal.aborted) setGenerating(false)
    }
  }

  const downloadAllStickers = async () => {
    try {
      const container = document.getElementById("stickers-preview")
      if (!container) return

      const link = document.createElement("a")
      link.href = container.innerHTML
      link.download = `stickers-${selectedSaleId}.html`
      link.click()
    } catch (error) {
      console.error("[v0] Error downloading stickers:", error)
    }
  }

  const printStickers = () => {
    const printWindow = window.open("", "", "height=600,width=800")
    if (printWindow) {
      const container = document.getElementById("stickers-preview")
      if (container) {
        printWindow.document.write(container.innerHTML)
        printWindow.document.close()
        printWindow.print()
      }
    }
  }

  return (
    <div className="w-full space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Generar Stickers de Venta</CardTitle>
          <CardDescription>
            Selecciona una venta para generar automáticamente los stickers de todos sus productos
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-4 items-center flex-wrap">
            <Select value={selectedSaleId} onValueChange={handleSaleSelect}>
              <SelectTrigger className="w-full max-w-md">
                <SelectValue placeholder="Selecciona una venta..." />
              </SelectTrigger>
              <SelectContent>
                {sales.map((sale) => (
                  <SelectItem key={sale.id} value={sale.id}>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">Venta #{sale.sale_number}</span>
                        {sale.ocam && (
                          <Badge variant="outline" className="text-xs bg-orange-50 border-orange-200 text-orange-700">
                            OCAM: {sale.ocam}
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs text-gray-600">{sale.entity_name}</span>
                      <span className="text-xs text-gray-500">Productos: {sale.productCodes.join(", ")}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {loading && <Loader2 className="h-5 w-5 animate-spin" />}
          </div>

          {generating && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Generando stickers...
            </div>
          )}
        </CardContent>
      </Card>

      {stickers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Stickers Generados ({stickers.length})</CardTitle>
            <div className="flex gap-2 mt-4">
              <Button onClick={printStickers} variant="outline">
                Imprimir
              </Button>
              <Button onClick={downloadAllStickers} variant="outline">
                Descargar
              </Button>
            </div>
          </CardHeader>
          <CardContent className="overflow-y-auto max-h-[600px]">
            <div id="stickers-preview" className="flex flex-wrap gap-4">
              {stickers.map((sticker, index) => (
                <div key={index} className="border-2 border-dashed border-gray-300 p-2 flex-shrink-0">
                  <SaleStickerGenerator data={sticker} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
