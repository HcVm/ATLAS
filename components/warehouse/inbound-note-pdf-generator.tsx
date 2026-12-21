"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { FileText, Loader2 } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { movementAmount } from "@/lib/movement-amount"
import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

interface InboundNotePDFGeneratorProps {
  movement: {
    id: string
    attachments: { attachment_type: string; file_name: string }[]
    movement_type: string
    exit_price: number | null
    movement_date: string
    products?: {
      name: string
      code: string
      unit_of_measure: string
      description?: string
    } | null
    quantity: number
    entry_price: number | null
    total_amount: number | null
    supplier: string | null
    purchase_order_number: string | null
    notes: string | null
    profiles?: {
      full_name: string
    } | null
  }
  companyCode: string
  companyName: string
  companyLogo?: string
}

export default function InboundNotePDFGenerator({
  movement,
  companyCode,
  companyName,
  companyLogo,
}: InboundNotePDFGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false)
  const { toast } = useToast()

  const handleGeneratePDF = async () => {
    try {
      setIsGenerating(true)

      const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString("es-PE", {
          timeZone: dateString.length === 10 ? "UTC" : undefined,
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      }

      const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat("es-PE", {
          style: "currency",
          currency: "PEN",
        }).format(amount)
      }

      const pdf = new jsPDF({ compress: true })
      const amount = movementAmount(movement)
      const tax = amount == null ? null : Math.round(amount * 18) / 100
      const money = (value: number | null) => value == null ? "Sin importe" : formatCurrency(value)
      const invoice = movement.attachments?.find(file => file.attachment_type === "factura")
      let left = 14
      if (companyLogo) {
        try {
          const logo = new Image()
          logo.crossOrigin = "anonymous"
          logo.src = companyLogo
          await logo.decode()
          const ratio = 17 / Math.max(logo.naturalWidth, logo.naturalHeight)
          pdf.addImage(logo, 14, 12, logo.naturalWidth * ratio, logo.naturalHeight * ratio)
          left = 36
        } catch {
          // El nombre de la empresa identifica la nota aun sin logotipo.
        }
      }
      pdf.setFont("helvetica", "bold").setFontSize(14).setTextColor(26, 41, 63)
      const name = pdf.splitTextToSize(companyName || companyCode, 124 - left)
      pdf.text(name, left, 19)
      pdf.text("NOTA DE INGRESO", 196, 19, { align: "right" })
      pdf.setFontSize(10).text(movement.id.slice(0, 8).toUpperCase(), 196, 26, { align: "right" })

      const margin = { top: 18, bottom: 22 }
      const nextY = () => (pdf as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7
      autoTable(pdf, {
        margin, startY: Math.max(36, 24 + name.length * 6),
        theme: "striped",
        columnStyles: { 0: { cellWidth: 52, fontStyle: "bold" } },
        body: [
          ["Fecha de ingreso", formatDate(movement.movement_date)],
          ["Proveedor", movement.supplier || "No especificado"],
          ["Orden de compra", movement.purchase_order_number || "Sin orden"],
          ["Factura", invoice?.file_name || "Sin adjuntar"],
          ["Registrado por", movement.profiles?.full_name || "Usuario del sistema"],
        ],
      })
      autoTable(pdf, {
        margin, startY: nextY(), theme: "grid",
        headStyles: { fillColor: [26, 41, 63] },
        styles: { fontSize: 9, cellPadding: 3 },
        head: [["Código", "Producto", "Cantidad", "P. unitario", "Subtotal"]],
        columnStyles: {
          0: { cellWidth: 32 }, 2: { cellWidth: 26, halign: "right" },
          3: { cellWidth: 30, halign: "right" }, 4: { cellWidth: 32, halign: "right" },
        },
        body: [[
          movement.products?.code || "N/A",
          [movement.products?.name, movement.products?.description].filter(Boolean).join("\n") || "Producto no disponible",
          movement.quantity + " " + (movement.products?.unit_of_measure || "unidades"),
          money(movement.entry_price), money(amount),
        ]],
      })
      autoTable(pdf, {
        margin, startY: nextY(), theme: "plain", pageBreak: "avoid",
        columnStyles: { 0: { halign: "right" }, 1: { halign: "right", cellWidth: 40 } },
        body: [
          ["Subtotal", money(amount)],
          ["IGV (18%)", money(tax)],
          ["TOTAL", money(amount == null || tax == null ? null : amount + tax)],
        ],
      })
      if (movement.notes) autoTable(pdf, {
        margin, startY: nextY(), head: [["Notas"]], body: [[movement.notes]],
        headStyles: { fillColor: [26, 41, 63] },
      })
      const pages = pdf.getNumberOfPages()
      for (let page = 1; page <= pages; page++) {
        pdf.setPage(page)
        pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(80)
        pdf.text("ATLAS   /   " + formatDate(new Date().toISOString()), 14, 286)
        pdf.text(page + " / " + pages, 196, 286, { align: "right" })
      }
      pdf.save(`Nota_Ingreso_${movement.id.substring(0, 8)}_${new Date().toISOString().split("T")[0]}.pdf`)

      toast({
        title: "PDF generado",
        description: "La nota de ingreso se descargó correctamente.",
      })
    } catch (error) {
      console.error("Error generating PDF:", error)
      toast({
        title: "Error",
        description: "No se pudo generar el PDF. Intente nuevamente.",
        variant: "destructive",
      })
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <Button
      onClick={handleGeneratePDF}
      disabled={isGenerating}
      variant="outline"
      size="sm"
      className="gap-2 bg-transparent"
      title="Descargar nota de ingreso en PDF"
    >
      {isGenerating ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Generando...
        </>
      ) : (
        <>
          <FileText className="h-4 w-4" />
          Nota PDF
        </>
      )}
    </Button>
  )
}
