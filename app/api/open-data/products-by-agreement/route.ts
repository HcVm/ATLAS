import { type NextRequest, NextResponse } from "next/server"
import { createAuthenticatedServerClient } from "@/lib/supabase-server"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const period = searchParams.get("period") || "6months"

    const supabase = await createAuthenticatedServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 })

    const now = new Date()
    let startDate: Date

    switch (period) {
      case "3months":
        startDate = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate())
        break
      case "1year":
        startDate = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate())
        break
      default: // 6months
        startDate = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate())
    }

    const startDateStr = startDate.toISOString().split("T")[0]

    const { data: rawData, error } = await supabase
      .from("open_data_entries")
      .select(`
        acuerdo_marco,
        descripcion_ficha_producto,
        cantidad_entrega,
        precio_unitario,
        monto_total_entrega,
        orden_electronica,
        ruc_proveedor
      `)
      .gte("fecha_publicacion", startDateStr)
      .not("acuerdo_marco", "is", null)
      .not("descripcion_ficha_producto", "is", null)
      .not("cantidad_entrega", "is", null)
      .gt("cantidad_entrega", 0)

    if (error) {
      console.error("Error fetching products by agreement:", error)
      return NextResponse.json({ success: false, error: "Error consultando datos" }, { status: 500 })
    }

    const productMap = new Map<
      string,
      {
        agreement: string
        totalUnits: number
        avgPrice: number
        totalAmount: number
        orders: number
        suppliers: Set<string>
        priceHistory: number[]
      }
    >()

    rawData?.forEach((item) => {
      const agreement = item.acuerdo_marco?.trim() || "Sin Acuerdo"
      const product = item.descripcion_ficha_producto?.trim() || "Sin Descripción"
      const units = Number.parseFloat(item.cantidad_entrega?.toString() || "0") || 0
      const unitPrice = Number.parseFloat(item.precio_unitario?.toString() || "0") || 0
      const totalAmount = Number.parseFloat(item.monto_total_entrega?.toString() || "0") || 0
      const supplier = item.ruc_proveedor?.toString() || ""

      const key = `${agreement}|${product}`

      if (!productMap.has(key)) {
        productMap.set(key, {
          agreement,
          totalUnits: 0,
          avgPrice: 0,
          totalAmount: 0,
          orders: 0,
          suppliers: new Set(),
          priceHistory: [],
        })
      }

      const productData = productMap.get(key)!
      productData.totalUnits += units
      productData.totalAmount += totalAmount
      productData.orders += 1
      if (supplier) productData.suppliers.add(supplier)
      if (unitPrice > 0) {
        productData.priceHistory.push(unitPrice)
      }
    })

    const result = Array.from(productMap.entries())
      .map(([key, data]) => {
        const [agreement, product] = key.split("|")
        const avgPrice =
          data.priceHistory.length > 0
            ? data.priceHistory.reduce((sum, price) => sum + price, 0) / data.priceHistory.length
            : data.totalAmount / data.totalUnits

        return {
          product,
          agreement,
          totalUnits: Math.round(data.totalUnits),
          avgPrice: Math.round(avgPrice * 100) / 100,
          totalAmount: Math.round(data.totalAmount),
          orders: data.orders,
          suppliers: data.suppliers.size,
          priceRange:
            data.priceHistory.length > 1
              ? {
                  min: Math.min(...data.priceHistory),
                  max: Math.max(...data.priceHistory),
                }
              : null,
        }
      })
      .sort((a, b) => b.totalUnits - a.totalUnits) // Ordenar por unidades vendidas
      .slice(0, 20) // Top 20 productos más vendidos

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error("Error in products-by-agreement API:", error)
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 })
  }
}
