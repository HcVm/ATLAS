"use client"

import type React from "react"

import { useState, useRef, useEffect } from "react" // Added useEffect
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Upload, FileText, Check, X, Clock, AlertTriangle, Download, Eye, User, Calendar, DollarSign } from 'lucide-react'
import { useAuth } from "@/lib/auth-context"

import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { createNotification } from "@/lib/notifications"

type Voucher = NonNullable<PaymentVoucherDialogProps["sale"]["payment_vouchers"]>[number]
interface PaymentVoucherDialogProps {
  companyId: string
  readOnly: boolean
  sale: {
    id: string
    sale_number?: string
    entity_name: string
    total_sale: number
    sale_date: string
    payment_vouchers?: Array<{
      id: string
      status: "pending" | "confirmed" | "rejected"
      admin_confirmed: boolean
      accounting_confirmed: boolean
      file_name: string
      file_url?: string
      uploaded_at: string
      uploaded_by: string
      notes?: string // Changed to 'notes'
      profiles?: {
        full_name: string
      }
    }>
  }
  open: boolean
  onOpenChange: (open: boolean) => void
  onVoucherUploaded: (saleId: string, voucher: Voucher) => void
}

export default function PaymentVoucherDialog({
  sale,
  companyId,
  readOnly,
  open,
  onOpenChange,
  onVoucherUploaded,
}: PaymentVoucherDialogProps) {
  const { user } = useAuth()

  const [uploading, setUploading] = useState(false)
  const [confirmingAdmin, setConfirmingAdmin] = useState(false)
  const [confirmingAccounting, setConfirmingAccounting] = useState(false)
  const [adminNotesInput, setAdminNotesInput] = useState("") // Renamed for clarity
  const [accountingNotesInput, setAccountingNotesInput] = useState("") // Renamed for clarity
  const fileInputRef = useRef<HTMLInputElement>(null)

  const currentVoucher = sale.payment_vouchers?.[0]
  const canUpload = !readOnly && (user?.departments?.name === "Ventas" || user?.role === "admin")
  const canConfirmAdmin = !readOnly && (user?.departments?.name === "Administración" || user?.role === "admin")
  const canConfirmAccounting = !readOnly && (user?.departments?.name === "Contabilidad" || user?.role === "admin")

  useEffect(() => {
    if (currentVoucher?.notes) {
      try {
        const parsedNotes = JSON.parse(currentVoucher.notes);
        setAdminNotesInput(parsedNotes.admin_note || "");
        setAccountingNotesInput(parsedNotes.accounting_note || "");
      } catch (e) {
        console.error("Error parsing notes JSON from DB:", e);
        // Fallback if notes is not valid JSON (e.g., old plain text notes)
        // In this case, we'll put the raw note into adminNotesInput and clear accountingNotesInput.
        setAdminNotesInput(currentVoucher.notes || "");
        setAccountingNotesInput("");
      }
    } else {
      setAdminNotesInput("");
      setAccountingNotesInput("");
    }
  }, [currentVoucher]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !user || !canUpload || uploading || !companyId) return

    // Validate file type
    const allowedTypes = ["image/jpeg", "image/png", "application/pdf"]
    if (!allowedTypes.includes(file.type)) {
      toast.error("Solo se permiten archivos JPG, PNG o PDF")
      return
    }

    // Validate file size (10MB max)
    if (file.size > 10 * 1024 * 1024) {
      toast.error("El archivo no puede ser mayor a 10MB")
      return
    }

    setUploading(true)

    try {
      // Upload file to Supabase Storage
      const fileExt = file.name.split(".").pop()
      const fileName = `${sale.id}_${Date.now()}.${fileExt}`
      const filePath = `payment-vouchers/${fileName}`

      const { error: uploadError } = await supabase.storage.from("payment-vouchers").upload(filePath, file)

      if (uploadError) throw uploadError

      // Get public URL
      const {
        data: { publicUrl },
      } = supabase.storage.from("payment-vouchers").getPublicUrl(filePath)

      // Save voucher record to database
      const { data: voucherData, error: dbError } = await supabase
        .from("payment_vouchers")
        .insert({
          sale_id: sale.id,
          file_name: file.name,
          file_url: publicUrl,
          uploaded_by: user.id,
          status: "pending",
          admin_confirmed: false,
          accounting_confirmed: false,
          company_id: companyId,
          uploaded_at: new Date().toISOString(),
          file_size: file.size, // Added file_size based on schema
        })
        .select()
        .single()

      if (dbError) throw dbError
      onVoucherUploaded(sale.id, {
        id: voucherData.id, status: "pending", file_name: file.name, file_url: publicUrl,
        uploaded_by: user.id, uploaded_at: voucherData.uploaded_at ?? new Date().toISOString(),
        admin_confirmed: false, accounting_confirmed: false, profiles: { full_name: user.full_name },
      })
      toast.success("Comprobante de pago subido exitosamente")
      await sendVoucherNotifications(voucherData.id)
    } catch (error: any) {
      console.error("Error uploading voucher:", error)
      toast.error("Error al subir el comprobante: " + error.message)
    } finally {
      setUploading(false)
    }
  }

  const sendVoucherNotifications = async (voucherId: string) => {
    try {
      const { data, error } = await supabase.from("profiles")
        .select("id,departments!profiles_department_id_fkey!inner(name,company_id)")
        .eq("company_id", companyId).eq("departments.company_id", companyId)
        .in("departments.name", ["Administración", "Contabilidad"])
      if (error) throw error
      const message = `Se ha subido un comprobante de pago para la venta de ${sale.entity_name} por S/ ${sale.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}. Requiere confirmación.`
      let failed = 0
      for (let i = 0; i < data.length; i += 5) {
        const results = await Promise.all(data.slice(i, i + 5).map(target => createNotification({
          userId: target.id, title: "🧾 Nuevo Comprobante de Pago", message,
          type: "payment_voucher_uploaded", relatedId: voucherId, companyId,
        })))
        failed += results.filter(result => !result.success).length
      }
      if (failed) toast.warning("No se pudieron enviar todos los avisos del comprobante.")
    } catch {
      toast.warning("Comprobante guardado. No se pudo consultar a los destinatarios.")
    }
  }

  const handleConfirmation = async (area: "admin" | "accounting", confirmed: boolean) => {
    const admin = area === "admin"
    if (!user || !currentVoucher || confirmingAdmin || confirmingAccounting ||
        !(admin ? canConfirmAdmin : canConfirmAccounting)) return
    const setBusy = admin ? setConfirmingAdmin : setConfirmingAccounting
    setBusy(true)
    try {
      let previous = {}
      if (currentVoucher.notes) {
        try { previous = JSON.parse(currentVoucher.notes) }
        catch { previous = { general_note: currentVoucher.notes } }
      }
      const notes = JSON.stringify({
        ...previous, [admin ? "admin_note" : "accounting_note"]: (admin ? adminNotesInput : accountingNotesInput) || null,
      })
      const other = admin ? currentVoucher.accounting_confirmed : currentVoucher.admin_confirmed
      const status = !confirmed ? "rejected" : other ? "confirmed" : "pending"
      const date = new Date().toISOString()
      const fields = admin
        ? { admin_confirmed: confirmed, admin_confirmed_by: user.id, admin_confirmed_at: date }
        : { accounting_confirmed: confirmed, accounting_confirmed_by: user.id, accounting_confirmed_at: date }
      // Evitar sobrescribir la decisión de otra sesión con una copia antigua.
      const { data, error } = await supabase.from("payment_vouchers")
        .update({ ...fields, status, notes }).eq("id", currentVoucher.id)
        .eq("sale_id", sale.id).eq("status", currentVoucher.status)
        .eq("admin_confirmed", currentVoucher.admin_confirmed)
        .eq("accounting_confirmed", currentVoucher.accounting_confirmed)
        .select("id,status,notes,admin_confirmed,accounting_confirmed").maybeSingle()
      if (error) throw error
      if (!data) {
        const fresh = await supabase.from("payment_vouchers")
          .select("id,status,notes,admin_confirmed,accounting_confirmed").eq("id", currentVoucher.id).single()
        if (fresh.data) onVoucherUploaded(sale.id, { ...currentVoucher, ...fresh.data } as Voucher)
        toast.error("No se guardó la decisión. Revisa el estado actual del comprobante.")
        return
      }
      onVoucherUploaded(sale.id, { ...currentVoucher, ...data } as Voucher)
      toast.success(`Comprobante ${confirmed ? "confirmado" : "rechazado"} por ${admin ? "Administración" : "Contabilidad"}`)
    } catch {
      toast.error("No se pudo actualizar la confirmación del comprobante.")
    } finally {
      setBusy(false)
    }
  }

  const handleDownloadVoucher = () => {
    if (currentVoucher?.file_url) {
      window.open(currentVoucher.file_url, "_blank")
    }
  }

  const getStatusBadge = () => {
    if (!currentVoucher) {
      return (
        <Badge variant="outline" className="text-gray-500">
          <FileText className="h-3 w-3 mr-1" />
          Sin comprobante
        </Badge>
      )
    }

    switch (currentVoucher.status) {
      case "confirmed":
        return (
          <Badge variant="default" className="text-green-600 bg-green-50 border-green-200">
            <Check className="h-3 w-3 mr-1" />
            Confirmado
          </Badge>
        )
      case "rejected":
        return (
          <Badge variant="destructive">
            <X className="h-3 w-3 mr-1" />
            Rechazado
          </Badge>
        )
      default:
        const confirmations = []
        if (currentVoucher.admin_confirmed) confirmations.push("Admin")
        if (currentVoucher.accounting_confirmed) confirmations.push("Contab")

        if (confirmations.length > 0) {
          return (
            <Badge variant="outline" className="text-yellow-600 border-yellow-600">
              <Clock className="h-3 w-3 mr-1" />
              Parcial ({confirmations.join(", ")})
            </Badge>
          )
        }

        return (
          <Badge variant="outline" className="text-yellow-600 border-yellow-600">
            <Clock className="h-3 w-3 mr-1" />
            Pendiente
          </Badge>
        )
    }
  }

  const getFormattedUploadDate = (dateString: string | undefined) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) {
        return "Fecha inválida";
      }
      return format(date, "dd/MM/yyyy HH:mm", { locale: es });
    } catch (e) {
      console.error("Error formatting date:", e);
      return "Fecha inválida";
    }
  };

  // Helper to safely parse notes and get specific note
  const getParsedNote = (noteType: "admin_note" | "accounting_note") => {
    if (!currentVoucher?.notes) return null;
    try {
      const parsed = JSON.parse(currentVoucher.notes);
      return parsed[noteType] || null;
    } catch (e) {
      // If notes is not JSON, and it's the only note, return it as a general note
      // This handles cases where notes might have been stored as plain text previously.
      if (noteType === "admin_note" && !currentVoucher.accounting_confirmed) {
        return currentVoucher.notes;
      }
      return null;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Comprobante de Pago
          </DialogTitle>
          <DialogDescription>
            Gestiona el comprobante de pago para la venta #{sale.sale_number || sale.id.slice(0, 8)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Sale Information */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Información de la Venta
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <Label className="text-xs font-medium text-muted-foreground uppercase">Cliente</Label>
                  <p className="font-medium">{sale.entity_name}</p>
                </div>
                <div>
                  <Label className="text-xs font-medium text-muted-foreground uppercase">Monto Total</Label>
                  <p className="font-bold text-lg">
                    S/ {sale.total_sale.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <Label className="text-xs font-medium text-muted-foreground uppercase">Fecha de Venta</Label>
                  <p>{format(new Date(sale.sale_date), "dd/MM/yyyy", { locale: es })}</p>
                </div>
                <div>
                  <Label className="text-xs font-medium text-muted-foreground uppercase">Estado</Label>
                  {getStatusBadge()}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Upload Section */}
          {!currentVoucher && canUpload && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Subir Comprobante</CardTitle>
                <CardDescription>Sube el comprobante de pago en formato JPG, PNG o PDF (máximo 10MB)</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6 text-center">
                  <Upload className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-sm text-muted-foreground mb-4">
                    Arrastra y suelta tu archivo aquí, o haz clic para seleccionar
                  </p>
                  <Button onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                    {uploading ? "Subiendo..." : "Seleccionar Archivo"}
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Current Voucher */}
          {currentVoucher && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Comprobante Actual
                  </span>
                  {getStatusBadge()}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-xs font-medium text-muted-foreground uppercase">Archivo</Label>
                    <p className="font-medium">{currentVoucher.file_name}</p>
                  </div>
                  <div>
                    <Label className="text-xs font-medium text-muted-foreground uppercase">Subido por</Label>
                    <p className="flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {currentVoucher.profiles?.full_name || "Usuario"}
                    </p>
                  </div>
                  <div>
                    <Label className="text-xs font-medium text-muted-foreground uppercase">Fecha de subida</Label>
                    <p className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {getFormattedUploadDate(currentVoucher.uploaded_at)}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button variant="outline" onClick={handleDownloadVoucher}>
                    <Download className="h-4 w-4 mr-2" />
                    Descargar
                  </Button>
                  <Button variant="outline" onClick={handleDownloadVoucher}>
                    <Eye className="h-4 w-4 mr-2" />
                    Ver
                  </Button>
                </div>

                <Separator />

                {/* Confirmation Status */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Estado de Administración</Label>
                    <div className="flex items-center gap-2">
                      {currentVoucher.admin_confirmed ? (
                        <Badge variant="default" className="text-green-600 bg-green-50">
                          <Check className="h-3 w-3 mr-1" />
                          Confirmado
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-yellow-600">
                          <Clock className="h-3 w-3 mr-1" />
                          Pendiente
                        </Badge>
                      )}
                    </div>
                    {getParsedNote("admin_note") && (
                      <p className="text-sm text-muted-foreground bg-muted p-2 rounded">{getParsedNote("admin_note")}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Estado de Contabilidad</Label>
                    <div className="flex items-center gap-2">
                      {currentVoucher.accounting_confirmed ? (
                        <Badge variant="default" className="text-green-600 bg-green-50">
                          <Check className="h-3 w-3 mr-1" />
                          Confirmado
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-yellow-600">
                          <Clock className="h-3 w-3 mr-1" />
                          Pendiente
                        </Badge>
                      )}
                    </div>
                    {getParsedNote("accounting_note") && (
                      <p className="text-sm text-muted-foreground bg-muted p-2 rounded">{getParsedNote("accounting_note")}</p>
                    )}
                  </div>
                </div>

                {/* Admin Confirmation */}
                {canConfirmAdmin && !currentVoucher.admin_confirmed && currentVoucher.status !== "rejected" && (
                  <Card className="border-blue-200 bg-blue-50/50">
                    <CardHeader>
                      <CardTitle className="text-base text-blue-800">Confirmación de Administración</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div>
                        <Label htmlFor="admin-notes">Notas (opcional)</Label>
                        <Textarea
                          id="admin-notes"
                          placeholder="Agregar comentarios sobre el comprobante..."
                          value={adminNotesInput}
                          onChange={(e) => setAdminNotesInput(e.target.value)}
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          onClick={() => handleConfirmation("admin", true)}
                          disabled={confirmingAdmin || confirmingAccounting}
                          className="bg-green-600 hover:bg-green-700"
                        >
                          <Check className="h-4 w-4 mr-2" />
                          {confirmingAdmin ? "Confirmando..." : "Confirmar"}
                        </Button>
                        <Button
                          variant="destructive"
                          onClick={() => handleConfirmation("admin", false)}
                          disabled={confirmingAdmin || confirmingAccounting}
                        >
                          <X className="h-4 w-4 mr-2" />
                          Rechazar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Accounting Confirmation */}
                {canConfirmAccounting &&
                  !currentVoucher.accounting_confirmed &&
                  currentVoucher.status !== "rejected" && (
                    <Card className="border-purple-200 bg-purple-50/50">
                      <CardHeader>
                        <CardTitle className="text-base text-purple-800">Confirmación de Contabilidad</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div>
                          <Label htmlFor="accounting-notes">Notas (opcional)</Label>
                          <Textarea
                            id="accounting-notes"
                            placeholder="Agregar comentarios sobre el comprobante..."
                            value={accountingNotesInput}
                            onChange={(e) => setAccountingNotesInput(e.target.value)}
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            onClick={() => handleConfirmation("accounting", true)}
                            disabled={confirmingAdmin || confirmingAccounting}
                            className="bg-green-600 hover:bg-green-700"
                          >
                            <Check className="h-4 w-4 mr-2" />
                            {confirmingAccounting ? "Confirmando..." : "Confirmar"}
                          </Button>
                          <Button
                            variant="destructive"
                            onClick={() => handleConfirmation("accounting", false)}
                            disabled={confirmingAdmin || confirmingAccounting}
                          >
                            <X className="h-4 w-4 mr-2" />
                            Rechazar
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                {/* Rejection Notice */}
                {currentVoucher.status === "rejected" && (
                  <Card className="border-red-200 bg-red-50/50">
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-2 text-red-800">
                        <AlertTriangle className="h-4 w-4" />
                        <span className="font-medium">Comprobante Rechazado</span>
                      </div>
                      <p className="text-sm text-red-700 mt-2">
                        Este comprobante ha sido rechazado. Contacta con el departamento correspondiente para más
                        información.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
