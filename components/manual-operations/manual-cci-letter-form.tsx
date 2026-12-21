"use client"

import type React from "react"

import { useState } from "react"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Checkbox } from "@/components/ui/checkbox"
import { toast } from "sonner"
import { Loader2, Calendar } from "lucide-react"


interface ManualCCILetterFormProps {
  onSuccess?: () => void
}

export default function ManualCCILetterForm({ onSuccess }: ManualCCILetterFormProps) {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()

  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    clientName: "",
    clientRuc: "",
    clientAddress: "",
    orderType: "OCAM", // OCAM o OC
    orderNumber: "",
    showPhysicalOrder: false,
    showSIAF: false,
    documentDate: new Date().toISOString().split("T")[0], // Initialize with today's date
  })

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
  }

  const handleCheckboxChange = (name: string, checked: boolean) => {
    setFormData((prev) => ({
      ...prev,
      [name]: checked,
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (loading) return

    // Validaciones
    if (!formData.clientName.trim()) {
      toast.error("Por favor ingresa el nombre del cliente")
      return
    }

    if (!formData.clientRuc.trim()) {
      toast.error("Por favor ingresa el RUC del cliente")
      return
    }

    if (!formData.clientAddress.trim()) {
      toast.error("Por favor ingresa la dirección del cliente")
      return
    }

    if (!formData.orderNumber.trim()) {
      toast.error(`Por favor ingresa el número de ${formData.orderType}`)
      return
    }

    if (!selectedCompany) {
      toast.error("No se pudo obtener la información de la empresa")
      return
    }

    try {
      setLoading(true)
      toast.info("Generando carta CCI manual...")

      const [year, month, day] = formData.documentDate.split("-").map(Number)
      const selectedDate = new Date(year, month - 1, day)

      // Generar la carta CCI
      const { generateCCILetter } = await import("@/lib/cci-letter-generator")
      await generateCCILetter({
        companyName: selectedCompany.name,
        companyRuc: selectedCompany.ruc || "",
        companyCode: selectedCompany.code || "",
        letterNumber: `${String(Math.floor(Math.random() * 999) + 1).padStart(3, "0")}`,
        clientName: formData.clientName,
        clientRuc: formData.clientRuc,
        clientAddress: formData.clientAddress,
        ocam: formData.orderType === "OCAM" ? formData.orderNumber : null,
        oc: formData.orderType === "OC" ? formData.orderNumber : null,
        siaf: formData.showSIAF ? "N/A" : null,
        physical_order: formData.showPhysicalOrder ? "N/A" : null,
        createdBy: user?.full_name || "Usuario",
        customDate: selectedDate, // Pass the selected date to the generator
      })

      toast.success("Carta CCI generada exitosamente")
      onSuccess?.()

      // Limpiar formulario
      setFormData({
        clientName: "",
        clientRuc: "",
        clientAddress: "",
        orderType: "OCAM",
        orderNumber: "",
        showPhysicalOrder: false,
        showSIAF: false,
        documentDate: new Date().toISOString().split("T")[0],
      })
    } catch (error: any) {
      console.error("Error generating CCI letter:", error)
      toast.error("Error al generar la carta CCI: " + error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <ClarityFormSection
        variant="compact"
        title="Información del cliente"
        description="Ingresa los datos del cliente para la carta CCI."
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="clientName">Nombre del cliente *</Label>
            <Input
              id="clientName"
              name="clientName"
              placeholder="Ej: CORTE SUPERIOR DE JUSTICIA DE LA LIBERTAD"
              value={formData.clientName}
              onChange={handleInputChange}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="clientRuc">RUC del cliente *</Label>
              <Input
                id="clientRuc"
                name="clientRuc"
                placeholder="Ej: 20477550420"
                value={formData.clientRuc}
                onChange={handleInputChange}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="documentDate">Fecha del documento *</Label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="documentDate"
                  name="documentDate"
                  type="date"
                  value={formData.documentDate}
                  onChange={handleInputChange}
                  className="pl-10"
                  required
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="clientAddress">Dirección del cliente *</Label>
            <Input
              id="clientAddress"
              name="clientAddress"
              placeholder="Ej: JR. BOLÍVAR NRO. 547 CENTRO DE TRUJILLO LA LIBERTAD - TRUJILLO"
              value={formData.clientAddress}
              onChange={handleInputChange}
              required
            />
          </div>
        </div>
      </ClarityFormSection>

      <ClarityFormSection
        variant="compact"
        title="Tipo de orden"
        description="Selecciona el tipo de orden y proporciona su número."
      >
        <div className="space-y-4">
          <RadioGroup
            value={formData.orderType}
            onValueChange={(value) => setFormData((prev) => ({ ...prev, orderType: value }))}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            <label
              htmlFor="ocam"
              className="flex items-center space-x-2.5 rounded-xl border border-border bg-card p-3 cursor-pointer hover:border-foreground/30 transition-colors"
            >
              <RadioGroupItem value="OCAM" id="ocam" />
              <span className="text-sm font-medium text-foreground">OCAM (Acuerdo Marco)</span>
            </label>
            <label
              htmlFor="oc"
              className="flex items-center space-x-2.5 rounded-xl border border-border bg-card p-3 cursor-pointer hover:border-foreground/30 transition-colors"
            >
              <RadioGroupItem value="OC" id="oc" />
              <span className="text-sm font-medium text-foreground">OC (Orden de Compra)</span>
            </label>
          </RadioGroup>

          <div className="space-y-1.5">
            <Label htmlFor="orderNumber">Número de {formData.orderType} *</Label>
            <Input
              id="orderNumber"
              name="orderNumber"
              placeholder={`Ej: ${formData.orderType === "OCAM" ? "SRG-0284-2025" : "OC-001-2025"}`}
              value={formData.orderNumber}
              onChange={handleInputChange}
              required
            />
          </div>
        </div>
      </ClarityFormSection>

      <ClarityFormSection
        variant="compact"
        title="Campos opcionales"
        description="Si no seleccionas estos campos, no aparecerán en la carta. Al marcarlos, mostrarán N/A."
      >
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="showPhysicalOrder"
              checked={formData.showPhysicalOrder}
              onCheckedChange={(checked) => handleCheckboxChange("showPhysicalOrder", checked as boolean)}
            />
            <Label htmlFor="showPhysicalOrder" className="font-medium cursor-pointer">
              Mostrar &quot;Orden Física&quot;
            </Label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="showSIAF"
              checked={formData.showSIAF}
              onCheckedChange={(checked) => handleCheckboxChange("showSIAF", checked as boolean)}
            />
            <Label htmlFor="showSIAF" className="font-medium cursor-pointer">
              Mostrar &quot;SIAF&quot;
            </Label>
          </div>
        </div>
      </ClarityFormSection>

      <ClarityFormFooter>
        <Button type="button" variant="outline" disabled={loading}>
          Cancelar
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Generando...
            </>
          ) : (
            "Generar carta CCI"
          )}
        </Button>
      </ClarityFormFooter>
    </form>
  )
}
