"use client"

import { useEffect, useState } from "react"
import {
  Building2,
  CreditCard,
  FileSignature,
  Loader2,
  Plus,
  Save,
  Tag,
  Upload,
  X,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import { useCompany } from "@/lib/company-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  PERU_BANKS,
  PERU_FISCAL_CITIES,
  getBrandBadgeClass,
  normalizeCompanyCode,
  parseBrandList,
  parseEmailList,
  resolveDocumentPrefix,
  validatePeruvianCci,
  validatePeruvianRuc,
  validateSunatRucChecksum,
} from "@/lib/company-config"
import {
  fetchCompanyOperationalProfile,
  saveCompanyOperationalProfile,
} from "@/lib/company-config-reads"

interface CompanyFormState {
  name: string
  code: string
  ruc: string
  address: string
  description: string
  color: string
  logo_url: string | null
  default_depreciation_method: "monthly" | "daily"
  fiscal_city: string
  phone: string
  mobile: string
  contact_emails_text: string
  whatsapp_url: string
  bank_name: string
  bank_account_type: "CORRIENTE" | "AHORROS"
  bank_account_number: string
  bank_cci: string
  detraction_account: string
  legal_representative: string
  legal_representative_dni: string
  legal_representative_role: string
  signature_url: string | null
  quotation_prefix: string
  sale_prefix: string
  warranty_prefix: string
  presentation_prefix: string
  business_sector: string
  presentation_summary: string
  monitored_brands: string[]
}

const EMPTY_FORM: CompanyFormState = {
  name: "",
  code: "",
  ruc: "",
  address: "",
  description: "",
  color: "#1348C7",
  logo_url: null,
  default_depreciation_method: "monthly",
  fiscal_city: "Lima",
  phone: "",
  mobile: "",
  contact_emails_text: "",
  whatsapp_url: "",
  bank_name: "BCP",
  bank_account_type: "CORRIENTE",
  bank_account_number: "",
  bank_cci: "",
  detraction_account: "",
  legal_representative: "",
  legal_representative_dni: "",
  legal_representative_role: "Gerente General",
  signature_url: null,
  quotation_prefix: "",
  sale_prefix: "",
  warranty_prefix: "",
  presentation_prefix: "",
  business_sector: "",
  presentation_summary: "",
  monitored_brands: [],
}

export function CompanyProfileManager() {
  const { allCompanies, selectedCompany, setSelectedCompany, createCompany, refreshCompanies } = useCompany()

  const [activeCompanyId, setActiveCompanyId] = useState<string>("")
  const [form, setForm] = useState<CompanyFormState>(EMPTY_FORM)
  const [ownedBrands, setOwnedBrands] = useState<string[]>([])
  const [newBrandInput, setNewBrandInput] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingAsset, setUploadingAsset] = useState<"logo" | "signature" | null>(null)
  const [extendedAvailable, setExtendedAvailable] = useState(true)

  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [creatingCompany, setCreatingCompany] = useState(false)
  const [newCompany, setNewCompany] = useState({
    name: "",
    code: "",
    ruc: "",
    address: "",
    color: "#1348C7",
  })

  useEffect(() => {
    if (!activeCompanyId) {
      const initialId = selectedCompany?.id || allCompanies[0]?.id || ""
      if (initialId) {
        setActiveCompanyId(initialId)
      } else {
        setLoading(false)
      }
    }
  }, [allCompanies, selectedCompany, activeCompanyId])

  useEffect(() => {
    if (!activeCompanyId) return
    let cancelled = false

    const loadProfile = async () => {
      setLoading(true)
      try {
        const [{ profile, extendedSettingsAvailable }, brandsResult] = await Promise.all([
          fetchCompanyOperationalProfile(supabase, { id: activeCompanyId }),
          supabase.from("brands").select("name").eq("company_id", activeCompanyId).order("name"),
        ])

        if (cancelled) return

        setExtendedAvailable(extendedSettingsAvailable)
        setOwnedBrands(
          ((brandsResult.data as Array<{ name: string }> | null) || []).map((b) => b.name).filter(Boolean),
        )

        if (profile) {
          setForm({
            name: profile.name || "",
            code: profile.code || "",
            ruc: profile.ruc || "",
            address: profile.address || "",
            description: profile.description || "",
            color: profile.color || "#1348C7",
            logo_url: profile.logo_url || null,
            default_depreciation_method: profile.default_depreciation_method || "monthly",
            fiscal_city: profile.fiscalCity || "Lima",
            phone: profile.phone || "",
            mobile: profile.mobile || "",
            contact_emails_text: profile.contactEmails.join(", "),
            whatsapp_url: profile.whatsappUrl || "",
            bank_name: profile.bankName || "BCP",
            bank_account_type: profile.bankAccountType || "CORRIENTE",
            bank_account_number: profile.bankAccountNumber || "",
            bank_cci: profile.bankCci || "",
            detraction_account: profile.detractionAccount || "",
            legal_representative: profile.legalRepresentative || "",
            legal_representative_dni: profile.legalRepresentativeDni || "",
            legal_representative_role: profile.legalRepresentativeRole || "Gerente General",
            signature_url: profile.signatureUrl || null,
            quotation_prefix: profile.quotationPrefix || "",
            sale_prefix: profile.salePrefix || "",
            warranty_prefix: profile.warrantyPrefix || "",
            presentation_prefix: profile.presentationPrefix || "",
            business_sector: profile.businessSector || "",
            presentation_summary: profile.presentationSummary || "",
            monitored_brands: profile.monitoredBrands || [],
          })
        }
      } catch (err) {
        console.error("Error loading company profile:", err)
        toast.error("No se pudo cargar el perfil de la empresa")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadProfile()
    return () => {
      cancelled = true
    }
  }, [activeCompanyId])

  const rucFormatOk = form.ruc.trim() === "" ? null : validatePeruvianRuc(form.ruc)
  const rucChecksumOk = form.ruc.trim() === "" ? null : validateSunatRucChecksum(form.ruc)
  const cciOk = form.bank_cci.trim() === "" ? null : validatePeruvianCci(form.bank_cci)

  const handleAssetUpload = async (file: File | undefined, kind: "logo" | "signature") => {
    if (!file || !activeCompanyId) return
    if (!file.type.includes("png") && !file.type.includes("jpeg") && !file.type.includes("webp")) {
      toast.error("Formato no válido. Usa PNG, JPG o WEBP.")
      return
    }

    setUploadingAsset(kind)
    try {
      const ext = file.name.match(/\.([a-z0-9]{1,12})$/i)?.[1] || "png"
      const folder = kind === "logo" ? "logos" : "firmas"
      const filePath = `${folder}/${activeCompanyId}-${kind}-${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from(kind === "logo" ? "images" : "documents")
        .upload(filePath, file, { upsert: false })

      if (uploadError) throw uploadError

      const publicUrl = kind === "logo" ? supabase.storage.from("images").getPublicUrl(filePath).data.publicUrl
        : "/api/files/documents/" + filePath

      if (kind === "logo") {
        setForm((prev) => ({ ...prev, logo_url: publicUrl }))
        await supabase.from("companies").update({ logo_url: publicUrl }).eq("id", activeCompanyId)
        toast.success("Logo corporativo actualizado")
      } else {
        setForm((prev) => ({ ...prev, signature_url: publicUrl }))
        toast.success("Firma digital cargada. Recuerda guardar los cambios.")
      }
    } catch (error: any) {
      console.error(`Error uploading ${kind}:`, error)
      toast.error(error?.message || `No se pudo subir el archivo de ${kind === "logo" ? "logo" : "firma"}`)
    } finally {
      setUploadingAsset(null)
    }
  }

  const handleAddBrand = () => {
    const parsed = parseBrandList(newBrandInput)
    if (parsed.length === 0) return
    setForm((prev) => ({
      ...prev,
      monitored_brands: Array.from(new Set([...prev.monitored_brands, ...parsed])).sort(),
    }))
    setNewBrandInput("")
  }

  const handleRemoveBrand = (brand: string) => {
    setForm((prev) => ({
      ...prev,
      monitored_brands: prev.monitored_brands.filter((item) => item !== brand),
    }))
  }

  const handleSave = async () => {
    if (!activeCompanyId) return
    if (!form.name.trim()) {
      toast.error("La razón social es obligatoria")
      return
    }
    if (form.ruc.trim() && !validatePeruvianRuc(form.ruc)) {
      toast.error("El RUC debe tener 11 dígitos numéricos")
      return
    }
    if (form.bank_cci.trim() && !validatePeruvianCci(form.bank_cci)) {
      toast.error("El CCI debe tener exactamente 20 dígitos")
      return
    }

    setSaving(true)
    try {
      const normalizedCode = normalizeCompanyCode(form.code, form.name)
      const result = await saveCompanyOperationalProfile(
        supabase,
        activeCompanyId,
        {
          name: form.name.trim(),
          code: normalizedCode,
          ruc: form.ruc.trim() || null,
          address: form.address.trim() || null,
          description: form.description.trim() || null,
          color: form.color || "#1348C7",
          logo_url: form.logo_url,
          default_depreciation_method: form.default_depreciation_method,
        },
        {
          fiscal_city: form.fiscal_city.trim() || "Lima",
          phone: form.phone.trim() || null,
          mobile: form.mobile.trim() || null,
          contact_emails: parseEmailList(form.contact_emails_text),
          whatsapp_url: form.whatsapp_url.trim() || null,
          bank_name: form.bank_name.trim() || null,
          bank_account_type: form.bank_account_type,
          bank_account_number: form.bank_account_number.trim() || null,
          bank_cci: form.bank_cci.trim() || null,
          detraction_account: form.detraction_account.trim() || null,
          legal_representative: form.legal_representative.trim() || null,
          legal_representative_dni: form.legal_representative_dni.trim() || null,
          legal_representative_role: form.legal_representative_role.trim() || "Gerente General",
          signature_url: form.signature_url,
          quotation_prefix: form.quotation_prefix.trim() || null,
          sale_prefix: form.sale_prefix.trim() || null,
          warranty_prefix: form.warranty_prefix.trim() || null,
          presentation_prefix: form.presentation_prefix.trim() || null,
          business_sector: form.business_sector.trim() || null,
          presentation_summary: form.presentation_summary.trim() || null,
          monitored_brands: form.monitored_brands,
        },
      )

      if (!result.coreSaved) {
        throw new Error(result.error || "No se pudo guardar la empresa")
      }

      if (result.migrationRequired) {
        setExtendedAvailable(false)
        toast.warning("Datos base guardados en empresas. Falta aplicar la migración de company_settings en ATLASedu.")
      } else if (result.error) {
        toast.warning(result.error)
      } else {
        setExtendedAvailable(true)
        toast.success("Configuración empresarial guardada correctamente")
      }

      await refreshCompanies()
    } catch (error: any) {
      toast.error(error?.message || "Error al guardar la configuración")
    } finally {
      setSaving(false)
    }
  }

  const handleCreateCompany = async () => {
    if (!newCompany.name.trim()) {
      toast.error("Ingresa la razón social")
      return
    }
    if (newCompany.ruc.trim() && !validatePeruvianRuc(newCompany.ruc)) {
      toast.error("El RUC debe tener 11 dígitos numéricos")
      return
    }

    setCreatingCompany(true)
    try {
      const code = normalizeCompanyCode(newCompany.code, newCompany.name)
      const created = await createCompany({
        name: newCompany.name.trim(),
        code,
        ruc: newCompany.ruc.trim() || null,
        address: newCompany.address.trim() || null,
        color: newCompany.color || "#1348C7",
        description: null,
      })

      if (created) {
        setActiveCompanyId(created.id)
        setSelectedCompany(created)
        setShowCreateDialog(false)
        setNewCompany({ name: "", code: "", ruc: "", address: "", color: "#1348C7" })
      }
    } finally {
      setCreatingCompany(false)
    }
  }

  const codePreview = normalizeCompanyCode(form.code, form.name)

  return (
    <div className="space-y-6">
      {/* Selector superior y acción de creación */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5 text-primary" />
              Empresa Activa (Perú)
            </CardTitle>
            <CardDescription>
              Administra RUC, domicilio fiscal, cuentas bancarias, firma legal, prefijos documentales y marcas
              monitoreadas para cualquier empresa en el Perú.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={activeCompanyId} onValueChange={setActiveCompanyId}>
              <SelectTrigger className="w-[260px]">
                <SelectValue placeholder="Selecciona una empresa" />
              </SelectTrigger>
              <SelectContent>
                {allCompanies.map((company) => (
                  <SelectItem key={company.id} value={company.id}>
                    <span className="font-mono text-xs text-muted-foreground mr-2">{company.code}</span>
                    {company.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Plus className="mr-2 h-4 w-4" />
                  Nueva empresa
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Registrar nueva empresa</DialogTitle>
                  <DialogDescription>
                    Agrega una razón social para operar con su propia identidad, series y documentos en ATLAS.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-2">
                    <Label htmlFor="new-company-name">Razón Social</Label>
                    <Input
                      id="new-company-name"
                      placeholder="Ej: Inversiones Andinas S.A.C."
                      value={newCompany.name}
                      onChange={(e) => setNewCompany((prev) => ({ ...prev, name: e.target.value }))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor="new-company-code">Código interno</Label>
                      <Input
                        id="new-company-code"
                        placeholder="Ej: AND"
                        maxLength={10}
                        value={newCompany.code}
                        onChange={(e) => setNewCompany((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-company-ruc">RUC (11 dígitos)</Label>
                      <Input
                        id="new-company-ruc"
                        placeholder="20XXXXXXXXX"
                        maxLength={11}
                        className="font-mono"
                        value={newCompany.ruc}
                        onChange={(e) => setNewCompany((prev) => ({ ...prev, ruc: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-company-address">Domicilio Fiscal</Label>
                    <Input
                      id="new-company-address"
                      placeholder="Av. / Jr. / Calle, Distrito, Provincia, Región"
                      value={newCompany.address}
                      onChange={(e) => setNewCompany((prev) => ({ ...prev, address: e.target.value }))}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
                    Cancelar
                  </Button>
                  <Button onClick={handleCreateCompany} disabled={creatingCompany}>
                    {creatingCompany && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Crear empresa
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
      </Card>

      {!extendedAvailable && (
        <Alert className="border-amber-300/70 bg-amber-50/70 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Migración extendida pendiente en ATLASedu</AlertTitle>
          <AlertDescription className="text-xs leading-relaxed">
            Los datos base de empresa (razón social, código, RUC, domicilio fiscal, color y logo) se guardan
            correctamente. Para persistir datos bancarios, CCI, firma digital, prefijos documentales y marcas
            monitoreadas, ejecuta{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px] dark:bg-amber-900/50">
              database/20261219220000_atlas_edu_company_settings.sql
            </code>{" "}
            en el SQL Editor de Supabase (ATLASedu).
          </AlertDescription>
        </Alert>
      )}

      {loading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Cargando perfil empresarial...
          </CardContent>
        </Card>
      ) : !activeCompanyId ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No hay empresas registradas todavía. Usa “Nueva empresa” para crear la primera.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* 1. Identidad Fiscal */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-primary" />
                Identidad Corporativa y Fiscal (SUNAT)
              </CardTitle>
              <CardDescription>Información legal mostrada en cotizaciones, cartas y reportes.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="company-name">Razón Social</Label>
                  <Input
                    id="company-name"
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-code">Código Interno</Label>
                  <Input
                    id="company-code"
                    className="font-mono uppercase"
                    maxLength={10}
                    value={form.code}
                    onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="company-ruc">RUC</Label>
                  <Input
                    id="company-ruc"
                    className="font-mono"
                    maxLength={11}
                    placeholder="20XXXXXXXXX"
                    value={form.ruc}
                    onChange={(e) => setForm((prev) => ({ ...prev, ruc: e.target.value }))}
                  />
                  {rucFormatOk === false && (
                    <p className="text-xs text-destructive">El RUC debe contener 11 dígitos numéricos.</p>
                  )}
                  {rucFormatOk === true && rucChecksumOk === true && (
                    <p className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> RUC válido según dígito verificador SUNAT
                    </p>
                  )}
                  {rucFormatOk === true && rucChecksumOk === false && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Formato de 11 dígitos correcto (dígito verificador no estándar / RUC de prueba).
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="company-city">Ciudad Fiscal</Label>
                  <Select
                    value={form.fiscal_city || "Lima"}
                    onValueChange={(value) => setForm((prev) => ({ ...prev, fiscal_city: value }))}
                  >
                    <SelectTrigger id="company-city">
                      <SelectValue placeholder="Selecciona ciudad" />
                    </SelectTrigger>
                    <SelectContent>
                      {PERU_FISCAL_CITIES.map((city) => (
                        <SelectItem key={city} value={city}>
                          {city}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="company-color">Color Corporativo</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="company-color"
                      type="color"
                      className="h-10 w-14 cursor-pointer p-1"
                      value={form.color}
                      onChange={(e) => setForm((prev) => ({ ...prev, color: e.target.value }))}
                    />
                    <Input
                      className="font-mono text-xs"
                      value={form.color}
                      onChange={(e) => setForm((prev) => ({ ...prev, color: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="company-address">Domicilio Fiscal</Label>
                  <Input
                    id="company-address"
                    placeholder="Dirección fiscal completa en Perú"
                    value={form.address}
                    onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="depreciation-method">Depreciación por defecto</Label>
                  <Select
                    value={form.default_depreciation_method}
                    onValueChange={(value: "monthly" | "daily") =>
                      setForm((prev) => ({ ...prev, default_depreciation_method: value }))
                    }
                  >
                    <SelectTrigger id="depreciation-method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monthly">Mensual</SelectItem>
                      <SelectItem value="daily">Diaria</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="company-description">Descripción corta / Rubro</Label>
                  <Input
                    id="company-description"
                    placeholder="Ej: Comercialización y suministro corporativo a entidades públicas y privadas"
                    value={form.description}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Logo Corporativo</Label>
                  <div className="flex items-center gap-3">
                    {form.logo_url ? (
                      <img
                        src={form.logo_url}
                        alt="Logo de la empresa"
                        className="h-10 w-10 rounded-md border border-border bg-white object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
                        S/L
                      </div>
                    )}
                    <div className="relative flex-1">
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/webp"
                        className="absolute inset-0 z-10 cursor-pointer opacity-0"
                        disabled={uploadingAsset !== null}
                        onChange={(e) => handleAssetUpload(e.target.files?.[0], "logo")}
                      />
                      <Button variant="outline" size="sm" className="w-full" disabled={uploadingAsset !== null}>
                        {uploadingAsset === "logo" ? (
                          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="mr-2 h-3.5 w-3.5" />
                        )}
                        Subir logo
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 2. Bancos y Contacto */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard className="h-4 w-4 text-primary" />
                Datos Bancarios y Contacto Comercial
              </CardTitle>
              <CardDescription>Se insertan automáticamente en Cartas de CCI y cotizaciones PDF.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="bank-name">Banco</Label>
                  <Select
                    value={form.bank_name || "BCP"}
                    onValueChange={(value) => setForm((prev) => ({ ...prev, bank_name: value }))}
                  >
                    <SelectTrigger id="bank-name">
                      <SelectValue placeholder="Selecciona banco" />
                    </SelectTrigger>
                    <SelectContent>
                      {PERU_BANKS.map((bank) => (
                        <SelectItem key={bank} value={bank}>
                          {bank}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bank-type">Tipo de Cuenta</Label>
                  <Select
                    value={form.bank_account_type}
                    onValueChange={(value: "CORRIENTE" | "AHORROS") =>
                      setForm((prev) => ({ ...prev, bank_account_type: value }))
                    }
                  >
                    <SelectTrigger id="bank-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CORRIENTE">Corriente</SelectItem>
                      <SelectItem value="AHORROS">Ahorros</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bank-account">N° de Cuenta (Soles)</Label>
                  <Input
                    id="bank-account"
                    className="font-mono"
                    placeholder="Ej: 191-0000000-0-00"
                    value={form.bank_account_number}
                    onChange={(e) => setForm((prev) => ({ ...prev, bank_account_number: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="bank-cci">Código de Cuenta Interbancaria (CCI)</Label>
                  <Input
                    id="bank-cci"
                    className="font-mono"
                    placeholder="20 dígitos (002-XXXXXXXXXXXXXXXX)"
                    value={form.bank_cci}
                    onChange={(e) => setForm((prev) => ({ ...prev, bank_cci: e.target.value }))}
                  />
                  {cciOk === false && <p className="text-xs text-destructive">El CCI debe contener 20 dígitos.</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="detraction-account">Cuenta de Detracción (Banco de la Nación)</Label>
                  <Input
                    id="detraction-account"
                    className="font-mono"
                    placeholder="Ej: 00-000-000000"
                    value={form.detraction_account}
                    onChange={(e) => setForm((prev) => ({ ...prev, detraction_account: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="company-phone">Central Telefónica</Label>
                  <Input
                    id="company-phone"
                    placeholder="Ej: (01) 555-0100"
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-mobile">Celular / Soporte</Label>
                  <Input
                    id="company-mobile"
                    placeholder="Ej: 999 000 111"
                    value={form.mobile}
                    onChange={(e) => setForm((prev) => ({ ...prev, mobile: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-whatsapp">Enlace WhatsApp (opcional)</Label>
                  <Input
                    id="company-whatsapp"
                    placeholder="https://wa.me/51999000111"
                    value={form.whatsapp_url}
                    onChange={(e) => setForm((prev) => ({ ...prev, whatsapp_url: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="company-emails">Correos Comerciales (separados por coma)</Label>
                <Input
                  id="company-emails"
                  placeholder="ventas@tuempresa.pe, cotizaciones@tuempresa.pe"
                  value={form.contact_emails_text}
                  onChange={(e) => setForm((prev) => ({ ...prev, contact_emails_text: e.target.value }))}
                />
              </div>
            </CardContent>
          </Card>

          {/* 3. Representación legal y prefijos */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSignature className="h-4 w-4 text-primary" />
                Representación Legal, Firma y Prefijos Documentales
              </CardTitle>
              <CardDescription>
                Configura el firmante de cartas oficiales y la numeración propia de tus documentos.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="rep-name">Representante Legal</Label>
                  <Input
                    id="rep-name"
                    placeholder="Nombre y apellidos"
                    value={form.legal_representative}
                    onChange={(e) => setForm((prev) => ({ ...prev, legal_representative: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rep-dni">DNI / CE</Label>
                  <Input
                    id="rep-dni"
                    className="font-mono"
                    maxLength={12}
                    placeholder="Ej: 45678912"
                    value={form.legal_representative_dni}
                    onChange={(e) => setForm((prev) => ({ ...prev, legal_representative_dni: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rep-role">Cargo</Label>
                  <Input
                    id="rep-role"
                    placeholder="Gerente General"
                    value={form.legal_representative_role}
                    onChange={(e) => setForm((prev) => ({ ...prev, legal_representative_role: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Firma Digital (PNG transparente recomendado)</Label>
                <div className="flex flex-wrap items-center gap-4">
                  {form.signature_url ? (
                    <img
                      src={form.signature_url}
                      alt="Firma digital"
                      className="h-14 rounded-md border border-border bg-white object-contain px-3 py-1"
                    />
                  ) : (
                    <div className="flex h-14 items-center rounded-md border border-dashed border-border px-4 text-xs text-muted-foreground">
                      Sin firma digital cargada
                    </div>
                  )}
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/webp"
                      className="absolute inset-0 z-10 cursor-pointer opacity-0"
                      disabled={uploadingAsset !== null}
                      onChange={(e) => handleAssetUpload(e.target.files?.[0], "signature")}
                    />
                    <Button variant="outline" size="sm" disabled={uploadingAsset !== null}>
                      {uploadingAsset === "signature" ? (
                        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="mr-2 h-3.5 w-3.5" />
                      )}
                      Subir firma
                    </Button>
                  </div>
                  {form.signature_url && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setForm((prev) => ({ ...prev, signature_url: null }))}
                    >
                      Quitar firma
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="prefix-quotation">Prefijo Cotización</Label>
                  <Input
                    id="prefix-quotation"
                    className="font-mono uppercase"
                    placeholder={resolveDocumentPrefix("quotation", codePreview)}
                    value={form.quotation_prefix}
                    onChange={(e) => setForm((prev) => ({ ...prev, quotation_prefix: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="prefix-sale">Prefijo Venta</Label>
                  <Input
                    id="prefix-sale"
                    className="font-mono uppercase"
                    placeholder={resolveDocumentPrefix("sale", codePreview)}
                    value={form.sale_prefix}
                    onChange={(e) => setForm((prev) => ({ ...prev, sale_prefix: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="prefix-warranty">Prefijo Garantía</Label>
                  <Input
                    id="prefix-warranty"
                    className="font-mono uppercase"
                    placeholder={resolveDocumentPrefix("warranty", codePreview)}
                    value={form.warranty_prefix}
                    onChange={(e) => setForm((prev) => ({ ...prev, warranty_prefix: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="prefix-presentation">Prefijo Carta Pres.</Label>
                  <Input
                    id="prefix-presentation"
                    className="font-mono uppercase"
                    placeholder={resolveDocumentPrefix("presentation", codePreview)}
                    value={form.presentation_prefix}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, presentation_prefix: e.target.value.toUpperCase() }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="presentation-summary">Resumen Institucional (para Carta de Presentación)</Label>
                <Textarea
                  id="presentation-summary"
                  rows={3}
                  placeholder="Describe brevemente la trayectoria, líneas de negocio y propuesta de valor de la empresa..."
                  value={form.presentation_summary}
                  onChange={(e) => setForm((prev) => ({ ...prev, presentation_summary: e.target.value }))}
                />
              </div>
            </CardContent>
          </Card>

          {/* 4. Marcas monitoreadas */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Tag className="h-4 w-4 text-primary" />
                Marcas Monitoreadas (Perú Compras / Datos Abiertos)
              </CardTitle>
              <CardDescription>
                Las alertas de marca y rankings en Datos Abiertos usarán estas marcas junto con las marcas propias
                registradas en el catálogo.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {ownedBrands.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Marcas propias en catálogo (automáticas)</Label>
                  <div className="flex flex-wrap gap-2">
                    {ownedBrands.map((brand) => (
                      <Badge key={brand} variant="outline" className="font-mono text-xs">
                        {brand}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <Input
                  placeholder="Agregar marca a monitorear (ej: ANDES TECH)"
                  value={newBrandInput}
                  onChange={(e) => setNewBrandInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleAddBrand()
                    }
                  }}
                />
                <Button type="button" variant="outline" onClick={handleAddBrand}>
                  <Plus className="mr-1 h-4 w-4" />
                  Agregar
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                {form.monitored_brands.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Sin marcas adicionales configuradas. Se monitorearán únicamente las marcas del catálogo.
                  </p>
                ) : (
                  form.monitored_brands.map((brand) => (
                    <Badge key={brand} className={`${getBrandBadgeClass(brand)} gap-1 pr-1.5 font-mono text-xs`}>
                      {brand}
                      <button
                        type="button"
                        onClick={() => handleRemoveBrand(brand)}
                        className="rounded-full p-0.5 hover:bg-black/20"
                        aria-label={`Quitar ${brand}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSave} disabled={saving} size="lg">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {saving ? "Guardando..." : "Guardar configuración de empresa"}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
